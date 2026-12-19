import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import path from 'path';
import fs from 'fs';
import { DatabaseService } from './services/database';
import { BrowserManager } from './services/browserManager';
import { BackupManager } from './services/backupManager';
import { SupabaseService } from './services/supabaseService';
import { ChromeImporter } from './services/chromeImporter';
import { LocalApiServer } from './services/localApiServer';
import { RpaSyncService } from './services/rpaSyncService';
import {
  AppSettings,
  BrowserProfile,
  ChromeImportOptions,
  CloudSyncConfig,
  DetectedChromeProfile,
  Project,
  ProxyConfig,
  RunningProfileInfo,
  RpaStep,
  SavedProxy,
} from '../src/types/orbit';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let dbService: DatabaseService;
let browserManager: BrowserManager;
let backupManager: BackupManager;
let supabaseService: SupabaseService;
let chromeImporter: ChromeImporter;
let localApiServer: LocalApiServer;
let rpaSyncService: RpaSyncService;
let scheduledBackupTimer: NodeJS.Timeout | null = null;
let idleCloseTimer: NodeJS.Timeout | null = null;

function startIdleAutoCloseLoop(): void {
  if (idleCloseTimer) clearInterval(idleCloseTimer);
  idleCloseTimer = setInterval(() => {
    try {
      const mins = Number(dbService.getState().settings.autoCloseIdleMinutes || 0);
      if (mins <= 0) return;
      const limitMs = mins * 60 * 1000;
      const now = Date.now();
      for (const r of browserManager.getRunningList()) {
        const started = new Date(r.startedAt).getTime();
        if (started > 0 && now - started >= limitMs) {
          browserManager.stopProfile(r.profileId);
          if (supabaseService.isAuthenticated()) {
            supabaseService.releaseProfileLock(r.profileId).catch(() => {});
          }
        }
      }
    } catch {
      // keep loop resilient
    }
  }, 60 * 1000);
}

function startScheduledBackupLoop(): void {
  if (scheduledBackupTimer) clearInterval(scheduledBackupTimer);
  scheduledBackupTimer = setInterval(async () => {
    try {
      const state = dbService.getState();
      const hours = Number(state.settings.scheduledBackupHours || 0);
      if (hours <= 0) return;
      const last = state.settings.lastScheduledBackupAt
        ? new Date(state.settings.lastScheduledBackupAt).getTime()
        : 0;
      if (Date.now() - last < hours * 3600 * 1000) return;

      for (const prof of state.profiles) {
        if (browserManager.isRunning(prof.id)) continue;
        const res = backupManager.backupProfile(prof.id, undefined, true);
        if (res.ok && res.backup) {
          if (supabaseService.isAuthenticated()) {
            await supabaseService.uploadBackupToSupabase(res.backup.id).catch(() => {});
          }
          // Retention policy: keep only the 7 most recent backups per profile
          const profBackups = dbService
            .getState()
            .backups.filter((b) => b.kind === 'profile' && b.targetId === prof.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          for (const stale of profBackups.slice(7)) {
            dbService.deleteBackupRecord(stale.id);
          }
        }
      }
      dbService.updateSettings({ lastScheduledBackupAt: new Date().toISOString() });
    } catch {
      // keep loop resilient
    }
  }, 5 * 60 * 1000);
}

function getIconPath(): string {
  return path.join(__dirname, '..', '..', 'build', 'icon.png');
}

function updateTrayMenu(runningCount = 0): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: `Orbit Profiles (${runningCount} ativo${runningCount === 1 ? '' : 's'})`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Abrir Painel',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        } else {
          createWindow();
        }
      },
    },
    {
      label: 'Encerrar Todos os Navegadores',
      enabled: runningCount > 0,
      click: () => browserManager.stopAll(),
    },
    { type: 'separator' },
    {
      label: 'Sair do Orbit Profiles',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  try {
    const iconPath = getIconPath();
    if (!fs.existsSync(iconPath)) return;
    const img = nativeImage.createFromPath(iconPath).resize({ width: 22, height: 22 });
    tray = new Tray(img);
    tray.setToolTip('Orbit Profiles — Navegadores Multiperfis');
    tray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.focus();
        } else {
          mainWindow.show();
        }
      }
    });
    updateTrayMenu(0);
  } catch {
    // Tray optional on minimal desktop environments
  }
}

