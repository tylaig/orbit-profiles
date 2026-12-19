import fs from 'fs';
import path from 'path';
import net from 'net';
import http from 'http';
import { ChildProcess, execFileSync, spawn } from 'child_process';
import AdmZip from 'adm-zip';
import {
  AvailableChromeVersion,
  BrowserDownloadProgress,
  BrowserProfile,
  ChromeVersionInfo,
  ProfileFingerprint,
  ProxyConfig,
  ProxyTestResult,
  RunningProfileInfo,
} from '../../src/types/orbit';
import { DatabaseService, findEmbeddedBrowserExecutable, getDirectorySize } from './database';

interface RunningEntry {
  profileId: string;
  child: ChildProcess;
  startedAt: string;
  debugPort?: number;
  wsEndpoint?: string;
}

const CACHE_SUBDIRS = [
  'Cache',
  'Code Cache',
  'GPUCache',
  'GrShaderCache',
  'ShaderCache',
  'GraphiteDawnCache',
  'DawnCache',
  'Media Cache',
  'Shared Dictionary',
  'File System',
  'blob_storage',
  'IndexedDB',
  'GPUPersistentCache',
  'BrowserMetrics',
  'Crashpad',
  'Safe Browsing',
  'component_crx_cache',
  'extensions_crx_cache',
  'optimization_guide_model_store',
  'OptGuideOnDeviceModel',
  'WidevineCdm',
  path.join('Service Worker', 'CacheStorage'),
  path.join('Service Worker', 'ScriptCache'),
];

export class BrowserManager {
  private running = new Map<string, RunningEntry>();
  private db: DatabaseService;
  private onChange: (running: RunningProfileInfo[]) => void;
  private onProfileClosed?: (profileId: string) => void;

  constructor(
    db: DatabaseService,
    onChange: (running: RunningProfileInfo[]) => void,
    onProfileClosed?: (profileId: string) => void
  ) {
    this.db = db;
    this.onChange = onChange;
    this.onProfileClosed = onProfileClosed;
  }

  private getProcessMemoryMb(pid?: number): number | undefined {
    if (!pid || pid <= 0) return undefined;
    try {
      if (process.platform === 'linux') {
        const statm = fs.readFileSync(`/proc/${pid}/statm`, 'utf-8').trim().split(/\s+/);
        const rssPages = Number(statm[1] || 0);
        if (rssPages > 0) return Math.round((rssPages * 4096) / (1024 * 1024));
      } else if (process.platform === 'win32') {
        const out = execFileSync(
          'tasklist',
          ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'],
          { encoding: 'utf-8', timeout: 1500 }
        );
        const match = out.match(/"([\d.,\s]+)\s*K"/i);
        if (match) {
          const kb = Number(match[1].replace(/[^\d]/g, ''));
          if (kb > 0) return Math.round(kb / 1024);
        }
      }
    } catch {
      // process may have just exited
    }
    return undefined;
  }

