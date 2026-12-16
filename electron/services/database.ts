import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  ActivityLogEntry,
  AppSettings,
  BackupRecord,
  BrowserProfile,
  OrbitDatabase,
  Project,
  SavedProxy,
} from '../../src/types/orbit';

function findChromeExecutableInRoot(rootDir: string): string | null {
  const candidates = [
    path.join(rootDir, 'chrome-linux64', 'chrome'),
    path.join(rootDir, 'chrome-linux-arm64', 'chrome'),
    path.join(rootDir, 'chrome-win64', 'chrome.exe'),
    path.join(rootDir, 'chrome-win32', 'chrome.exe'),
    path.join(rootDir, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
    path.join(rootDir, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export function findEmbeddedBrowserExecutable(baseDir?: string, specificVersion?: string): string | null {
  if (!baseDir) return null;
  const embRoot = path.join(baseDir, 'embedded-browser');
  if (!fs.existsSync(embRoot)) return null;

  if (specificVersion) {
    return findChromeExecutableInRoot(path.join(embRoot, specificVersion));
  }

  // Check per-version subdirectories first (newest first)
  try {
    const entries = fs.readdirSync(embRoot, { withFileTypes: true });
    const versionDirs = entries
      .filter((e) => e.isDirectory() && /^\d+\./.test(e.name))
      .map((e) => e.name)
      .sort()
      .reverse();
    for (const v of versionDirs) {
      const found = findChromeExecutableInRoot(path.join(embRoot, v));
      if (found) return found;
    }
  } catch {
    // ignore
  }

  // Legacy flat directory fallback
  return findChromeExecutableInRoot(embRoot);
}

export function findAllEmbeddedBrowsers(baseDir?: string): Array<{ name: string; path: string }> {
  if (!baseDir) return [];
  const embRoot = path.join(baseDir, 'embedded-browser');
  if (!fs.existsSync(embRoot)) return [];

  const list: Array<{ name: string; path: string }> = [];
  try {
    const entries = fs.readdirSync(embRoot, { withFileTypes: true });
    const versionDirs = entries
      .filter((e) => e.isDirectory() && /^\d+\./.test(e.name))
      .map((e) => e.name)
      .sort()
      .reverse();
    for (const v of versionDirs) {
      const exe = findChromeExecutableInRoot(path.join(embRoot, v));
      if (exe) {
        list.push({ name: `Orbit Embutido (Chrome ${v})`, path: exe });
      }
    }
  } catch {
    // ignore
  }

  const legacy = findChromeExecutableInRoot(embRoot);
  if (legacy) {
    list.push({ name: 'Orbit Motor Embutido (Chrome Oficial)', path: legacy });
  }
  return list;
}

export function detectInstalledBrowsers(baseDir?: string): Array<{ name: string; path: string }> {
  let candidates: Array<{ name: string; path: string }> = [...findAllEmbeddedBrowsers(baseDir)];

  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env['LOCALAPPDATA'] || '';
    candidates.push(
      { name: 'Google Chrome', path: path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { name: 'Google Chrome (x86)', path: path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      ...(local
        ? [
            { name: 'Google Chrome (Usuário)', path: path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') },
            { name: 'Google Chrome Beta', path: path.join(local, 'Google', 'Chrome Beta', 'Application', 'chrome.exe') },
            { name: 'Google Chrome Canary', path: path.join(local, 'Google', 'Chrome SxS', 'Application', 'chrome.exe') },
            { name: 'Brave Browser (Usuário)', path: path.join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
            { name: 'Vivaldi', path: path.join(local, 'Vivaldi', 'Application', 'vivaldi.exe') },
            { name: 'Opera', path: path.join(local, 'Programs', 'Opera', 'opera.exe') },
            { name: 'Chromium', path: path.join(local, 'Chromium', 'Application', 'chrome.exe') },
            { name: 'Thorium', path: path.join(local, 'Thorium', 'Application', 'thorium.exe') },
          ]
        : []),
      { name: 'Microsoft Edge', path: path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { name: 'Microsoft Edge (x64)', path: path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { name: 'Brave Browser', path: path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
      { name: 'Vivaldi (Sistema)', path: path.join(pf, 'Vivaldi', 'Application', 'vivaldi.exe') },
      { name: 'Opera (Sistema)', path: path.join(pf, 'Opera', 'opera.exe') }
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      { name: 'Google Chrome', path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      { name: 'Google Chrome Beta', path: '/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta' },
      { name: 'Chromium', path: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
      { name: 'Brave Browser', path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
      { name: 'Microsoft Edge', path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
      { name: 'Vivaldi', path: '/Applications/Vivaldi.app/Contents/MacOS/Vivaldi' },
      { name: 'Opera', path: '/Applications/Opera.app/Contents/MacOS/Opera' }
    );
  } else {
    const home = process.env.HOME || '';
    candidates.push(
      { name: 'Google Chrome', path: '/usr/bin/google-chrome-stable' },
      { name: 'Google Chrome', path: '/usr/bin/google-chrome' },
      { name: 'Google Chrome Beta', path: '/usr/bin/google-chrome-beta' },
      { name: 'Google Chrome Dev', path: '/usr/bin/google-chrome-unstable' },
      { name: 'Google Chrome (Flatpak)', path: '/var/lib/flatpak/exports/bin/com.google.Chrome' },
      ...(home
        ? [
            { name: 'Google Chrome (Flatpak User)', path: path.join(home, '.local/share/flatpak/exports/bin/com.google.Chrome') },
            { name: 'Brave (Flatpak User)', path: path.join(home, '.local/share/flatpak/exports/bin/com.brave.Browser') },
            { name: 'Chromium (Flatpak User)', path: path.join(home, '.local/share/flatpak/exports/bin/org.chromium.Chromium') },
            { name: 'Edge (Flatpak User)', path: path.join(home, '.local/share/flatpak/exports/bin/com.microsoft.Edge') },
          ]
        : []),
      { name: 'Chromium', path: '/usr/bin/chromium' },
      { name: 'Chromium Browser', path: '/usr/bin/chromium-browser' },
      { name: 'Chromium (Snap)', path: '/snap/bin/chromium' },
      { name: 'Chromium (Flatpak)', path: '/var/lib/flatpak/exports/bin/org.chromium.Chromium' },
      { name: 'Brave Browser', path: '/usr/bin/brave-browser' },
      { name: 'Brave Browser (Snap)', path: '/snap/bin/brave' },
      { name: 'Brave Browser (Flatpak)', path: '/var/lib/flatpak/exports/bin/com.brave.Browser' },
      { name: 'Microsoft Edge', path: '/usr/bin/microsoft-edge' },
      { name: 'Microsoft Edge Stable', path: '/usr/bin/microsoft-edge-stable' },
      { name: 'Microsoft Edge (Flatpak)', path: '/var/lib/flatpak/exports/bin/com.microsoft.Edge' },
      { name: 'Vivaldi', path: '/usr/bin/vivaldi' },
      { name: 'Vivaldi Stable', path: '/usr/bin/vivaldi-stable' },
      { name: 'Opera', path: '/usr/bin/opera' },
      { name: 'Thorium Browser', path: '/usr/bin/thorium-browser' },
      { name: 'Ungoogled Chromium', path: '/usr/bin/ungoogled-chromium' }
    );
  }

  const seenReal = new Set<string>();
  const found: Array<{ name: string; path: string }> = [];

  for (const c of candidates) {
    try {
      if (fs.existsSync(c.path)) {
        const real = fs.realpathSync(c.path);
        if (!seenReal.has(real)) {
          seenReal.add(real);
          found.push(c);
        }
      }
    } catch {
      // ignore unreadable paths
    }
  }
  return found;
}

export function getDirectorySize(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  try {
    const stack = [dirPath];
    while (stack.length > 0) {
      const current = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          try {
            total += fs.statSync(full).size;
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    return 0;
  }
  return total;
}

const DEFAULT_SUPABASE_URL =
  process.env.ORBIT_SUPABASE_URL || 'https://ouzohiiulrusrcegwvla.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  process.env.ORBIT_SUPABASE_ANON_KEY || 'sb_publishable_k6fNUo0OGu2IXJ2eBH3GHA_GhpB0xnk';

function hashPin(pin: string): string {
  const salt = 'orbit-profiles-lock-v2';
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

export class DatabaseService {
  private baseDir: string;
  private dbPath: string;
  private profilesDir: string;
  private backupsDir: string;
  private db: OrbitDatabase;

  constructor(userDataPath: string) {
    this.baseDir = path.join(userDataPath, 'orbit-data');
    this.dbPath = path.join(this.baseDir, 'db.json');
    this.profilesDir = path.join(this.baseDir, 'profiles');
    this.backupsDir = path.join(this.baseDir, 'backups');

    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.mkdirSync(this.profilesDir, { recursive: true });
    fs.mkdirSync(this.backupsDir, { recursive: true });

    this.db = this.load();
  }

  public getProfilesDir(): string {
    return this.profilesDir;
  }

  public getProfileDataDir(profileId: string): string {
    return path.join(this.profilesDir, profileId);
  }

  public getBackupsDir(): string {
    return this.backupsDir;
  }

  public getBaseDir(): string {
    return this.baseDir;
  }

  public getEmbeddedBrowserDir(): string {
    return path.join(this.baseDir, 'embedded-browser');
  }

  public rescanBrowsers(): Array<{ name: string; path: string }> {
    const detected = detectInstalledBrowsers(this.baseDir);
    this.db.settings.detectedBrowsers = detected;
    if (
      (!this.db.settings.chromeExecutablePath || !fs.existsSync(this.db.settings.chromeExecutablePath)) &&
      detected.length > 0
    ) {
      this.db.settings.chromeExecutablePath = detected[0].path;
    }
    this.save();
    return detected;
  }

  private createDefaultDatabase(): OrbitDatabase {
    const detected = detectInstalledBrowsers(this.baseDir);
    const now = new Date().toISOString();

    const proj1Id = 'proj_' + crypto.randomUUID().slice(0, 8);
    const proj2Id = 'proj_' + crypto.randomUUID().slice(0, 8);

    const projects: Project[] = [
      {
        id: proj1Id,
        name: 'Marketing & Google Ads',
        description: 'Contas de mídia paga, Google Analytics, Search Console e Workspace.',
        color: '#1A73E8',
        icon: 'megaphone',
        extensionPaths: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: proj2Id,
        name: 'Operações & Clientes',
        description: 'Ambientes isolados por cliente para suporte, CRM e contas Google dedicadas.',
        color: '#1E8E3E',
        icon: 'briefcase',
        extensionPaths: [],
        createdAt: now,
        updatedAt: now,
      },
    ];

    const profiles: BrowserProfile[] = [
      {
        id: 'prof_' + crypto.randomUUID().slice(0, 8),
        projectId: proj1Id,
        name: 'Conta Principal — Google Ads',
        accountEmail: 'ads.principal@empresa.com',
        color: '#1A73E8',
        tags: ['Google Ads', 'Produção'],
        notes: 'Perfil dedicado à gestão de campanhas principais e faturamento.',
        startupUrls: ['https://ads.google.com', 'https://mail.google.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: 'pt-BR',
        timezone: 'America/Sao_Paulo',
        windowSize: '1440,900',
        webrtcProtection: true,
        credentials: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prof_' + crypto.randomUUID().slice(0, 8),
        projectId: proj1Id,
        name: 'Social Media & YouTube Studio',
        accountEmail: 'social@empresa.com',
        color: '#D93025',
        tags: ['YouTube', 'Conteúdo'],
        notes: 'Sessão isolada para uploads, comentários e Analytics do canal.',
        startupUrls: ['https://studio.youtube.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: 'pt-BR',
        timezone: 'America/Sao_Paulo',
        windowSize: '1440,900',
        webrtcProtection: false,
        credentials: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prof_' + crypto.randomUUID().slice(0, 8),
        projectId: proj2Id,
        name: 'Cliente Alpha — Workspace',
        accountEmail: 'equipe@clientealpha.com.br',
        color: '#1E8E3E',
        tags: ['Cliente', 'Drive', 'Gmail'],
        notes: 'Acesso exclusivo ao Google Workspace e painel administrativo do Cliente Alpha.',
        startupUrls: ['https://drive.google.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: 'pt-BR',
        timezone: 'America/Sao_Paulo',
        windowSize: '1366,860',
        webrtcProtection: false,
        credentials: [],
        createdAt: now,
        updatedAt: now,
      },
    ];

    const settings: AppSettings = {
      chromeExecutablePath: detected[0]?.path || '/usr/bin/google-chrome',
      detectedBrowsers: detected,
      dataDirectory: this.baseDir,
      theme: 'light',
      defaultLanguage: 'pt-BR',
      defaultTimezone: 'America/Sao_Paulo',
      appLockEnabled: false,
      appLockPinHash: '',
      cloudSync: {
        enabled: false,
        provider: 's3',
        endpoint: '',
        bucket: 'orbit-profiles-backups',
        region: 'us-east-1',
        accessKey: '',
        secretKey: '',
        autoBackupOnClose: false,
        encryptionPassword: '',
      },
      supabase: {
        url: DEFAULT_SUPABASE_URL,
        anonKey: DEFAULT_SUPABASE_ANON_KEY,
        autoSyncOnLaunch: true,
      },
    };

    return {
      projects,
      profiles,
      proxies: [],
      backups: [],
      activityLogs: [],
      settings,
    };
  }

  private load(): OrbitDatabase {
    if (!fs.existsSync(this.dbPath)) {
      const initial = this.createDefaultDatabase();
      this.save(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(this.dbPath, 'utf-8');
      const parsed = JSON.parse(raw) as OrbitDatabase;
      // Migrate older v1 databases cleanly
      if (!Array.isArray(parsed.activityLogs)) parsed.activityLogs = [];
      if (!Array.isArray(parsed.backups)) parsed.backups = [];
      if (!Array.isArray(parsed.proxies)) parsed.proxies = [];
      parsed.settings.detectedBrowsers = detectInstalledBrowsers(this.baseDir);
      if (!parsed.settings.chromeExecutablePath && parsed.settings.detectedBrowsers.length > 0) {
        parsed.settings.chromeExecutablePath = parsed.settings.detectedBrowsers[0].path;
      }
      if (parsed.settings.cloudSync && parsed.settings.cloudSync.encryptionPassword === undefined) {
        parsed.settings.cloudSync.encryptionPassword = '';
      }
      if (!parsed.settings.supabase || !parsed.settings.supabase.url) {
        parsed.settings.supabase = {
          ...(parsed.settings.supabase || {}),
          url: DEFAULT_SUPABASE_URL,
          anonKey: DEFAULT_SUPABASE_ANON_KEY,
          autoSyncOnLaunch: true,
        };
      }
      return parsed;
    } catch {
      const fallback = this.createDefaultDatabase();
      this.save(fallback);
      return fallback;
    }
  }

  private save(data: OrbitDatabase = this.db): void {
    const payload = JSON.stringify(data, null, 2);
    const tmp = `${this.dbPath}.${process.pid}.${crypto.randomUUID().slice(0, 8)}.tmp`;
    try {
      fs.mkdirSync(this.baseDir, { recursive: true });
      fs.writeFileSync(tmp, payload, 'utf-8');
      fs.renameSync(tmp, this.dbPath);
    } catch {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
      try {
        fs.writeFileSync(this.dbPath, payload, 'utf-8');
      } catch {
        // Never crash main process on transient fs race
      }
    }
  }

  public logActivity(
    action: ActivityLogEntry['action'],
    targetName: string,
    details?: string
  ): void {
    const entry: ActivityLogEntry = {
      id: 'log_' + crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      action,
      targetName,
      details,
    };
    this.db.activityLogs.unshift(entry);
    if (this.db.activityLogs.length > 200) {
      this.db.activityLogs = this.db.activityLogs.slice(0, 200);
    }
    this.save();
  }

  public clearActivityLogs(): void {
    this.db.activityLogs = [];
    this.save();
  }

  private readProfileAvatarDataUrl(profileDir: string): string | undefined {
    const picPath = path.join(profileDir, 'Default', 'Google Profile Picture.png');
    try {
      if (!fs.existsSync(picPath)) return undefined;
      const stat = fs.statSync(picPath);
      if (!stat.isFile() || stat.size === 0 || stat.size > 250 * 1024) return undefined;
      const b64 = fs.readFileSync(picPath).toString('base64');
      return `data:image/png;base64,${b64}`;
    } catch {
      return undefined;
    }
  }

  public getState(): OrbitDatabase {
    this.db.profiles = this.db.profiles.map((p) => {
      const dir = this.getProfileDataDir(p.id);
      return {
        ...p,
        avatarDataUrl: p.avatarDataUrl || this.readProfileAvatarDataUrl(dir),
        diskSizeBytes: getDirectorySize(dir),
      };
    });
    return this.db;
  }

  // Projects
  public getProject(id: string): Project | undefined {
    return this.db.projects.find((p) => p.id === id);
  }

  public createProject(input: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Project {
    const now = new Date().toISOString();
    const project: Project = {
      ...input,
      extensionPaths: input.extensionPaths || [],
      id: 'proj_' + crypto.randomUUID().slice(0, 8),
      createdAt: now,
      updatedAt: now,
    };
    this.db.projects.push(project);
    this.logActivity('project_created', project.name);
    return project;
  }

  public updateProject(id: string, patch: Partial<Project>): Project {
    const idx = this.db.projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Projeto não encontrado.');
    this.db.projects[idx] = {
      ...this.db.projects[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.db.projects[idx];
  }

  public deleteProject(id: string): void {
    this.db.projects = this.db.projects.filter((p) => p.id !== id);
    const removedProfiles = this.db.profiles.filter((pr) => pr.projectId === id);
    for (const pr of removedProfiles) {
      const dir = this.getProfileDataDir(pr.id);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    this.db.profiles = this.db.profiles.filter((pr) => pr.projectId !== id);
    this.save();
  }

  // Profiles
  public getProfile(id: string): BrowserProfile | undefined {
    return this.db.profiles.find((p) => p.id === id);
  }

  public createProfile(input: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>): BrowserProfile {
    const now = new Date().toISOString();
    const profile: BrowserProfile = {
      ...input,
      credentials: input.credentials || [],
      id: 'prof_' + crypto.randomUUID().slice(0, 8),
      createdAt: now,
      updatedAt: now,
      diskSizeBytes: 0,
    };
    fs.mkdirSync(this.getProfileDataDir(profile.id), { recursive: true });
    this.db.profiles.unshift(profile);
    this.logActivity('profile_created', profile.name);
    return profile;
  }

  public updateProfile(id: string, patch: Partial<BrowserProfile>): BrowserProfile {
    const idx = this.db.profiles.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Perfil não encontrado.');
    this.db.profiles[idx] = {
      ...this.db.profiles[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.db.profiles[idx];
  }

  public duplicateProfile(id: string): BrowserProfile {
    const source = this.getProfile(id);
    if (!source) throw new Error('Perfil de origem não encontrado.');
    const now = new Date().toISOString();
    const newId = 'prof_' + crypto.randomUUID().slice(0, 8);
    const cloned: BrowserProfile = {
      ...JSON.parse(JSON.stringify(source)),
      id: newId,
      name: `${source.name} (Cópia)`,
      createdAt: now,
      updatedAt: now,
      lastLaunchedAt: undefined,
      lastBackupAt: undefined,
    };

    const srcDir = this.getProfileDataDir(source.id);
    const dstDir = this.getProfileDataDir(newId);
    fs.mkdirSync(dstDir, { recursive: true });
    if (fs.existsSync(srcDir)) {
      fs.cpSync(srcDir, dstDir, {
        recursive: true,
        filter: (src) => {
          const base = path.basename(src);
          return !['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'Cache', 'Code Cache', 'GPUCache'].includes(base);
        },
      });
    }

    cloned.diskSizeBytes = getDirectorySize(dstDir);
    this.db.profiles.unshift(cloned);
    this.logActivity('profile_created', cloned.name, `Duplicado de ${source.name}`);
    return cloned;
  }

  public deleteProfile(id: string): void {
    this.db.profiles = this.db.profiles.filter((p) => p.id !== id);
    const dir = this.getProfileDataDir(id);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    this.save();
  }

  // Proxies
  public createProxy(input: Omit<SavedProxy, 'id' | 'createdAt'>): SavedProxy {
    const proxy: SavedProxy = {
      ...input,
      id: 'prx_' + crypto.randomUUID().slice(0, 8),
      createdAt: new Date().toISOString(),
    };
    this.db.proxies.unshift(proxy);
    this.save();
    return proxy;
  }

  public updateProxy(id: string, patch: Partial<SavedProxy>): SavedProxy {
    const idx = this.db.proxies.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Proxy não encontrado.');
    this.db.proxies[idx] = { ...this.db.proxies[idx], ...patch, id };
    this.save();
    return this.db.proxies[idx];
  }

  public deleteProxy(id: string): void {
    this.db.proxies = this.db.proxies.filter((p) => p.id !== id);
    this.db.profiles = this.db.profiles.map((pr) =>
      pr.savedProxyId === id
        ? { ...pr, proxyMode: 'none', savedProxyId: undefined }
        : pr
    );
    this.save();
  }

  public getProxyById(id: string): SavedProxy | undefined {
    return this.db.proxies.find((p) => p.id === id);
  }

  // Backups
  public addBackupRecord(record: BackupRecord): BackupRecord {
    this.db.backups.unshift(record);
    this.save();
    return record;
  }

  public updateBackupRecord(id: string, patch: Partial<BackupRecord>): BackupRecord | undefined {
    const idx = this.db.backups.findIndex((b) => b.id === id);
    if (idx === -1) return undefined;
    this.db.backups[idx] = { ...this.db.backups[idx], ...patch, id };
    this.save();
    return this.db.backups[idx];
  }

  public getBackupRecord(id: string): BackupRecord | undefined {
    return this.db.backups.find((b) => b.id === id);
  }

  public deleteBackupRecord(id: string): void {
    const rec = this.getBackupRecord(id);
    if (rec && fs.existsSync(rec.filePath)) {
      try {
        fs.unlinkSync(rec.filePath);
      } catch {
        // ignore
      }
    }
    this.db.backups = this.db.backups.filter((b) => b.id !== id);
    this.save();
  }

  // App Lock Security
  public setAppLock(enabled: boolean, pin?: string): { ok: boolean } {
    this.db.settings.appLockEnabled = enabled;
    if (enabled && pin && pin.trim().length >= 4) {
      this.db.settings.appLockPinHash = hashPin(pin.trim());
    } else if (!enabled) {
      this.db.settings.appLockPinHash = '';
    }
    this.save();
    return { ok: true };
  }

  public verifyAppLock(pin: string): { ok: boolean } {
    if (!this.db.settings.appLockEnabled || !this.db.settings.appLockPinHash) {
      return { ok: true };
    }
    return { ok: hashPin(pin.trim()) === this.db.settings.appLockPinHash };
  }

  // Settings
  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.db.settings = {
      ...this.db.settings,
      ...patch,
      cloudSync: patch.cloudSync
        ? { ...this.db.settings.cloudSync, ...patch.cloudSync }
        : this.db.settings.cloudSync,
      supabase: patch.supabase
        ? { ...(this.db.settings.supabase || { url: '', anonKey: '', autoSyncOnLaunch: true }), ...patch.supabase }
        : this.db.settings.supabase,
    };
    this.save();
    return this.db.settings;
  }

  public upsertProjectFromCloud(project: Project): void {
    const idx = this.db.projects.findIndex((p) => p.id === project.id);
    if (idx === -1) {
      this.db.projects.push(project);
    } else if (project.updatedAt >= this.db.projects[idx].updatedAt) {
      this.db.projects[idx] = { ...this.db.projects[idx], ...project };
    }
    this.save();
  }

  public upsertProfileFromCloud(profile: BrowserProfile): void {
    const idx = this.db.profiles.findIndex((p) => p.id === profile.id);
    fs.mkdirSync(this.getProfileDataDir(profile.id), { recursive: true });
    if (idx === -1) {
      this.db.profiles.unshift(profile);
    } else {
      const local = this.db.profiles[idx];
      // Always update live lock & cloud backup pointers, and merge metadata if remote is newer
      if (profile.updatedAt >= local.updatedAt) {
        this.db.profiles[idx] = { ...local, ...profile };
      } else {
        this.db.profiles[idx] = {
          ...local,
          activeLockEmail: profile.activeLockEmail,
          activeLockMachine: profile.activeLockMachine,
          activeLockAt: profile.activeLockAt,
          latestCloudBackupPath: profile.latestCloudBackupPath,
        };
      }
    }
    this.save();
  }

  public upsertProxyFromCloud(proxy: SavedProxy): void {
    const idx = this.db.proxies.findIndex((p) => p.id === proxy.id);
    if (idx === -1) {
      this.db.proxies.unshift(proxy);
    } else {
      this.db.proxies[idx] = { ...this.db.proxies[idx], ...proxy };
    }
    this.save();
  }
}
