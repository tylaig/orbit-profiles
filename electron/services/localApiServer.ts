import http from 'http';
import crypto from 'crypto';
import { DatabaseService } from './database';
import { BrowserManager } from './browserManager';
import { BackupManager } from './backupManager';

export interface LocalApiHooks {
  onBeforeStartProfile?: (profileId: string) => Promise<{ ok: boolean; error?: string }>;
  onAfterStopProfile?: (profileId: string) => Promise<void>;
}

export class LocalApiServer {
  private server: http.Server | null = null;
  private db: DatabaseService;
  private browserManager: BrowserManager;
  private backupManager: BackupManager;
  private hooks?: LocalApiHooks;
  private port = 30325;
  private running = false;

  constructor(
    db: DatabaseService,
    browserManager: BrowserManager,
    backupManager: BackupManager,
    hooks?: LocalApiHooks
  ) {
    this.db = db;
    this.browserManager = browserManager;
    this.backupManager = backupManager;
    this.hooks = hooks;
  }

  public getToken(): string {
    const settings = this.db.getState().settings;
    if (settings.localApiToken && settings.localApiToken.trim().length > 0) {
      return settings.localApiToken;
    }
    const token = 'orb_' + crypto.randomBytes(16).toString('hex');
    this.db.updateSettings({ localApiToken: token });
    return token;
  }

  public getStatus(): { running: boolean; port: number; url: string; token: string } {
    return {
      running: this.running,
      port: this.port,
      url: `http://127.0.0.1:${this.port}`,
      token: this.getToken(),
    };
  }

  private readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
    return new Promise((resolve) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 256 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          resolve(data ? (JSON.parse(data) as Record<string, unknown>) : {});
        } catch {
          resolve({});
        }
      });
      req.on('error', () => resolve({}));
    });
  }

  private sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': 'http://127.0.0.1',
      'Access-Control-Allow-Headers': 'Content-Type, X-Orbit-Token',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end(JSON.stringify(payload));
  }

  public start(port = 30325): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (this.running && this.server) {
        if (this.port === port) {
          resolve({ ok: true });
          return;
        }
        this.stop();
      }

      this.port = port;
      const server = http.createServer(async (req, res) => {
        if (req.method === 'OPTIONS') {
          this.sendJson(res, 200, { ok: true });
          return;
        }

        const urlObj = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
        const pathname = urlObj.pathname;

        // Public health endpoint
        if (pathname === '/api/v1/health' && req.method === 'GET') {
          this.sendJson(res, 200, {
            ok: true,
            service: 'orbit-profiles-local-api',
            version: '1.8.0',
            runningProfiles: this.browserManager.getRunningList().length,
          });
          return;
        }

        // Token authentication check
        const expectedToken = this.getToken();
        const providedToken =
          (req.headers['x-orbit-token'] as string | undefined) ||
          urlObj.searchParams.get('token') ||
          '';
        if (providedToken !== expectedToken) {
          this.sendJson(res, 401, {
            ok: false,
            error: 'Token inválido. Envie o header X-Orbit-Token configurado em Automação & API.',
          });
          return;
        }

        // GET /api/v1/profiles
        if (pathname === '/api/v1/profiles' && req.method === 'GET') {
          const state = this.db.getState();
          const runningList = this.browserManager.getRunningList();
          const runningMap = new Map(runningList.map((r) => [r.profileId, r]));
          this.sendJson(res, 200, {
            ok: true,
            profiles: state.profiles.map((p) => ({
              id: p.id,
              name: p.name,
              projectId: p.projectId,
              accountEmail: p.accountEmail || '',
              accountStatus: p.accountStatus || 'active',
              pinned: Boolean(p.pinned),
              proxyMode: p.proxyMode,
              tags: p.tags || [],
              running: runningMap.has(p.id),
              debugPort: runningMap.get(p.id)?.debugPort,
              wsEndpoint: runningMap.get(p.id)?.wsEndpoint,
            })),
          });
          return;
        }

        // Match /api/v1/profiles/:id/:action
        const match = pathname.match(/^\/api\/v1\/profiles\/([^/]+)\/(start|stop|backup|warmup)$/);
        if (match && req.method === 'POST') {
          const profileId = decodeURIComponent(match[1]);
          const action = match[2];
          const body = await this.readJsonBody(req);

          if (action === 'start') {
            if (this.hooks?.onBeforeStartProfile) {
              const gate = await this.hooks.onBeforeStartProfile(profileId);
              if (!gate.ok) {
                this.sendJson(res, 409, { ok: false, error: gate.error || 'Perfil bloqueado em outra máquina.' });
                return;
              }
            }
            const extraUrls = Array.isArray(body.urls)
              ? (body.urls as unknown[]).filter((u): u is string => typeof u === 'string')
              : undefined;
            const result = await this.browserManager.launchProfile(profileId, extraUrls, {
              remoteDebugging: true,
            });
            this.sendJson(res, result.ok ? 200 : 400, {
              ...result,
              httpEndpoint: result.debugPort ? `http://127.0.0.1:${result.debugPort}` : undefined,
            });
            return;
          }

          if (action === 'stop') {
            const result = this.browserManager.stopProfile(profileId);
            if (this.hooks?.onAfterStopProfile) {
              await this.hooks.onAfterStopProfile(profileId).catch(() => {});
            }
            this.sendJson(res, result.ok ? 200 : 400, result);
            return;
          }

          if (action === 'backup') {
            const result = this.backupManager.backupProfile(profileId);
            this.sendJson(res, result.ok ? 200 : 400, result);
            return;
          }

          if (action === 'warmup') {
            if (this.hooks?.onBeforeStartProfile) {
              const gate = await this.hooks.onBeforeStartProfile(profileId);
              if (!gate.ok) {
                this.sendJson(res, 409, { ok: false, error: gate.error || 'Perfil bloqueado em outra máquina.' });
                return;
              }
            }
            const urls = Array.isArray(body.urls)
              ? (body.urls as unknown[]).filter((u): u is string => typeof u === 'string')
              : [
                  'https://www.google.com',
                  'https://pt.wikipedia.org',
                  'https://www.youtube.com',
                  'https://github.com',
                ];
            const staySeconds = Number(body.staySecondsPerSite) || 6;
            try {
              const result = await this.browserManager.runCookieRobot(profileId, urls, staySeconds);
              this.sendJson(res, result.ok ? 200 : 400, result);
            } finally {
              if (this.hooks?.onAfterStopProfile) {
                await this.hooks.onAfterStopProfile(profileId).catch(() => {});
              }
            }
            return;
          }
        }

        this.sendJson(res, 404, { ok: false, error: 'Endpoint não encontrado.' });
      });

      server.on('error', (err) => {
        this.running = false;
        this.server = null;
        resolve({ ok: false, error: err.message });
      });

      server.listen(port, '127.0.0.1', () => {
        this.server = server;
        this.running = true;
        resolve({ ok: true });
      });
    });
  }

  public stop(): void {
    if (this.server) {
      try {
        this.server.close();
      } catch {
        // ignore close error
      }
      this.server = null;
    }
    this.running = false;
  }
}