  public async rotateProxyIp(
    proxyId: string
  ): Promise<{ ok: boolean; ip?: string; message: string }> {
    const proxy = this.db.getProxyById(proxyId);
    if (!proxy) return { ok: false, message: 'Proxy não encontrado.' };
    if (!proxy.rotationUrl || !/^https?:\/\//i.test(proxy.rotationUrl.trim())) {
      return { ok: false, message: 'Este proxy não possui URL de rotação configurada.' };
    }
    try {
      const res = await fetch(proxy.rotationUrl.trim(), {
        method: 'GET',
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        return { ok: false, message: `Endpoint de rotação retornou HTTP ${res.status}.` };
      }
      // Wait briefly for the new exit IP to become active, then re-test proxy
      await new Promise((r) => setTimeout(r, 2000));
      const tested = await this.testProxy({
        type: proxy.type,
        host: proxy.host,
        port: proxy.port,
        username: proxy.username,
        password: proxy.password,
      });
      if (tested.ok) {
        this.db.updateProxy(proxy.id, {
          lastStatus: 'ok',
          latencyMs: tested.latencyMs,
          publicIp: tested.ip || proxy.publicIp,
          city: tested.city || proxy.city,
          country: tested.country || proxy.country,
          timezone: tested.timezone || proxy.timezone,
          lastTestedAt: new Date().toISOString(),
        });
        return {
          ok: true,
          ip: tested.ip,
          message: tested.ip
            ? `IP rotacionado com sucesso! Novo IP: ${tested.ip}${tested.city ? ` (${tested.city})` : ''}.`
            : 'IP rotacionado e proxy online!',
        };
      }
      return {
        ok: true,
        message: 'Comando de rotação enviado com sucesso (aguarde alguns segundos e teste o proxy).',
      };
    } catch (err) {
      return {
        ok: false,
        message: `Falha ao rotacionar IP: ${err instanceof Error ? err.message : 'erro de rede'}`,
      };
    }
  }

  public getRunningList(): RunningProfileInfo[] {
    return Array.from(this.running.values()).map((entry) => ({
      profileId: entry.profileId,
      pid: entry.child.pid || 0,
      startedAt: entry.startedAt,
      debugPort: entry.debugPort,
      wsEndpoint: entry.wsEndpoint,
      memoryMb: this.getProcessMemoryMb(entry.child.pid),
    }));
  }

  public getRunningEntry(profileId: string): RunningProfileInfo | undefined {
    const entry = this.running.get(profileId);
    if (!entry) return undefined;
    return {
      profileId: entry.profileId,
      pid: entry.child.pid || 0,
      startedAt: entry.startedAt,
      debugPort: entry.debugPort,
      wsEndpoint: entry.wsEndpoint,
    };
  }

  private findFreePort(): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = net.createServer();
      server.unref();
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = addr && typeof addr === 'object' ? addr.port : 0;
        server.close(() => resolve(port));
      });
    });
  }

  private async fetchWsEndpoint(port: number, retries = 15): Promise<string | undefined> {
    for (let i = 0; i < retries; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
          signal: AbortSignal.timeout(800),
        });
        if (res.ok) {
          const data = (await res.json()) as { webSocketDebuggerUrl?: string };
          if (data.webSocketDebuggerUrl) return data.webSocketDebuggerUrl;
        }
      } catch {
        // wait and retry while Chrome finishes starting
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    return undefined;
  }

  public isRunning(profileId: string): boolean {
    return this.running.has(profileId);
  }

  private resolveEffectiveProxy(profile: BrowserProfile): ProxyConfig | null {
    if (profile.proxyMode === 'none') return null;
    if (profile.proxyMode === 'saved' && profile.savedProxyId) {
      const saved = this.db.getProxyById(profile.savedProxyId);
      if (!saved) return null;
      return {
        type: saved.type,
        host: saved.host,
        port: saved.port,
        username: saved.username,
        password: saved.password,
      };
    }
    if (profile.proxyMode === 'custom' && profile.proxy.type !== 'none' && profile.proxy.host && profile.proxy.port) {
      return profile.proxy;
    }
    return null;
  }

  private ensureProxyAuthExtension(profileDir: string, proxy: ProxyConfig): string | null {
    if (!proxy.username) return null;
    const extDir = path.join(profileDir, '.orbit-proxy-auth');
    fs.mkdirSync(extDir, { recursive: true });

    const manifest = {
      version: '1.0.0',
      manifest_version: 3,
      name: 'Orbit Proxy Auth Helper',
      permissions: ['webRequest', 'webRequestAuthProvider'],
      host_permissions: ['<all_urls>'],
      background: {
        service_worker: 'background.js',
      },
    };

    const backgroundJs = `
chrome.webRequest.onAuthRequired.addListener(
  function () {
    return {
      authCredentials: {
        username: ${JSON.stringify(proxy.username || '')},
        password: ${JSON.stringify(proxy.password || '')}
      }
    };
  },
  { urls: ["<all_urls>"] },
  ["blocking"]
);
`;

    fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
    fs.writeFileSync(path.join(extDir, 'background.js'), backgroundJs, 'utf-8');
    return extDir;
  }

  private ensureFingerprintExtension(
    profileDir: string,
    fp?: ProfileFingerprint,
    extra?: { language?: string; geo?: { lat: number; lon: number } }
  ): string | null {
    if (!fp || !fp.enabled) return null;
    const extDir = path.join(profileDir, '.orbit-fingerprint');
    fs.mkdirSync(extDir, { recursive: true });

    const manifest = {
      version: '1.1.0',
      manifest_version: 3,
      name: 'Orbit Identity Guard',
      content_scripts: [
        {
          matches: ['<all_urls>'],
          js: ['inject.js'],
          run_at: 'document_start',
          all_frames: true,
          world: 'MAIN',
        },
      ],
    };

    const lang = extra?.language || 'pt-BR';
    const baseLang = lang.split('-')[0];
    const languages = Array.from(new Set([lang, baseLang, 'en-US', 'en']));
    const geoJson = extra?.geo ? JSON.stringify(extra.geo) : 'null';

    const injectJs = `
(function () {
  const cfg = ${JSON.stringify(fp)};
  const langs = ${JSON.stringify(languages)};
  const geo = ${geoJson};

  // Mask patched functions so Function.prototype.toString() reports [native code]
  const origToString = Function.prototype.toString;
  const nativeMap = new WeakMap();
  const markNative = (fn, name) => {
    nativeMap.set(fn, 'function ' + name + '() { [native code] }');
    return fn;
  };
  const patchedToString = function toString() {
    if (nativeMap.has(this)) return nativeMap.get(this);
    return origToString.apply(this, arguments);
  };
  nativeMap.set(patchedToString, 'function toString() { [native code] }');
  try {
    Object.defineProperty(Function.prototype, 'toString', {
      value: patchedToString,
      writable: true,
      configurable: true,
    });
  } catch {}

  const define = (obj, prop, value) => {
    try {
      const getter = markNative(function () { return value; }, 'get ' + prop);
      Object.defineProperty(obj, prop, { get: getter, configurable: true });
    } catch {}
  };

  // Hide webdriver flag
  define(Navigator.prototype, 'webdriver', false);

  // Navigator & Screen
  if (cfg.platform) define(Navigator.prototype, 'platform', cfg.platform);
  if (cfg.hardwareConcurrency) define(Navigator.prototype, 'hardwareConcurrency', Number(cfg.hardwareConcurrency));
  if (cfg.deviceMemory) define(Navigator.prototype, 'deviceMemory', Number(cfg.deviceMemory));
  if (cfg.doNotTrack && cfg.doNotTrack !== 'unset') define(Navigator.prototype, 'doNotTrack', cfg.doNotTrack);
  if (Array.isArray(langs) && langs.length > 0) {
    define(Navigator.prototype, 'language', langs[0]);
    define(Navigator.prototype, 'languages', Object.freeze(langs.slice()));
  }

  // Client Hints (navigator.userAgentData) aligned with OS
  try {
    if (navigator.userAgentData && cfg.os) {
      const origUad = navigator.userAgentData;
      const uaPlatform = cfg.os === 'macOS' ? 'macOS' : cfg.os === 'Windows' ? 'Windows' : 'Linux';
      const origGetHigh = origUad.getHighEntropyValues?.bind(origUad);
      const patchedGetHigh = markNative(function getHighEntropyValues(hints) {
        return (origGetHigh ? origGetHigh(hints) : Promise.resolve({})).then((res) => ({
          ...res,
          platform: uaPlatform,
          platformVersion: cfg.os === 'Windows' ? '15.0.0' : cfg.os === 'macOS' ? '14.6.0' : '6.8.0',
          architecture: 'x86',
          bitness: '64',
        }));
      }, 'getHighEntropyValues');
      const uadProxy = {
        brands: origUad.brands,
        mobile: false,
        platform: uaPlatform,
        getHighEntropyValues: patchedGetHigh,
        toJSON: markNative(function toJSON() {
          return { brands: origUad.brands, mobile: false, platform: uaPlatform };
        }, 'toJSON'),
      };
      define(Navigator.prototype, 'userAgentData', uadProxy);
    }
  } catch {}

  // Coherent Geolocation from Proxy Country
  if (geo && navigator.geolocation && navigator.geolocation.getCurrentPosition) {
    const fakePos = {
      coords: {
        latitude: geo.lat,
        longitude: geo.lon,
        accuracy: 42,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
      },
      timestamp: Date.now(),
    };
    navigator.geolocation.getCurrentPosition = markNative(function getCurrentPosition(success) {
      if (typeof success === 'function') setTimeout(() => success(fakePos), 15);
    }, 'getCurrentPosition');
    navigator.geolocation.watchPosition = markNative(function watchPosition(success) {
      if (typeof success === 'function') setTimeout(() => success(fakePos), 15);
      return 1;
    }, 'watchPosition');
  }

  if (cfg.screenWidth && cfg.screenHeight) {
    define(Screen.prototype, 'width', Number(cfg.screenWidth));
    define(Screen.prototype, 'height', Number(cfg.screenHeight));
    define(Screen.prototype, 'availWidth', Number(cfg.screenWidth));
    define(Screen.prototype, 'availHeight', Number(cfg.screenHeight) - 40);
  }
  if (cfg.devicePixelRatio) {
    define(window, 'devicePixelRatio', Number(cfg.devicePixelRatio));
  }

  // WebGL Vendor & Renderer
  const patchWebGL = (Proto) => {
    if (!Proto || !Proto.prototype) return;
    const orig = Proto.prototype.getParameter;
    Proto.prototype.getParameter = markNative(function getParameter(param) {
      if (param === 37445 && cfg.webglVendor) return cfg.webglVendor;
      if (param === 37446 && cfg.webglRenderer) return cfg.webglRenderer;
      return orig.apply(this, arguments);
    }, 'getParameter');
  };
  patchWebGL(window.WebGLRenderingContext);
  patchWebGL(window.WebGL2RenderingContext);

  // Deterministic seeded PRNG for consistent per-profile noise
  const seedOffset = ((Number(cfg.seed) || 12345) % 7) - 3;

  // Canvas Fingerprint Noise (deterministic)
  if (cfg.canvasNoise === 'noise') {
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = markNative(function toDataURL() {
      try {
        const ctx = this.getContext('2d');
        if (ctx && this.width > 0 && this.height > 0 && this.width <= 1024 && this.height <= 1024) {
          const img = ctx.getImageData(0, 0, Math.min(4, this.width), Math.min(4, this.height));
          if (img && img.data && img.data.length >= 4) {
            img.data[0] = Math.max(0, Math.min(255, img.data[0] + (seedOffset === 0 ? 1 : seedOffset)));
            ctx.putImageData(img, 0, 0);
          }
        }
      } catch {}
      return origToDataURL.apply(this, arguments);
    }, 'toDataURL');
  }

  // AudioContext Fingerprint Noise (deterministic)
  if (cfg.audioNoise === 'noise' && window.AudioBuffer && AudioBuffer.prototype.getChannelData) {
    const origGetChannelData = AudioBuffer.prototype.getChannelData;
    const delta = ((Number(cfg.seed) || 12345) % 100) * 1e-7;
    AudioBuffer.prototype.getChannelData = markNative(function getChannelData() {
      const data = origGetChannelData.apply(this, arguments);
      if (data && data.length > 0) {
        data[0] = data[0] + delta;
      }
      return data;
    }, 'getChannelData');
  }
})();
`;

    fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
    fs.writeFileSync(path.join(extDir, 'inject.js'), injectJs, 'utf-8');
    return extDir;
  }

  public clearProfileCache(profileId: string): { ok: boolean; freedBytes: number; error?: string } {
    if (this.running.has(profileId)) {
      return {
        ok: false,
        freedBytes: 0,
        error: 'Feche o navegador deste perfil antes de limpar o cache.',
      };
    }
    const profile = this.db.getProfile(profileId);
    if (!profile) {
      return { ok: false, freedBytes: 0, error: 'Perfil não encontrado.' };
    }

    const profileDir = this.db.getProfileDataDir(profileId);
    const roots = [profileDir, path.join(profileDir, 'Default')];
    let freedBytes = 0;

    for (const root of roots) {
      for (const sub of CACHE_SUBDIRS) {
        const target = path.join(root, sub);
        if (fs.existsSync(target)) {
          freedBytes += getDirectorySize(target);
          try {
            fs.rmSync(target, { recursive: true, force: true });
          } catch {
            // ignore locked files
          }
        }
      }
    }

    this.db.logActivity(
      'cache_cleared',
      profile.name,
      `${(freedBytes / (1024 * 1024)).toFixed(1)} MB liberados`
    );
    return { ok: true, freedBytes };
  }

  private sanitizeLocalState(profileDir: string, profileName: string, accountEmail?: string): void {
    const localStatePath = path.join(profileDir, 'Local State');
    if (!fs.existsSync(localStatePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(localStatePath, 'utf-8')) as {
        os_crypt?: unknown;
        profile?: {
          last_used?: string;
          last_active_profiles?: string[];
          info_cache?: Record<string, Record<string, unknown>>;
        };
      };
      const cacheKeys = Object.keys(parsed.profile?.info_cache || {});
      const needsFix =
        parsed.profile?.last_used !== 'Default' ||
        cacheKeys.length > 1 ||
        (cacheKeys.length === 1 && cacheKeys[0] !== 'Default');

      if (!needsFix) return;

      const defaultEntry = parsed.profile?.info_cache?.Default || {};
      const clean: Record<string, unknown> = {
        profile: {
          last_used: 'Default',
          last_active_profiles: ['Default'],
          info_cache: {
            Default: {
              ...defaultEntry,
              name: profileName || String(defaultEntry.name || 'Perfil'),
              shortcut_name: profileName || String(defaultEntry.shortcut_name || 'Perfil'),
              user_name: accountEmail || String(defaultEntry.user_name || ''),
            },
          },
        },
      };
      if (parsed.os_crypt) {
        clean.os_crypt = parsed.os_crypt;
      }
      fs.writeFileSync(localStatePath, JSON.stringify(clean, null, 2), 'utf-8');
    } catch {
      // Ignore unreadable Local State
    }
  }

  public async launchProfile(
    profileId: string,
    extraUrls?: string[],
    opts?: {
      remoteDebugging?: boolean;
      windowBounds?: { x: number; y: number; width: number; height: number };
    }
  ): Promise<{ ok: boolean; pid?: number; debugPort?: number; wsEndpoint?: string; error?: string }> {
    const existing = this.running.get(profileId);
    if (existing) {
      return {
        ok: true,
        pid: existing.child.pid,
        debugPort: existing.debugPort,
        wsEndpoint: existing.wsEndpoint,
      };
    }

    const profile = this.db.getProfile(profileId);
    if (!profile) {
      return { ok: false, error: 'Perfil não encontrado.' };
    }

    const settings = this.db.getState().settings;
    const chromePath =
      (profile.browserExecutablePath && profile.browserExecutablePath.trim()) ||
      settings.chromeExecutablePath;
    if (!chromePath || !fs.existsSync(chromePath)) {
      return {
        ok: false,
        error: `Executável do navegador não encontrado em "${chromePath}". Ajuste o motor nas Configurações ou no perfil.`,
      };
    }

    const profileDir = this.db.getProfileDataDir(profileId);
    fs.mkdirSync(profileDir, { recursive: true });
    this.sanitizeLocalState(profileDir, profile.name, profile.accountEmail);

    // Resolve saved proxy geo info for optional automatic TZ / language matching
    const savedProxy =
      profile.proxyMode === 'saved' && profile.savedProxyId
        ? this.db.getProxyById(profile.savedProxyId)
        : undefined;
    const useAutoGeo = Boolean(profile.autoGeoFromProxy && savedProxy);
    const effectiveTimezone =
      (useAutoGeo && savedProxy?.timezone) || profile.timezone || settings.defaultTimezone || '';
    const langFromCountry = (country?: string): string | null => {
      if (!country) return null;
      const c = country.toLowerCase();
      if (c.includes('brazil') || c.includes('brasil')) return 'pt-BR';
      if (c.includes('portugal')) return 'pt-PT';
      if (c.includes('united states') || c === 'us') return 'en-US';
      if (c.includes('united kingdom') || c === 'gb' || c === 'uk') return 'en-GB';
      if (c.includes('canada')) return 'en-CA';
      if (c.includes('spain') || c.includes('españa')) return 'es-ES';
      if (c.includes('mexico') || c.includes('argentina') || c.includes('colombia')) return 'es-419';
      if (c.includes('france')) return 'fr-FR';
      if (c.includes('germany')) return 'de-DE';
      if (c.includes('italy')) return 'it-IT';
      if (c.includes('netherlands')) return 'nl-NL';
      return null;
    };
    const effectiveLang =
      (useAutoGeo && langFromCountry(savedProxy?.country)) ||
      profile.language ||
      settings.defaultLanguage ||
      'pt-BR';

    const args: string[] = [
      `--user-data-dir=${profileDir}`,
      '--profile-directory=Default',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-mode',
      `--lang=${effectiveLang}`,
    ];

    if (profile.webrtcProtection) {
      args.push('--force-webrtc-ip-handling-policy=disable_non_proxied_udp');
    }

    if (opts?.windowBounds) {
      args.push(`--window-position=${opts.windowBounds.x},${opts.windowBounds.y}`);
      args.push(`--window-size=${opts.windowBounds.width},${opts.windowBounds.height}`);
    } else if (profile.windowSize && /^\d+,\d+$/.test(profile.windowSize.trim())) {
      args.push(`--window-size=${profile.windowSize.trim()}`);
    }

    if (profile.userAgent && profile.userAgent.trim().length > 0) {
      args.push(`--user-agent=${profile.userAgent.trim()}`);
    }

    // Collect extensions: project extensions + optional fingerprint guard + optional proxy auth extension
    const geoFromCountry = (country?: string): { lat: number; lon: number } | undefined => {
      if (!country) return undefined;
      const c = country.toLowerCase();
      if (c.includes('brazil') || c.includes('brasil') || c === 'br') return { lat: -23.5505, lon: -46.6333 };
      if (c.includes('portugal') || c === 'pt') return { lat: 38.7223, lon: -9.1393 };
      if (c.includes('united states') || c === 'us') return { lat: 40.7128, lon: -74.006 };
      if (c.includes('united kingdom') || c === 'gb' || c === 'uk') return { lat: 51.5072, lon: -0.1276 };
      if (c.includes('canada') || c === 'ca') return { lat: 43.6532, lon: -79.3832 };
      if (c.includes('germany') || c === 'de') return { lat: 52.52, lon: 13.405 };
      if (c.includes('france') || c === 'fr') return { lat: 48.8566, lon: 2.3522 };
      if (c.includes('spain') || c === 'es') return { lat: 40.4168, lon: -3.7038 };
      if (c.includes('netherlands') || c === 'nl') return { lat: 52.3676, lon: 4.9041 };
      return undefined;
    };
    const extensionDirs: string[] = [];
    const fpExtDir = this.ensureFingerprintExtension(profileDir, profile.fingerprint, {
      language: effectiveLang,
      geo: useAutoGeo ? geoFromCountry(savedProxy?.country) : undefined,
    });
    if (fpExtDir) {
      extensionDirs.push(fpExtDir);
    }
    const project = this.db.getProject(profile.projectId);
    if (project?.extensionPaths) {
      for (const ext of project.extensionPaths) {
        if (ext && fs.existsSync(ext)) {
          extensionDirs.push(ext);
        }
      }
    }

    const proxy = this.resolveEffectiveProxy(profile);
    if (proxy && proxy.type !== 'none' && proxy.host && proxy.port) {
      args.push(`--proxy-server=${proxy.type}://${proxy.host}:${proxy.port}`);
      const extDir = this.ensureProxyAuthExtension(profileDir, proxy);
      if (extDir) {
        extensionDirs.push(extDir);
      }
    }

    if (extensionDirs.length > 0) {
      args.push(`--load-extension=${extensionDirs.join(',')}`);
    }

    const cleanExtraUrls = Array.isArray(extraUrls)
      ? extraUrls.map((u) => u.trim()).filter(Boolean)
      : [];
    const urls =
      cleanExtraUrls.length > 0
        ? cleanExtraUrls
        : (profile.startupUrls || []).map((u) => u.trim()).filter(Boolean);
    if (urls.length > 0) {
      args.push(...urls);
    } else {
      args.push('https://www.google.com');
    }

    const pendingCookiesPath = path.join(profileDir, 'orbit-pending-cookies.json');
    const hasPendingCookies = fs.existsSync(pendingCookiesPath);

    let debugPort: number | undefined;
    if (opts?.remoteDebugging || hasPendingCookies) {
      try {
        debugPort = await this.findFreePort();
        if (debugPort > 0) {
          args.push(`--remote-debugging-port=${debugPort}`);
          args.push('--remote-debugging-address=127.0.0.1');
        }
      } catch {
        debugPort = undefined;
      }
    }

    const env: NodeJS.ProcessEnv = { ...process.env };
    if (effectiveTimezone.trim()) {
      env.TZ = effectiveTimezone.trim();
    }

    try {
      const child = spawn(chromePath, args, {
        env,
        detached: false,
        stdio: 'ignore',
      });

      const startedAt = new Date().toISOString();
      const entry: RunningEntry = { profileId, child, startedAt, debugPort };
      this.running.set(profileId, entry);
      this.db.updateProfile(profileId, { lastLaunchedAt: startedAt });
      this.db.logActivity(
        'launch',
        profile.name,
        proxy
          ? `Via ${proxy.type.toUpperCase()}://${proxy.host}:${proxy.port}${debugPort ? ` • CDP :${debugPort}` : ''}`
          : debugPort
            ? `Conexão direta • CDP :${debugPort}`
            : 'Conexão direta'
      );
      this.onChange(this.getRunningList());

      child.on('exit', () => {
        const wasRunning = this.running.delete(profileId);
        this.onChange(this.getRunningList());
        if (wasRunning) {
          this.db.logActivity('stop', profile.name);
          if (this.onProfileClosed) {
            this.onProfileClosed(profileId);
          }
        }
      });

      child.on('error', () => {
        this.running.delete(profileId);
        this.onChange(this.getRunningList());
      });

      let wsEndpoint: string | undefined;
      if (debugPort) {
        wsEndpoint = await this.fetchWsEndpoint(debugPort);
        entry.wsEndpoint = wsEndpoint;
        this.onChange(this.getRunningList());

        if (hasPendingCookies) {
          this.injectPendingCookiesViaCdp(debugPort, pendingCookiesPath).catch(() => {});
        }
      }

      return { ok: true, pid: child.pid, debugPort, wsEndpoint };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao iniciar o Google Chrome.',
      };
    }
  }

  private async sendCdpCommand(
    wsUrl: string,
    method: string,
    params: Record<string, unknown> = {}
  ): Promise<boolean> {
    const WS = (globalThis as unknown as { WebSocket?: typeof WebSocket }).WebSocket;
    if (!WS) return false;
    return new Promise((resolve) => {
      try {
        const ws = new WS(wsUrl);
        const timer = setTimeout(() => {
          try {
            ws.close();
          } catch {}
          resolve(false);
        }, 4000);
        ws.onopen = () => {
          ws.send(JSON.stringify({ id: 1, method, params }));
        };
        ws.onmessage = () => {
          clearTimeout(timer);
          try {
            ws.close();
          } catch {}
          resolve(true);
        };
        ws.onerror = () => {
          clearTimeout(timer);
          resolve(false);
        };
      } catch {
        resolve(false);
      }
    });
  }

  private async injectPendingCookiesViaCdp(debugPort: number, pendingPath: string): Promise<void> {
    if (!fs.existsSync(pendingPath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(pendingPath, 'utf-8')) as Array<Record<string, unknown>>;
      if (!Array.isArray(raw) || raw.length === 0) return;

      let pageTarget: { type?: string; webSocketDebuggerUrl?: string } | undefined;
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          const listRes = await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
            signal: AbortSignal.timeout(1500),
          });
          if (listRes.ok) {
            const targets = (await listRes.json()) as Array<{
              type?: string;
              webSocketDebuggerUrl?: string;
            }>;
            pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
            if (pageTarget) break;
          }
        } catch {
          // retry while first tab initializes
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      if (!pageTarget?.webSocketDebuggerUrl) return;

      const cookies = raw
        .filter((c) => typeof c.name === 'string' && typeof c.value === 'string' && typeof c.domain === 'string')
        .map((c) => ({
          name: String(c.name),
          value: String(c.value),
          domain: String(c.domain),
          path: typeof c.path === 'string' ? c.path : '/',
          secure: Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          expires:
            typeof c.expirationDate === 'number'
              ? c.expirationDate
              : typeof c.expires === 'number'
                ? c.expires
                : undefined,
        }));

      if (cookies.length > 0) {
        const ok = await this.sendCdpCommand(pageTarget.webSocketDebuggerUrl, 'Network.setCookies', {
          cookies,
        });
        if (ok) {
          fs.rmSync(pendingPath, { force: true });
        }
      }
    } catch {
      // keep pending file for next launch if injection failed
    }
  }

  public async runCookieRobot(
    profileId: string,
    urls: string[],
    staySecondsPerSite = 6
  ): Promise<{ ok: boolean; visitedCount: number; message: string }> {
    const cleanUrls = urls
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));
    if (cleanUrls.length === 0) {
      return { ok: false, visitedCount: 0, message: 'Informe pelo menos uma URL válida (http/https).' };
    }
    const profile = this.db.getProfile(profileId);
    if (!profile) {
      return { ok: false, visitedCount: 0, message: 'Perfil não encontrado.' };
    }
    if (this.running.has(profileId)) {
      return { ok: false, visitedCount: 0, message: 'Feche este perfil antes de iniciar o Cookie Robot.' };
    }

    const launch = await this.launchProfile(profileId, cleanUrls, { remoteDebugging: true });
    if (!launch.ok) {
      return { ok: false, visitedCount: 0, message: launch.error || 'Falha ao abrir o navegador.' };
    }

    const totalWaitMs = Math.max(3, Math.min(30, staySecondsPerSite)) * 1000 * Math.min(cleanUrls.length, 6);
    // Mid-way through warmup, attempt to auto-accept cookie consent banners & gently scroll via CDP
    await new Promise((r) => setTimeout(r, Math.min(4000, totalWaitMs / 2)));
    if (launch.debugPort) {
      try {
        const listRes = await fetch(`http://127.0.0.1:${launch.debugPort}/json/list`, {
          signal: AbortSignal.timeout(2000),
        });
        if (listRes.ok) {
          const targets = (await listRes.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
          const acceptScript = `(() => {
            window.scrollBy({ top: 320, behavior: 'smooth' });
            const btns = Array.from(document.querySelectorAll('button, a, [role="button"]'));
            const match = btns.find(b => /accept all|aceitar tudo|aceitar cookies|concordo|i agree|allow all/i.test((b.textContent || '').trim()));
            if (match) match.click();
          })();`;
          for (const t of targets.filter((x) => x.type === 'page' && x.webSocketDebuggerUrl).slice(0, 6)) {
            await this.sendCdpCommand(t.webSocketDebuggerUrl!, 'Runtime.evaluate', {
              expression: acceptScript,
            });
          }
        }
      } catch {
        // ignore transient CDP errors during warmup
      }
    }

    await new Promise((r) => setTimeout(r, Math.max(1000, totalWaitMs - 4000)));
    this.stopProfile(profileId);
    // Only transition explicitly 'warming' profiles to 'active'; never overwrite verification/pending_payment/banned
    if (profile.accountStatus === 'warming') {
      this.db.updateProfile(profileId, { accountStatus: 'active' });
    }
    this.db.logActivity(
      'launch',
      profile.name,
      `Cookie Robot concluído (${cleanUrls.length} sites)`
    );

    return {
      ok: true,
      visitedCount: cleanUrls.length,
      message: `Aquecimento concluído em "${profile.name}" (${cleanUrls.length} site(s) visitados e cookies salvos).`,
    };
  }

  public stopProfile(profileId: string): { ok: boolean; error?: string } {
    const entry = this.running.get(profileId);
    if (!entry) {
      return { ok: true };
    }
    try {
      if (process.platform === 'win32' && entry.child.pid) {
        spawn('taskkill', ['/PID', String(entry.child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        entry.child.kill('SIGTERM');
      }
      this.running.delete(profileId);
      const profile = this.db.getProfile(profileId);
      if (profile) this.db.logActivity('stop', profile.name, 'Encerrado pelo painel');
      this.onChange(this.getRunningList());
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Não foi possível encerrar o navegador.',
      };
    }
  }

  public stopAll(): void {
    for (const [id] of this.running) {
      this.stopProfile(id);
    }
  }

  private queryGeoViaHttpProxy(
    proxy: ProxyConfig,
    portNum: number
  ): Promise<Partial<ProxyTestResult>> {
    return new Promise((resolve) => {
      const headers: Record<string, string> = {
        Host: 'ip-api.com',
        'User-Agent': 'OrbitProfiles/2.0',
      };
      if (proxy.username) {
        const token = Buffer.from(`${proxy.username}:${proxy.password || ''}`).toString('base64');
        headers['Proxy-Authorization'] = `Basic ${token}`;
      }

      const req = http.request(
        {
          host: proxy.host.trim(),
          port: portNum,
          method: 'GET',
          path: 'http://ip-api.com/json/?fields=status,country,countryCode,city,timezone,query',
          headers,
          timeout: 4500,
        },
        (res) => {
          let body = '';
          res.on('data', (chunk) => {
            body += chunk.toString();
          });
          res.on('end', () => {
            try {
              const data = JSON.parse(body);
              if (data.status === 'success') {
                resolve({
                  ip: data.query,
                  country: data.country,
                  countryCode: data.countryCode,
                  city: data.city,
                  timezone: data.timezone,
                });
                return;
              }
            } catch {
              // ignore parse error
            }
            resolve({});
          });
        }
      );

      req.on('timeout', () => {
        req.destroy();
        resolve({});
      });
      req.on('error', () => {
        resolve({});
      });
      req.end();
    });
  }

  public async testProxy(proxy: ProxyConfig): Promise<ProxyTestResult> {
    if (!proxy.host || !proxy.port) {
      return { ok: false, error: 'Informe o host e a porta do proxy.' };
    }
    const portNum = Number(proxy.port);
    if (Number.isNaN(portNum) || portNum <= 0 || portNum > 65535) {
      return { ok: false, error: 'Porta inválida.' };
    }

    const tcpResult = await new Promise<ProxyTestResult>((resolve) => {
      const start = Date.now();
      const socket = net.createConnection({
        host: proxy.host.trim(),
        port: portNum,
        timeout: 4500,
      });

      socket.on('connect', () => {
        const latencyMs = Date.now() - start;
        socket.destroy();
        resolve({ ok: true, latencyMs });
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({ ok: false, error: 'Tempo limite excedido (timeout 4.5s).' });
      });

      socket.on('error', (err) => {
        socket.destroy();
        resolve({ ok: false, error: err.message });
      });
    });

    if (!tcpResult.ok) return tcpResult;

    if (proxy.type === 'http' || proxy.type === 'https') {
      const geo = await this.queryGeoViaHttpProxy(proxy, portNum);
      return { ...tcpResult, ...geo };
    }

    return tcpResult;
  }

  public async getChromeVersionInfo(): Promise<ChromeVersionInfo> {
    const chromePath = this.db.getState().settings.chromeExecutablePath || '';
    let installedVersion: string | null = null;

    if (chromePath && fs.existsSync(chromePath)) {
      if (process.platform === 'win32') {
        // On Windows, Chrome stores version-named subfolders next to chrome.exe
        try {
          const appDir = path.dirname(chromePath);
          const entries = fs.readdirSync(appDir, { withFileTypes: true });
          const verDir = entries
            .filter((e) => e.isDirectory() && /^\d+\.\d+\.\d+\.\d+$/.test(e.name))
            .map((e) => e.name)
            .sort()
            .pop();
          if (verDir) installedVersion = verDir;
        } catch {
          // ignore
        }
      } else {
        try {
          const out = execFileSync(chromePath, ['--version'], {
            encoding: 'utf-8',
            timeout: 4000,
          }).trim();
          const match = out.match(/(\d+\.\d+\.\d+\.\d+)/);
          installedVersion = match ? match[1] : out;
        } catch {
          // ignore
        }
      }
    }

    const platformKey =
      process.platform === 'win32' ? 'win64' : process.platform === 'darwin' ? 'mac_arm64' : 'linux';

    let latestVersion: string | null = null;
    try {
      const res = await fetch(
        `https://versionhistory.googleapis.com/v1/chrome/platforms/${platformKey}/channels/stable/versions?pageSize=1`
      );
      if (res.ok) {
        const data = (await res.json()) as { versions?: Array<{ version?: string }> };
        latestVersion = data.versions?.[0]?.version || null;
      }
    } catch {
      // Offline or unreachable
    }

    const compareVersions = (a: string, b: string): number => {
      const pa = a.split('.').map(Number);
      const pb = b.split('.').map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff !== 0) return diff;
      }
      return 0;
    };

    const hasUpdate = Boolean(
      installedVersion && latestVersion && compareVersions(latestVersion, installedVersion) > 0
    );

    const updateHint =
      process.platform === 'win32'
        ? 'Abra o Google Chrome em chrome://settings/help ou baixe o instalador oficial.'
        : process.platform === 'darwin'
          ? 'Abra o Google Chrome em chrome://settings/help para atualizar.'
          : 'No Fedora/Linux, execute: sudo dnf upgrade google-chrome-stable (ou apt upgrade google-chrome-stable).';

    return {
      ok: Boolean(installedVersion),
      installedVersion,
      latestVersion,
      hasUpdate,
      executablePath: chromePath,
      platform: process.platform,
      updateHint,
      downloadUrl: 'https://www.google.com/chrome/',
    };
  }

  private getTargetChromePlatform(): string {
    return process.platform === 'win32'
      ? process.arch === 'ia32'
        ? 'win32'
        : 'win64'
      : process.platform === 'darwin'
        ? process.arch === 'arm64'
          ? 'mac-arm64'
          : 'mac-x64'
        : process.arch === 'arm64'
          ? 'linux-arm64'
          : 'linux64';
  }

  public async listAvailableChromeVersions(): Promise<AvailableChromeVersion[]> {
    const targetPlatform = this.getTargetChromePlatform();
    const channelByVersion = new Map<string, 'Stable' | 'Beta' | 'Dev' | 'Canary'>();

    try {
      const chRes = await fetch(
        'https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json'
      );
      if (chRes.ok) {
        const chData = (await chRes.json()) as {
          channels?: Record<string, { version?: string }>;
        };
        for (const chName of ['Stable', 'Beta', 'Dev', 'Canary'] as const) {
          const v = chData.channels?.[chName]?.version;
          if (v) channelByVersion.set(v, chName);
        }
      }
    } catch {
      // ignore channel tagging error
    }

    const res = await fetch(
      'https://googlechromelabs.github.io/chrome-for-testing/latest-versions-per-milestone-with-downloads.json'
    );
    if (!res.ok) return [];

    const data = (await res.json()) as {
      milestones?: Record<
        string,
        {
          milestone: string;
          version: string;
          downloads?: { chrome?: Array<{ platform: string; url: string }> };
        }
      >;
    };

    const list: AvailableChromeVersion[] = [];
    for (const m of Object.values(data.milestones || {})) {
      const dl = m.downloads?.chrome?.find((d) => d.platform === targetPlatform);
      if (!dl) continue;
      list.push({
        milestone: m.milestone,
        version: m.version,
        channel: channelByVersion.get(m.version),
        downloadUrl: dl.url,
      });
    }

    return list.sort((a, b) => Number(b.milestone) - Number(a.milestone));
  }

  public async downloadEmbeddedBrowser(
    onProgress: (p: BrowserDownloadProgress) => void,
    requestedVersion?: string,
    requestedUrl?: string
  ): Promise<{ ok: boolean; version?: string; executablePath?: string; error?: string }> {
    try {
      let version = requestedVersion;
      let downloadUrl = requestedUrl;

      if (!version || !downloadUrl) {
        onProgress({
          stage: 'fetching',
          percent: 2,
          message: 'Consultando versão estável oficial do Google Chrome...',
        });
        const all = await this.listAvailableChromeVersions();
        const chosen = all.find((v) => v.channel === 'Stable') || all[0];
        if (!chosen) {
          throw new Error('Nenhuma versão disponível para sua plataforma.');
        }
        version = chosen.version;
        downloadUrl = chosen.downloadUrl;
      }

      const embRoot = this.db.getEmbeddedBrowserDir();
      const versionDir = path.join(embRoot, version);
      fs.mkdirSync(versionDir, { recursive: true });
      const tmpZip = path.join(versionDir, 'chrome-embedded.zip');

      const dlRes = await fetch(downloadUrl);
      if (!dlRes.ok || !dlRes.body) {
        throw new Error(`Falha no download do motor Chrome (HTTP ${dlRes.status}).`);
      }

      const totalBytes = Number(dlRes.headers.get('content-length') || 0);
      const totalMb = totalBytes > 0 ? Number((totalBytes / (1024 * 1024)).toFixed(1)) : undefined;

      const reader = dlRes.body.getReader();
      const writer = fs.createWriteStream(tmpZip);
      let downloaded = 0;
      let lastEmit = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        writer.write(Buffer.from(value));
        downloaded += value.byteLength;
        const now = Date.now();
        if (now - lastEmit > 250) {
          lastEmit = now;
          const pct = totalBytes > 0 ? Math.min(85, Math.round((downloaded / totalBytes) * 85)) : 40;
          onProgress({
            stage: 'downloading',
            percent: pct,
            downloadedMb: Number((downloaded / (1024 * 1024)).toFixed(1)),
            totalMb,
            version,
            message: `Baixando Google Chrome ${version}...`,
          });
        }
      }

      await new Promise<void>((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
        writer.end();
      });

      onProgress({
        stage: 'extracting',
        percent: 90,
        version,
        message: `Extraindo Google Chrome ${version}...`,
      });

      if (process.platform !== 'win32') {
        try {
          execFileSync('unzip', ['-qo', tmpZip, '-d', versionDir], { timeout: 120000 });
        } catch {
          const zip = new AdmZip(tmpZip);
          zip.extractAllTo(versionDir, true);
        }
      } else {
        const zip = new AdmZip(tmpZip);
        zip.extractAllTo(versionDir, true);
      }

      try {
        fs.unlinkSync(tmpZip);
      } catch {
        // ignore
      }

      const exePath = findEmbeddedBrowserExecutable(this.db.getBaseDir(), version);
      if (!exePath) {
        throw new Error('Executável não encontrado após extração do motor embutido.');
      }

      if (process.platform !== 'win32') {
        try {
          fs.chmodSync(exePath, 0o755);
        } catch {
          // ignore
        }
      }

      this.db.updateSettings({ chromeExecutablePath: exePath });
      this.db.rescanBrowsers();

      onProgress({
        stage: 'done',
        percent: 100,
        version,
        message: `Motor Embutido Chrome ${version} instalado e selecionado!`,
      });

      return { ok: true, version, executablePath: exePath };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar motor embutido.';
      onProgress({ stage: 'error', percent: 0, message: msg });
      return { ok: false, error: msg };
    }
  }

  public removeEmbeddedBrowser(): { ok: boolean } {
    const embDir = this.db.getEmbeddedBrowserDir();
    if (fs.existsSync(embDir)) {
      fs.rmSync(embDir, { recursive: true, force: true });
    }
    this.db.rescanBrowsers();
    return { ok: true };
  }
}
