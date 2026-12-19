import { RpaRunResult, RpaStep, SyncSessionStatus } from '../../src/types/orbit';
import { BrowserManager } from './browserManager';

interface CdpPageTarget {
  type?: string;
  url?: string;
  webSocketDebuggerUrl?: string;
}

interface SyncEvent {
  kind: 'click' | 'input' | 'scroll' | 'nav';
  selector?: string;
  value?: string;
  scrollY?: number;
  url?: string;
}

export interface RpaSyncHooks {
  onBeforeStartProfile?: (profileId: string) => Promise<{ ok: boolean; error?: string }>;
  onAfterStopProfile?: (profileId: string) => Promise<void>;
}

export class RpaSyncService {
  private browserManager: BrowserManager;
  private hooks?: RpaSyncHooks;
  private syncTimer: NodeJS.Timeout | null = null;
  private masterProfileId?: string;
  private followerProfileIds: string[] = [];
  private lastMasterUrl = '';

  constructor(browserManager: BrowserManager, hooks?: RpaSyncHooks) {
    this.browserManager = browserManager;
    this.hooks = hooks;
  }

  public getStatus(): SyncSessionStatus {
    return {
      active: Boolean(this.syncTimer && this.masterProfileId),
      masterProfileId: this.masterProfileId,
      followerProfileIds: [...this.followerProfileIds],
    };
  }