function createWindow(): void {
  const iconPath = getIconPath();
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1020,
    minHeight: 680,
    title: 'Orbit Profiles — Navegadores Multiperfis & Projetos',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#F8FAFD',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.setMenuBarVisibility(false);

  const isDev = !app.isPackaged && process.env.ORBIT_PROD !== '1';
  const distIndex = path.join(__dirname, '..', '..', 'dist', 'index.html');

  if (isDev && !fs.existsSync(distIndex)) {
    mainWindow.loadURL('http://localhost:5173');
  } else if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting && tray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('orbit:get-state', () => {
    return {
      db: dbService.getState(),
      running: browserManager.getRunningList(),
      isElectron: true,
    };
  });

  // Projects
  ipcMain.handle('orbit:create-project', (_e, input: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) =>
    dbService.createProject(input)
  );
  ipcMain.handle('orbit:update-project', (_e, id: string, patch: Partial<Project>) =>
    dbService.updateProject(id, patch)
  );
  ipcMain.handle('orbit:delete-project', async (_e, id: string) => {
    const profiles = dbService.getState().profiles.filter((p) => p.projectId === id);
    for (const p of profiles) {
      browserManager.stopProfile(p.id);
    }
    dbService.deleteProject(id);
    if (supabaseService.isAuthenticated()) {
      await supabaseService.deleteProjectFromCloud(id).catch(() => {});
    }
    return { ok: true };
  });
  ipcMain.handle('orbit:pick-extension-folder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar Pasta de Extensão Chrome (descompactada com manifest.json)',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  // Profiles
  ipcMain.handle('orbit:create-profile', (_e, input: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>) =>
    dbService.createProfile(input)
  );
  ipcMain.handle('orbit:update-profile', (_e, id: string, patch: Partial<BrowserProfile>) =>
    dbService.updateProfile(id, patch)
  );
  ipcMain.handle('orbit:duplicate-profile', (_e, id: string) =>
    dbService.duplicateProfile(id)
  );
  ipcMain.handle('orbit:delete-profile', async (_e, id: string) => {
    browserManager.stopProfile(id);
    dbService.deleteProfile(id);
    if (supabaseService.isAuthenticated()) {
      await supabaseService.deleteProfileFromCloud(id).catch(() => {});
    }
    return { ok: true };
  });
  ipcMain.handle('orbit:open-profile-folder', async (_e, id: string) => {
    const dir = dbService.getProfileDataDir(id);
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return { ok: true };
  });
  ipcMain.handle('orbit:clear-profile-cache', (_e, id: string) =>
    browserManager.clearProfileCache(id)
  );

  // Browser runtime
  ipcMain.handle(
    'orbit:launch-profile',
    async (_e, id: string, extraUrls?: string[], opts?: { remoteDebugging?: boolean }) => {
      if (supabaseService.isAuthenticated()) {
        const lock = await supabaseService.acquireProfileLock(id);
        if (!lock.ok && lock.warning) {
          return { ok: false, error: lock.warning };
        }
        // Auto-pull latest cloud session if local dir is empty and cloud backup exists
        const state = dbService.getState();
        const prof = dbService.getProfile(id);
        if (state.settings.supabase?.autoSyncOnLaunch && prof?.latestCloudBackupPath) {
          const localDir = dbService.getProfileDataDir(id);
          const hasLocalDefault = fs.existsSync(path.join(localDir, 'Default'));
          if (!hasLocalDefault) {
            await supabaseService.pullProfileSessionFromSupabase(id, true).catch(() => {});
          }
        }
      }
      return browserManager.launchProfile(id, extraUrls, opts);
    }
  );
  ipcMain.handle(
    'orbit:run-cookie-robot',
    async (_e, profileId: string, urls: string[], staySecondsPerSite: number) => {
      if (supabaseService.isAuthenticated()) {
        const lock = await supabaseService.acquireProfileLock(profileId);
        if (!lock.ok && lock.warning) {
          return { ok: false, visitedCount: 0, message: lock.warning };
        }
      }
      try {
        return await browserManager.runCookieRobot(profileId, urls, staySecondsPerSite);
      } finally {
        if (supabaseService.isAuthenticated()) {
          supabaseService.releaseProfileLock(profileId).catch(() => {});
        }
      }
    }
  );
  ipcMain.handle(
    'orbit:start-window-sync',
    (_e, masterProfileId: string, followerProfileIds: string[]) =>
      rpaSyncService.startWindowSync(masterProfileId, followerProfileIds)
  );
  ipcMain.handle('orbit:stop-window-sync', () => rpaSyncService.stopWindowSync());
  ipcMain.handle('orbit:broadcast-sync-url', (_e, url: string) =>
    rpaSyncService.broadcastSyncUrl(url)
  );
  ipcMain.handle('orbit:window-sync-status', () => rpaSyncService.getStatus());
  ipcMain.handle('orbit:run-rpa-flow', (_e, profileIds: string[], steps: RpaStep[]) =>
    rpaSyncService.runRpaFlow(profileIds, steps)
  );
  ipcMain.handle('orbit:local-api-status', () => localApiServer.getStatus());
  ipcMain.handle('orbit:local-api-restart', async (_e, enabled: boolean, port: number) => {
    const cleanPort = Math.max(1024, Math.min(65535, Number(port) || 30325));
    dbService.updateSettings({ localApiEnabled: enabled, localApiPort: cleanPort });
    if (!enabled) {
      localApiServer.stop();
      return { ok: true, running: false, port: cleanPort, url: `http://127.0.0.1:${cleanPort}` };
    }
    const res = await localApiServer.start(cleanPort);
    const st = localApiServer.getStatus();
    return { ok: res.ok, running: st.running, port: st.port, url: st.url, error: res.error };
  });
  ipcMain.handle('orbit:stop-profile', async (_e, id: string) => {
    const res = browserManager.stopProfile(id);
    if (supabaseService.isAuthenticated()) {
      supabaseService.releaseProfileLock(id).catch(() => {});
    }
    return res;
  });

  // Proxies
  ipcMain.handle('orbit:create-proxy', (_e, input: Omit<SavedProxy, 'id' | 'createdAt'>) =>
    dbService.createProxy(input)
  );
  ipcMain.handle('orbit:update-proxy', (_e, id: string, patch: Partial<SavedProxy>) =>
    dbService.updateProxy(id, patch)
  );
  ipcMain.handle('orbit:delete-proxy', async (_e, id: string) => {
    dbService.deleteProxy(id);
    if (supabaseService.isAuthenticated()) {
      await supabaseService.deleteProxyFromCloud(id).catch(() => {});
    }
    return { ok: true };
  });
  ipcMain.handle('orbit:test-proxy', (_e, proxy: ProxyConfig) => browserManager.testProxy(proxy));
  ipcMain.handle('orbit:rotate-proxy-ip', (_e, proxyId: string) =>
    browserManager.rotateProxyIp(proxyId)
  );

  // Backups & Cloud Sync
  ipcMain.handle('orbit:backup-profile', async (_e, id: string, saveAs?: boolean) => {
    let customPath: string | undefined;
    if (saveAs && mainWindow) {
      const profile = dbService.getProfile(id);
      const isEnc = Boolean(dbService.getState().settings.cloudSync.encryptionPassword?.trim());
      const ext = isEnc ? 'enc' : 'zip';
      const res = await dialog.showSaveDialog(mainWindow, {
        title: 'Exportar Backup do Perfil',
        defaultPath: `${profile?.name || 'perfil'}.orbit.${ext}`,
        filters: [{ name: `Backup Orbit (.orbit.${ext})`, extensions: [ext] }],
      });
      if (res.canceled || !res.filePath) {
        return { ok: false, error: 'Exportação cancelada.' };
      }
      customPath = res.filePath;
    }
    return backupManager.backupProfile(id, customPath);
  });

  ipcMain.handle('orbit:backup-project', async (_e, projectId: string) => {
    return backupManager.backupProject(projectId);
  });

  ipcMain.handle('orbit:import-profile-backup', async (_e, targetProjectId: string) => {
    if (!mainWindow) return { ok: false, error: 'Janela principal indisponível.' };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar Backup de Perfil (.orbit.zip ou .orbit.enc)',
      properties: ['openFile'],
      filters: [{ name: 'Backup Orbit (.zip, .enc)', extensions: ['zip', 'enc'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, error: 'Importação cancelada.' };
    }
    return backupManager.importProfileFromZip(res.filePaths[0], targetProjectId);
  });

  ipcMain.handle('orbit:restore-backup-record', (_e, backupId: string, targetProjectId?: string) => {
    const rec = dbService.getBackupRecord(backupId);
    if (!rec) return { ok: false, error: 'Registro de backup não encontrado.' };
    const state = dbService.getState();
    const projectId = targetProjectId || state.projects[0]?.id;
    if (!projectId) return { ok: false, error: 'Crie um projeto antes de restaurar um perfil.' };
    return backupManager.importProfileFromZip(rec.filePath, projectId);
  });

  ipcMain.handle('orbit:delete-backup-record', (_e, backupId: string) => {
    dbService.deleteBackupRecord(backupId);
    return { ok: true };
  });

  ipcMain.handle('orbit:reveal-backup-file', (_e, backupId: string) => {
    const rec = dbService.getBackupRecord(backupId);
    if (rec && fs.existsSync(rec.filePath)) {
      shell.showItemInFolder(rec.filePath);
    }
    return { ok: true };
  });

  ipcMain.handle('orbit:test-cloud-connection', (_e, config: CloudSyncConfig) =>
    backupManager.testCloudConnection(config)
  );
  ipcMain.handle('orbit:upload-backup-to-cloud', (_e, backupId: string) =>
    backupManager.uploadBackupToCloud(backupId)
  );
  ipcMain.handle('orbit:list-cloud-backups', () => backupManager.listCloudBackups());
  ipcMain.handle('orbit:download-cloud-backup', (_e, cloudKey: string, targetProjectId: string) =>
    backupManager.downloadCloudBackup(cloudKey, targetProjectId)
  );

  // Security & Activity Logs
  ipcMain.handle('orbit:set-app-lock', (_e, enabled: boolean, pin?: string) =>
    dbService.setAppLock(enabled, pin)
  );
  ipcMain.handle('orbit:verify-app-lock', (_e, pin: string) => dbService.verifyAppLock(pin));
  ipcMain.handle('orbit:clear-activity-logs', () => {
    dbService.clearActivityLogs();
    return { ok: true };
  });

  // Supabase Cloud & Auth
  ipcMain.handle(
    'orbit:supabase-configure',
    (_e, url: string, anonKey: string, autoSyncOnLaunch?: boolean) =>
      supabaseService.configure(url, anonKey, autoSyncOnLaunch)
  );
  ipcMain.handle('orbit:supabase-sign-in', (_e, email: string, password: string) =>
    supabaseService.signIn(email, password)
  );
  ipcMain.handle(
    'orbit:supabase-sign-up',
    (_e, email: string, password: string, fullName: string) =>
      supabaseService.signUp(email, password, fullName)
  );
  ipcMain.handle('orbit:supabase-sign-out', () => supabaseService.signOut());
  ipcMain.handle('orbit:supabase-sync-now', () => supabaseService.syncNow());
  ipcMain.handle('orbit:supabase-upload-backup', (_e, backupId: string) =>
    supabaseService.uploadBackupToSupabase(backupId)
  );
  ipcMain.handle('orbit:supabase-pull-profile-session', (_e, profileId: string) =>
    supabaseService.pullProfileSessionFromSupabase(profileId, true)
  );

  // Team & RBAC
  ipcMain.handle('orbit:team-list', () => supabaseService.listTeamMembers());
  ipcMain.handle(
    'orbit:team-invite',
    (_e, email: string, role: 'admin' | 'member' | 'starter', allowedProjectIds: string[] | null) =>
      supabaseService.inviteTeamMember(email, role, allowedProjectIds)
  );
  ipcMain.handle('orbit:team-remove', (_e, memberId: string) =>
    supabaseService.removeTeamMember(memberId)
  );
  ipcMain.handle('orbit:team-revoke-invite', (_e, inviteId: string) =>
    supabaseService.revokeTeamInvite(inviteId)
  );

  // Chrome Profile Importer
  ipcMain.handle('orbit:scan-chrome-profiles', () => chromeImporter.scanSystemChromeProfiles());
  ipcMain.handle(
    'orbit:import-chrome-profiles',
    async (_e, sources: DetectedChromeProfile[], targetProjectId: string, options?: ChromeImportOptions) => {
      let importedCount = 0;
      for (const src of sources) {
        const res = chromeImporter.importChromeProfile(src, targetProjectId, options);
        if (res.ok) importedCount++;
      }
      if (importedCount > 0 && supabaseService.isAuthenticated()) {
        supabaseService.syncNow().catch(() => {});
      }
      return { ok: importedCount > 0, importedCount };
    }
  );

  // Cookies Export/Import
  ipcMain.handle('orbit:export-profile-cookies', async (_e, profileId: string) => {
    if (!mainWindow) return { ok: false, message: 'Janela indisponível.' };
    const prof = dbService.getProfile(profileId);
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Cookies do Perfil',
      defaultPath: `${prof?.name || 'perfil'}-cookies.json`,
      filters: [{ name: 'Cookies JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, message: 'Exportação cancelada.' };
    return backupManager.exportProfileCookies(profileId, res.filePath);
  });

  ipcMain.handle('orbit:import-profile-cookies', async (_e, profileId: string) => {
    if (!mainWindow) return { ok: false, message: 'Janela indisponível.' };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar Cookies (JSON ou Netscape .txt)',
      properties: ['openFile'],
      filters: [{ name: 'Cookies (.json, .txt)', extensions: ['json', 'txt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { ok: false, message: 'Importação cancelada.' };
    return backupManager.importProfileCookies(profileId, res.filePaths[0]);
  });

  // Auto-Update Checker (GitHub Releases)
  ipcMain.handle('orbit:check-for-updates', async () => {
    const currentVersion = app.getVersion() || '4.0.0';
    try {
      const res = await fetch('https://api.github.com/repos/tylaig/orbit-profiles/releases/latest', {
        headers: { 'User-Agent': 'OrbitProfiles' },
      });
      if (!res.ok) {
        return {
          ok: true,
          currentVersion,
          hasUpdate: false,
          releaseUrl: 'https://github.com/tylaig/orbit-profiles/releases',
          message: `Você está na versão v${currentVersion}.`,
        };
      }
      const data = (await res.json()) as { tag_name?: string; html_url?: string };
      const latest = (data.tag_name || '').replace(/^v/, '');
      const compareSemver = (a: string, b: string): number => {
        const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
        const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          const diff = (pa[i] || 0) - (pb[i] || 0);
          if (diff !== 0) return diff;
        }
        return 0;
      };
      const hasUpdate = Boolean(latest && compareSemver(latest, currentVersion) > 0);
      return {
        ok: true,
        currentVersion,
        latestVersion: latest || currentVersion,
        hasUpdate,
        releaseUrl: data.html_url || 'https://github.com/tylaig/orbit-profiles/releases/latest',
        message: hasUpdate
          ? `Nova versão v${latest} disponível!`
          : `Orbit Profiles v${currentVersion} já está na última versão.`,
      };
    } catch {
      return {
        ok: true,
        currentVersion,
        hasUpdate: false,
        releaseUrl: 'https://github.com/tylaig/orbit-profiles/releases',
        message: `Versão atual: v${currentVersion}.`,
      };
    }
  });

  ipcMain.handle('orbit:get-chrome-version-info', () => browserManager.getChromeVersionInfo());
  ipcMain.handle('orbit:rescan-browsers', () => dbService.rescanBrowsers());
  ipcMain.handle('orbit:list-chrome-versions', () => browserManager.listAvailableChromeVersions());
  ipcMain.handle(
    'orbit:download-embedded-browser',
    (_e, version?: string, downloadUrl?: string) =>
      browserManager.downloadEmbeddedBrowser(
        (progress) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('orbit:browser-download-progress', progress);
          }
        },
        version,
        downloadUrl
      )
  );
  ipcMain.handle('orbit:remove-embedded-browser', () => browserManager.removeEmbeddedBrowser());

  // Settings
  ipcMain.handle('orbit:update-settings', (_e, patch: Partial<AppSettings>) =>
    dbService.updateSettings(patch)
  );

  ipcMain.handle('orbit:pick-chrome-executable', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar Executável do Google Chrome / Chromium',
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });

  app.whenReady().then(() => {
  dbService = new DatabaseService(app.getPath('userData'));
  backupManager = new BackupManager(dbService);
  chromeImporter = new ChromeImporter(dbService);
  supabaseService = new SupabaseService(dbService, backupManager, () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('orbit:cloud-updated');
    }
  });
  browserManager = new BrowserManager(
    dbService,
    (running: RunningProfileInfo[]) => {
      updateTrayMenu(running.length);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('orbit:running-changed', running);
      }
    },
    (closedProfileId: string) => {
      if (supabaseService.isAuthenticated()) {
        supabaseService.releaseProfileLock(closedProfileId).catch(() => {});
      }
      // Auto-backup on browser close if enabled!
      const state = dbService.getState();
      const cloud = state.settings.cloudSync;
      if (cloud.autoBackupOnClose) {
        const res = backupManager.backupProfile(closedProfileId);
        if (res.ok && res.backup) {
          if (supabaseService.isAuthenticated()) {
            supabaseService.uploadBackupToSupabase(res.backup.id).catch(() => {});
          } else if (cloud.enabled) {
            backupManager.uploadBackupToCloud(res.backup.id).catch(() => {});
          }
        }
      }
    }
  );

  const cloudLockHooks = {
    onBeforeStartProfile: async (profileId: string) => {
      if (!supabaseService.isAuthenticated()) return { ok: true };
      const lock = await supabaseService.acquireProfileLock(profileId);
      return lock.ok ? { ok: true } : { ok: false, error: lock.warning };
    },
    onAfterStopProfile: async (profileId: string) => {
      if (supabaseService.isAuthenticated()) {
        await supabaseService.releaseProfileLock(profileId);
      }
    },
  };
  rpaSyncService = new RpaSyncService(browserManager, cloudLockHooks);
  localApiServer = new LocalApiServer(dbService, browserManager, backupManager, cloudLockHooks);
  const initialSettings = dbService.getState().settings;
  if (initialSettings.localApiEnabled !== false) {
    localApiServer.start(initialSettings.localApiPort || 30325).catch(() => {});
  }
  startScheduledBackupLoop();
  startIdleAutoCloseLoop();

  registerIpcHandlers();
  createWindow();
  createTray();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      } else {
        mainWindow?.show();
      }
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (scheduledBackupTimer) clearInterval(scheduledBackupTimer);
  if (idleCloseTimer) clearInterval(idleCloseTimer);
  rpaSyncService?.stopWindowSync();
  localApiServer?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) {
    app.quit();
  }
});
