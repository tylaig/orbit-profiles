import {
  AppSettings,
  BackupRecord,
  BrowserProfile,
  CloudSyncConfig,
  OrbitAPI,
  OrbitDatabase,
  Project,
  ProxyConfig,
  RunningProfileInfo,
  SavedProxy,
} from '../types/orbit';

const STORAGE_KEY = 'orbit_profiles_web_preview_db_v2';

function createInitialPreviewDb(): OrbitDatabase {
  const now = new Date().toISOString();
  return {
    projects: [
      {
        id: 'proj_demo1',
        name: 'Marketing & Google Ads',
        description: 'Contas de mídia paga, Google Analytics, Search Console e Workspace.',
        color: '#1A73E8',
        icon: 'megaphone',
        extensionPaths: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'proj_demo2',
        name: 'Operações & Clientes',
        description: 'Ambientes isolados por cliente para suporte, CRM e contas Google dedicadas.',
        color: '#1E8E3E',
        icon: 'briefcase',
        extensionPaths: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    profiles: [
      {
        id: 'prof_demo1',
        projectId: 'proj_demo1',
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
        diskSizeBytes: 42_800_000,
      },
      {
        id: 'prof_demo2',
        projectId: 'proj_demo1',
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
        diskSizeBytes: 28_400_000,
      },
      {
        id: 'prof_demo3',
        projectId: 'proj_demo2',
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
        diskSizeBytes: 19_200_000,
      },
    ],
    proxies: [],
    backups: [],
    activityLogs: [],
    settings: {
      chromeExecutablePath: '/usr/bin/google-chrome-stable',
      detectedBrowsers: [{ name: 'Google Chrome', path: '/usr/bin/google-chrome-stable' }],
      dataDirectory: '~/.config/orbit-profiles/orbit-data',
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
    },
  };
}

function createWebFallbackAPI(): OrbitAPI {
  let db: OrbitDatabase = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as OrbitDatabase;
    } catch {
      // ignore
    }
    return createInitialPreviewDb();
  })();

  let running: RunningProfileInfo[] = [];
  const listeners = new Set<(r: RunningProfileInfo[]) => void>();

  const persist = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore
    }
  };

  const notifyRunning = () => listeners.forEach((cb) => cb([...running]));

  return {
    getState: async () => ({ db: JSON.parse(JSON.stringify(db)), running: [...running], isElectron: false }),

    createProject: async (input) => {
      const now = new Date().toISOString();
      const proj: Project = { ...input, id: 'proj_' + Math.random().toString(36).slice(2, 9), createdAt: now, updatedAt: now };
      db.projects.push(proj);
      persist();
      return proj;
    },
    updateProject: async (id, patch) => {
      const idx = db.projects.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Projeto não encontrado');
      db.projects[idx] = { ...db.projects[idx], ...patch, id, updatedAt: new Date().toISOString() };
      persist();
      return db.projects[idx];
    },
    deleteProject: async (id) => {
      db.projects = db.projects.filter((p) => p.id !== id);
      db.profiles = db.profiles.filter((pr) => pr.projectId !== id);
      persist();
      return { ok: true };
    },
    pickExtensionFolder: async () => null,

    createProfile: async (input) => {
      const now = new Date().toISOString();
      const prof: BrowserProfile = {
        ...input,
        id: 'prof_' + Math.random().toString(36).slice(2, 9),
        createdAt: now,
        updatedAt: now,
        diskSizeBytes: 0,
      };
      db.profiles.unshift(prof);
      persist();
      return prof;
    },
    updateProfile: async (id, patch) => {
      const idx = db.profiles.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Perfil não encontrado');
      db.profiles[idx] = { ...db.profiles[idx], ...patch, id, updatedAt: new Date().toISOString() };
      persist();
      return db.profiles[idx];
    },
    duplicateProfile: async (id) => {
      const src = db.profiles.find((p) => p.id === id);
      if (!src) throw new Error('Perfil não encontrado');
      const now = new Date().toISOString();
      const clone: BrowserProfile = {
        ...JSON.parse(JSON.stringify(src)),
        id: 'prof_' + Math.random().toString(36).slice(2, 9),
        name: `${src.name} (Cópia)`,
        createdAt: now,
        updatedAt: now,
      };
      db.profiles.unshift(clone);
      persist();
      return clone;
    },
    deleteProfile: async (id) => {
      db.profiles = db.profiles.filter((p) => p.id !== id);
      running = running.filter((r) => r.profileId !== id);
      persist();
      notifyRunning();
      return { ok: true };
    },
    openProfileFolder: async () => ({ ok: true }),
    clearProfileCache: async () => ({ ok: true, freedBytes: 12_400_000 }),

    launchProfile: async (id) => {
      if (!running.some((r) => r.profileId === id)) {
        const now = new Date().toISOString();
        running.push({ profileId: id, pid: Math.floor(10000 + Math.random() * 50000), startedAt: now });
        const idx = db.profiles.findIndex((p) => p.id === id);
        if (idx !== -1) db.profiles[idx].lastLaunchedAt = now;
        persist();
        notifyRunning();
      }
      return { ok: true, pid: running.find((r) => r.profileId === id)?.pid };
    },
    stopProfile: async (id) => {
      running = running.filter((r) => r.profileId !== id);
      notifyRunning();
      return { ok: true };
    },
    runCookieRobot: async (_profileId, urls) => ({
      ok: true,
      visitedCount: urls.length,
      message: 'Modo preview: Cookie Robot disponível apenas no aplicativo desktop.',
    }),
    startWindowSync: async () => ({
      ok: false,
      message: 'Sincronizador de janelas disponível apenas no aplicativo desktop.',
    }),
    stopWindowSync: async () => ({ ok: true }),
    broadcastSyncUrl: async () => ({ ok: false, count: 0 }),
    getWindowSyncStatus: async () => ({ active: false, followerProfileIds: [] }),
    runRpaFlow: async () => ({
      ok: false,
      completedProfiles: 0,
      message: 'RPA Visual disponível apenas no aplicativo desktop.',
    }),
    getLocalApiStatus: async () => ({
      running: false,
      port: 30325,
      url: 'http://127.0.0.1:30325',
      token: 'orb_demo_token',
    }),
    restartLocalApi: async (_enabled, port) => ({
      ok: true,
      running: false,
      port,
      url: `http://127.0.0.1:${port}`,
    }),
    onRunningChanged: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    createProxy: async (input) => {
      const p: SavedProxy = { ...input, id: 'prx_' + Math.random().toString(36).slice(2, 9), createdAt: new Date().toISOString() };
      db.proxies.unshift(p);
      persist();
      return p;
    },
    updateProxy: async (id, patch) => {
      const idx = db.proxies.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Proxy não encontrado');
      db.proxies[idx] = { ...db.proxies[idx], ...patch, id };
      persist();
      return db.proxies[idx];
    },
    deleteProxy: async (id) => {
      db.proxies = db.proxies.filter((p) => p.id !== id);
      persist();
      return { ok: true };
    },
    testProxy: async (proxy: ProxyConfig) => {
      if (!proxy.host || !proxy.port) return { ok: false, error: 'Informe host e porta.' };
      return { ok: true, latencyMs: 42, ip: '187.45.12.90', country: 'Brazil', countryCode: 'BR', city: 'São Paulo', timezone: 'America/Sao_Paulo' };
    },
    rotateProxyIp: async () => ({
      ok: true,
      ip: '187.45.12.99',
      message: 'Modo preview: IP rotacionado simulado.',
    }),

    backupProfile: async (id) => {
      const prof = db.profiles.find((p) => p.id === id);
      if (!prof) return { ok: false, error: 'Perfil não encontrado' };
      const proj = db.projects.find((p) => p.id === prof.projectId);
      const now = new Date().toISOString();
      const rec: BackupRecord = {
        id: 'bkp_' + Math.random().toString(36).slice(2, 9),
        kind: 'profile',
        targetId: prof.id,
        targetName: prof.name,
        projectName: proj?.name,
        filePath: `/backups/${prof.id}.orbit.zip`,
        fileName: `${prof.name.toLowerCase().replace(/\s+/g, '-')}.orbit.zip`,
        sizeBytes: prof.diskSizeBytes || 8_500_000,
        encrypted: Boolean(db.settings.cloudSync.encryptionPassword),
        createdAt: now,
        cloudStatus: db.settings.cloudSync.enabled ? 'pending' : 'local',
      };
      db.backups.unshift(rec);
      prof.lastBackupAt = now;
      persist();
      return { ok: true, backup: rec };
    },
    backupProject: async (projectId) => {
      const proj = db.projects.find((p) => p.id === projectId);
      if (!proj) return { ok: false, error: 'Projeto não encontrado' };
      const rec: BackupRecord = {
        id: 'bkp_' + Math.random().toString(36).slice(2, 9),
        kind: 'project',
        targetId: proj.id,
        targetName: proj.name,
        projectName: proj.name,
        filePath: `/backups/projeto-${proj.id}.orbit.zip`,
        fileName: `projeto-${proj.name.toLowerCase().replace(/\s+/g, '-')}.orbit.zip`,
        sizeBytes: 54_200_000,
        encrypted: Boolean(db.settings.cloudSync.encryptionPassword),
        createdAt: new Date().toISOString(),
        cloudStatus: db.settings.cloudSync.enabled ? 'pending' : 'local',
      };
      db.backups.unshift(rec);
      persist();
      return { ok: true, backup: rec };
    },
    importProfileBackup: async (targetProjectId) => {
      const now = new Date().toISOString();
      const restored: BrowserProfile = {
        id: 'prof_' + Math.random().toString(36).slice(2, 9),
        projectId: targetProjectId,
        name: 'Perfil Importado (Preview)',
        accountEmail: 'importado@empresa.com',
        color: '#9334E6',
        tags: ['Importado'],
        notes: 'Restaurado via modo preview.',
        startupUrls: ['https://www.google.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: 'pt-BR',
        timezone: 'America/Sao_Paulo',
        windowSize: '1440,900',
        credentials: [],
        createdAt: now,
        updatedAt: now,
      };
      db.profiles.unshift(restored);
      persist();
      return { ok: true, profile: restored };
    },
    restoreBackupRecord: async (backupId, targetProjectId) => {
      const rec = db.backups.find((b) => b.id === backupId);
      if (!rec) return { ok: false, error: 'Backup não encontrado' };
      const pid = targetProjectId || db.projects[0]?.id || 'proj_demo1';
      const now = new Date().toISOString();
      const restored: BrowserProfile = {
        id: 'prof_' + Math.random().toString(36).slice(2, 9),
        projectId: pid,
        name: `${rec.targetName} (Restaurado)`,
        accountEmail: '',
        color: '#1A73E8',
        tags: ['Restaurado'],
        notes: `Restaurado de ${rec.fileName}`,
        startupUrls: ['https://www.google.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: 'pt-BR',
        timezone: 'America/Sao_Paulo',
        windowSize: '1440,900',
        credentials: [],
        createdAt: now,
        updatedAt: now,
      };
      db.profiles.unshift(restored);
      persist();
      return { ok: true, profile: restored };
    },
    deleteBackupRecord: async (backupId) => {
      db.backups = db.backups.filter((b) => b.id !== backupId);
      persist();
      return { ok: true };
    },
    revealBackupFile: async () => ({ ok: true }),
    testCloudConnection: async (config: CloudSyncConfig) => {
      if (!config.endpoint && !config.bucket) return { ok: false, message: 'Informe endpoint ou bucket.' };
      return { ok: true, message: 'Configuração validada (modo preview).' };
    },
    uploadBackupToCloud: async (backupId) => {
      const rec = db.backups.find((b) => b.id === backupId);
      if (rec) rec.cloudStatus = 'synced';
      persist();
      return { ok: true, message: 'Enviado para a nuvem (preview).' };
    },
    listCloudBackups: async () => ({ ok: true, items: [] }),
    downloadCloudBackup: async () => ({ ok: false, error: 'Disponível no app Desktop.' }),

    setAppLock: async (enabled, pin) => {
      db.settings.appLockEnabled = enabled;
      db.settings.appLockPinHash = enabled && pin ? pin : '';
      persist();
      return { ok: true };
    },
    verifyAppLock: async (pin) => ({
      ok: !db.settings.appLockEnabled || pin === db.settings.appLockPinHash,
    }),
    clearActivityLogs: async () => {
      db.activityLogs = [];
      persist();
      return { ok: true };
    },

    configureSupabase: async (url, anonKey, autoSyncOnLaunch = true) => {
      db.settings.supabase = { ...db.settings.supabase, url, anonKey, autoSyncOnLaunch };
      persist();
      return { ok: true, message: 'Configurado (preview).' };
    },
    supabaseSignIn: async (email) => ({ ok: true, email, workspaceName: 'Demo Workspace' }),
    supabaseSignUp: async () => ({ ok: true, message: 'Conta criada (preview).' }),
    supabaseSignOut: async () => ({ ok: true }),
    supabaseSyncNow: async () => ({ ok: true, message: 'Sincronizado (preview).' }),
    supabaseUploadBackup: async () => ({ ok: true, message: 'Enviado (preview).' }),
    supabasePullProfileSession: async () => ({ ok: true, message: 'Baixado (preview).' }),
    onCloudUpdated: () => () => {},

    listTeamMembers: async () => ({ ok: true, members: [], invites: [] }),
    inviteTeamMember: async (email) => ({ ok: true, message: `Convite enviado para ${email} (preview).` }),
    removeTeamMember: async () => ({ ok: true }),
    revokeTeamInvite: async () => ({ ok: true }),

    scanChromeProfiles: async () => [],
    importChromeProfiles: async () => ({ ok: true, importedCount: 0 }),

    exportProfileCookies: async () => ({ ok: true, message: 'Exportado (preview).' }),
    importProfileCookies: async () => ({ ok: true, message: 'Importado (preview).' }),
    checkForUpdates: async () => ({
      ok: true,
      currentVersion: '4.2.0',
      latestVersion: '4.2.0',
      hasUpdate: false,
      message: 'Você está na última versão (v4.2.0).',
    }),
    getChromeVersionInfo: async () => ({
      ok: true,
      installedVersion: '151.0.7922.75',
      latestVersion: '159.0.8154.107',
      hasUpdate: true,
      executablePath: '/usr/bin/google-chrome-stable',
      platform: 'linux',
      updateHint: 'sudo dnf upgrade google-chrome-stable',
      downloadUrl: 'https://www.google.com/chrome/',
    }),
    rescanBrowsers: async () => db.settings.detectedBrowsers,
    listAvailableChromeVersions: async () => [],
    downloadEmbeddedBrowser: async () => ({ ok: false, error: 'Disponível no app Desktop.' }),
    removeEmbeddedBrowser: async () => ({ ok: true }),
    onBrowserDownloadProgress: () => () => {},

    updateSettings: async (patch: Partial<AppSettings>) => {
      db.settings = {
        ...db.settings,
        ...patch,
        cloudSync: patch.cloudSync ? { ...db.settings.cloudSync, ...patch.cloudSync } : db.settings.cloudSync,
      };
      persist();
      return db.settings;
    },
    pickChromeExecutable: async () => '/usr/bin/google-chrome-stable',
  };
}

let cachedFallback: OrbitAPI | null = null;

export function getOrbitAPI(): OrbitAPI {
  if (typeof window !== 'undefined' && window.orbitAPI) {
    return window.orbitAPI;
  }
  if (!cachedFallback) {
    cachedFallback = createWebFallbackAPI();
  }
  return cachedFallback;
}