  private async getActivePageWs(debugPort: number): Promise<{ wsUrl: string; url: string } | null> {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return null;
      const targets = (await res.json()) as CdpPageTarget[];
      const page = targets.find(
        (t) => t.type === 'page' && t.webSocketDebuggerUrl && !t.url?.startsWith('devtools://')
      );
      if (!page?.webSocketDebuggerUrl) return null;
      return { wsUrl: page.webSocketDebuggerUrl, url: page.url || '' };
    } catch {
      return null;
    }
  }

  private sendCdp<T = unknown>(
    wsUrl: string,
    method: string,
    params: Record<string, unknown> = {}
  ): Promise<T | null> {
    const WS = (globalThis as unknown as { WebSocket?: typeof WebSocket }).WebSocket;
    if (!WS) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const ws = new WS(wsUrl);
        const timer = setTimeout(() => {
          try {
            ws.close();
          } catch {}
          resolve(null);
        }, 3500);
        ws.onopen = () => {
          ws.send(JSON.stringify({ id: 1, method, params }));
        };
        ws.onmessage = (ev) => {
          clearTimeout(timer);
          try {
            const parsed = JSON.parse(String(ev.data)) as { result?: T };
            ws.close();
            resolve(parsed.result ?? null);
          } catch {
            try {
              ws.close();
            } catch {}
            resolve(null);
          }
        };
        ws.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });
  }

  private async evalOnPort<T = unknown>(debugPort: number, expression: string): Promise<T | null> {
    const target = await this.getActivePageWs(debugPort);
    if (!target) return null;
    const res = await this.sendCdp<{ result?: { value?: T } }>(target.wsUrl, 'Runtime.evaluate', {
      expression,
      returnByValue: true,
    });
    return res?.result?.value ?? null;
  }

  private async injectMasterHook(debugPort: number): Promise<void> {
    const hookScript = `(() => {
      if (window.__orbitSyncHooked) return true;
      window.__orbitSyncHooked = true;
      window.__orbitSyncQueue = [];
      const getSel = (el) => {
        if (!el || el.nodeType !== 1) return '';
        if (el.id) return '#' + CSS.escape(el.id);
        const name = el.getAttribute('name');
        if (name) return el.tagName.toLowerCase() + '[name="' + name.replace(/"/g, '') + '"]';
        const parts = [];
        let cur = el;
        while (cur && cur.nodeType === 1 && parts.length < 4) {
          let part = cur.tagName.toLowerCase();
          const idx = cur.parentElement ? Array.from(cur.parentElement.children).indexOf(cur) + 1 : 1;
          part += ':nth-child(' + idx + ')';
          parts.unshift(part);
          cur = cur.parentElement;
        }
        return parts.join(' > ');
      };
      document.addEventListener('click', (e) => {
        const sel = getSel(e.target);
        if (sel) window.__orbitSyncQueue.push({ kind: 'click', selector: sel });
      }, true);
      document.addEventListener('input', (e) => {
        const sel = getSel(e.target);
        if (sel && 'value' in e.target) {
          window.__orbitSyncQueue.push({ kind: 'input', selector: sel, value: String(e.target.value || '') });
        }
      }, true);
      let scrollTimer = null;
      window.addEventListener('scroll', () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          window.__orbitSyncQueue.push({ kind: 'scroll', scrollY: window.scrollY });
        }, 120);
      }, { passive: true });
      return true;
    })();`;
    await this.evalOnPort(debugPort, hookScript);
  }

  private async replayEventOnFollower(debugPort: number, ev: SyncEvent): Promise<void> {
    if (ev.kind === 'nav' && ev.url) {
      const target = await this.getActivePageWs(debugPort);
      if (target) {
        await this.sendCdp(target.wsUrl, 'Page.navigate', { url: ev.url });
      }
      return;
    }
    if (ev.kind === 'scroll' && typeof ev.scrollY === 'number') {
      await this.evalOnPort(debugPort, `window.scrollTo({ top: ${ev.scrollY}, behavior: 'auto' });`);
      return;
    }
    if (ev.kind === 'click' && ev.selector) {
      await this.evalOnPort(
        debugPort,
        `(() => { const el = document.querySelector(${JSON.stringify(ev.selector)}); if (el) el.click(); })();`
      );
      return;
    }
    if (ev.kind === 'input' && ev.selector) {
      await this.evalOnPort(
        debugPort,
        `(() => {
          const el = document.querySelector(${JSON.stringify(ev.selector)});
          if (!el) return;
          el.focus();
          el.value = ${JSON.stringify(ev.value || '')};
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        })();`
      );
    }
  }

  public async startWindowSync(
    masterProfileId: string,
    followerProfileIds: string[]
  ): Promise<{ ok: boolean; message: string }> {
    const followers = followerProfileIds.filter((id) => id && id !== masterProfileId);
    if (!masterProfileId || followers.length === 0) {
      return { ok: false, message: 'Selecione 1 perfil Mestre e pelo menos 1 perfil Seguidor.' };
    }

    this.stopWindowSync();

    const allIds = [masterProfileId, ...followers];
    const cols = Math.min(allIds.length, 3);
    const tileW = Math.floor(1800 / cols);
    const tileH = allIds.length > 3 ? 520 : 880;

    for (let i = 0; i < allIds.length; i++) {
      const id = allIds[i];
      if (this.hooks?.onBeforeStartProfile) {
        const gate = await this.hooks.onBeforeStartProfile(id);
        if (!gate.ok) {
          this.stopWindowSync();
          return { ok: false, message: gate.error || `Perfil ${id} está em uso em outra máquina.` };
        }
      }
      const col = i % cols;
      const row = Math.floor(i / cols);
      const launch = await this.browserManager.launchProfile(id, undefined, {
        remoteDebugging: true,
        windowBounds: {
          x: 20 + col * (tileW + 10),
          y: 30 + row * (tileH + 10),
          width: tileW,
          height: tileH,
        },
      });
      if (!launch.ok) {
        this.stopWindowSync();
        return { ok: false, message: launch.error || `Falha ao abrir perfil ${id}.` };
      }
    }

    this.masterProfileId = masterProfileId;
    this.followerProfileIds = followers;
    this.lastMasterUrl = '';

    this.syncTimer = setInterval(async () => {
      if (!this.masterProfileId) return;
      const masterRun = this.browserManager.getRunningEntry(this.masterProfileId);
      if (!masterRun?.debugPort) {
        this.stopWindowSync();
        return;
      }

      const masterPage = await this.getActivePageWs(masterRun.debugPort);
      if (!masterPage) return;

      await this.injectMasterHook(masterRun.debugPort);

      const events: SyncEvent[] = [];
      if (masterPage.url && masterPage.url !== this.lastMasterUrl && /^https?:\/\//i.test(masterPage.url)) {
        if (this.lastMasterUrl) {
          events.push({ kind: 'nav', url: masterPage.url });
        }
        this.lastMasterUrl = masterPage.url;
      }

      const drained = await this.evalOnPort<SyncEvent[]>(
        masterRun.debugPort,
        `(() => { const q = window.__orbitSyncQueue || []; window.__orbitSyncQueue = []; return q; })();`
      );
      if (Array.isArray(drained) && drained.length > 0) {
        events.push(...drained);
      }

      if (events.length === 0) return;

      for (const fid of this.followerProfileIds) {
        const fRun = this.browserManager.getRunningEntry(fid);
        if (!fRun?.debugPort) continue;
        for (const ev of events) {
          await this.replayEventOnFollower(fRun.debugPort, ev);
        }
      }
    }, 380);

    return {
      ok: true,
      message: `Sincronizador ativo: 1 Mestre + ${followers.length} Seguidor(es) lado a lado!`,
    };
  }

  public stopWindowSync(): { ok: boolean } {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    this.masterProfileId = undefined;
    this.followerProfileIds = [];
    this.lastMasterUrl = '';
    return { ok: true };
  }

  public async broadcastSyncUrl(url: string): Promise<{ ok: boolean; count: number }> {
    const clean = url.trim();
    if (!/^https?:\/\//i.test(clean) || !this.masterProfileId) {
      return { ok: false, count: 0 };
    }
    const ids = [this.masterProfileId, ...this.followerProfileIds];
    let count = 0;
    for (const id of ids) {
      const run = this.browserManager.getRunningEntry(id);
      if (!run?.debugPort) continue;
      const target = await this.getActivePageWs(run.debugPort);
      if (target) {
        await this.sendCdp(target.wsUrl, 'Page.navigate', { url: clean });
        count++;
      }
    }
    this.lastMasterUrl = clean;
    return { ok: count > 0, count };
  }

  public async runRpaFlow(profileIds: string[], steps: RpaStep[]): Promise<RpaRunResult> {
    if (profileIds.length === 0 || steps.length === 0) {
      return { ok: false, completedProfiles: 0, message: 'Selecione perfis e adicione ao menos 1 passo RPA.' };
    }

    let completedProfiles = 0;
    for (const pid of profileIds) {
      const wasAlreadyRunning = this.browserManager.isRunning(pid);
      if (!wasAlreadyRunning && this.hooks?.onBeforeStartProfile) {
        const gate = await this.hooks.onBeforeStartProfile(pid);
        if (!gate.ok) continue;
      }
      const launch = await this.browserManager.launchProfile(pid, undefined, {
        remoteDebugging: true,
      });
      if (!launch.ok || !launch.debugPort) {
        if (!wasAlreadyRunning && this.hooks?.onAfterStopProfile) {
          await this.hooks.onAfterStopProfile(pid).catch(() => {});
        }
        continue;
      }

      const port = launch.debugPort;
      for (const step of steps) {
        if (step.type === 'goto' && step.value) {
          const target = await this.getActivePageWs(port);
          if (target) {
            await this.sendCdp(target.wsUrl, 'Page.navigate', { url: step.value.trim() });
          }
          await new Promise((r) => setTimeout(r, 1500));
        } else if (step.type === 'wait') {
          const rangeMatch = String(step.value || '').match(/^\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*$/);
          let secs = Number(step.value) || 2;
          if (rangeMatch) {
            const min = Math.max(0.5, Number(rangeMatch[1]));
            const max = Math.max(min, Number(rangeMatch[2]));
            secs = min + Math.random() * (max - min);
          }
          secs = Math.max(0.5, Math.min(60, secs));
          await new Promise((r) => setTimeout(r, Math.round(secs * 1000)));
        } else if (step.type === 'click' && step.selector) {
          await this.evalOnPort(
            port,
            `(() => { const el = document.querySelector(${JSON.stringify(step.selector)}); if (el) el.click(); })();`
          );
        } else if (step.type === 'type' && step.selector) {
          await this.evalOnPort(
            port,
            `(() => {
              const el = document.querySelector(${JSON.stringify(step.selector)});
              if (!el) return;
              el.focus();
              el.value = ${JSON.stringify(step.value || '')};
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            })();`
          );
        } else if (step.type === 'scroll') {
          const px = Number(step.value) || 500;
          await this.evalOnPort(port, `window.scrollBy({ top: ${px}, behavior: 'smooth' });`);
        }
      }

      if (!wasAlreadyRunning) {
        this.browserManager.stopProfile(pid);
        if (this.hooks?.onAfterStopProfile) {
          await this.hooks.onAfterStopProfile(pid).catch(() => {});
        }
      }
      completedProfiles++;
    }

    return {
      ok: completedProfiles > 0,
      completedProfiles,
      message: `Fluxo RPA (${steps.length} passos) concluído em ${completedProfiles}/${profileIds.length} perfil(is)!`,
    };
  }
}
