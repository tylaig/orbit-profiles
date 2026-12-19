import { contextBridge, ipcRenderer } from 'electron';
import {
  AppSettings,
  BrowserProfile,
  CloudSyncConfig,
  OrbitAPI,
  Project,
  ProxyConfig,
  RunningProfileInfo,
  RpaStep,
  SavedProxy,
} from '../src/types/orbit';

const api: OrbitAPI = {
  getState: () => ipcRenderer.invoke('orbit:get-state'),

  // Projects
  createProject: (input: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) =>
    ipcRenderer.invoke('orbit:create-project', input),
  updateProject: (id: string, patch: Partial<Project>) =>
    ipcRenderer.invoke('orbit:update-project', id, patch),
  deleteProject: (id: string) => ipcRenderer.invoke('orbit:delete-project', id),
  pickExtensionFolder: () => ipcRenderer.invoke('orbit:pick-extension-folder'),

  // Profiles
  createProfile: (input: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>) =>
    ipcRenderer.invoke('orbit:create-profile', input),
  updateProfile: (id: string, patch: Partial<BrowserProfile>) =>
    ipcRenderer.invoke('orbit:update-profile', id, patch),
  duplicateProfile: (id: string) => ipcRenderer.invoke('orbit:duplicate-profile', id),
  deleteProfile: (id: string) => ipcRenderer.invoke('orbit:delete-profile', id),
  openProfileFolder: (id: string) => ipcRenderer.invoke('orbit:open-profile-folder', id),
  clearProfileCache: (id: string) => ipcRenderer.invoke('orbit:clear-profile-cache', id),

  // Browser runtime
  launchProfile: (id: string, extraUrls?: string[], opts?: { remoteDebugging?: boolean }) =>
    ipcRenderer.invoke('orbit:launch-profile', id, extraUrls, opts),
  stopProfile: (id: string) => ipcRenderer.invoke('orbit:stop-profile', id),
  runCookieRobot: (profileId: string, urls: string[], staySecondsPerSite: number) =>
    ipcRenderer.invoke('orbit:run-cookie-robot', profileId, urls, staySecondsPerSite),
  startWindowSync: (masterProfileId: string, followerProfileIds: string[]) =>
    ipcRenderer.invoke('orbit:start-window-sync', masterProfileId, followerProfileIds),
  stopWindowSync: () => ipcRenderer.invoke('orbit:stop-window-sync'),
  broadcastSyncUrl: (url: string) => ipcRenderer.invoke('orbit:broadcast-sync-url', url),
  getWindowSyncStatus: () => ipcRenderer.invoke('orbit:window-sync-status'),
  runRpaFlow: (profileIds: string[], steps: RpaStep[]) =>
    ipcRenderer.invoke('orbit:run-rpa-flow', profileIds, steps),
  getLocalApiStatus: () => ipcRenderer.invoke('orbit:local-api-status'),
  restartLocalApi: (enabled: boolean, port: number) =>
    ipcRenderer.invoke('orbit:local-api-restart', enabled, port),
  onRunningChanged: (callback: (running: RunningProfileInfo[]) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: RunningProfileInfo[]) => {
      callback(data);
    };
    ipcRenderer.on('orbit:running-changed', listener);
    return () => {
      ipcRenderer.removeListener('orbit:running-changed', listener);
    };
  },

  // Proxies
  createProxy: (input: Omit<SavedProxy, 'id' | 'createdAt'>) =>
    ipcRenderer.invoke('orbit:create-proxy', input),
  updateProxy: (id: string, patch: Partial<SavedProxy>) =>
    ipcRenderer.invoke('orbit:update-proxy', id, patch),
  deleteProxy: (id: string) => ipcRenderer.invoke('orbit:delete-proxy', id),
  testProxy: (proxy: ProxyConfig) => ipcRenderer.invoke('orbit:test-proxy', proxy),
  rotateProxyIp: (proxyId: string) => ipcRenderer.invoke('orbit:rotate-proxy-ip', proxyId),

  // Backups & Cloud Sync
  backupProfile: (id: string, saveAs?: boolean) =>
    ipcRenderer.invoke('orbit:backup-profile', id, saveAs),
  backupProject: (projectId: string) => ipcRenderer.invoke('orbit:backup-project', projectId),
  importProfileBackup: (targetProjectId: string) =>
    ipcRenderer.invoke('orbit:import-profile-backup', targetProjectId),
  restoreBackupRecord: (backupId: string, targetProjectId?: string) =>
    ipcRenderer.invoke('orbit:restore-backup-record', backupId, targetProjectId),
  deleteBackupRecord: (backupId: string) =>
    ipcRenderer.invoke('orbit:delete-backup-record', backupId),
  revealBackupFile: (backupId: string) =>
    ipcRenderer.invoke('orbit:reveal-backup-file', backupId),
  testCloudConnection: (config: CloudSyncConfig) =>
    ipcRenderer.invoke('orbit:test-cloud-connection', config),
  uploadBackupToCloud: (backupId: string) =>
    ipcRenderer.invoke('orbit:upload-backup-to-cloud', backupId),
  listCloudBackups: () => ipcRenderer.invoke('orbit:list-cloud-backups'),
  downloadCloudBackup: (cloudKey: string, targetProjectId: string) =>
    ipcRenderer.invoke('orbit:download-cloud-backup', cloudKey, targetProjectId),

  // Security & Activity Logs
  setAppLock: (enabled: boolean, pin?: string) =>
    ipcRenderer.invoke('orbit:set-app-lock', enabled, pin),
  verifyAppLock: (pin: string) => ipcRenderer.invoke('orbit:verify-app-lock', pin),
  clearActivityLogs: () => ipcRenderer.invoke('orbit:clear-activity-logs'),

  // Supabase Cloud & Auth
  configureSupabase: (url: string, anonKey: string, autoSyncOnLaunch?: boolean) =>
    ipcRenderer.invoke('orbit:supabase-configure', url, anonKey, autoSyncOnLaunch),
  supabaseSignIn: (email: string, password: string) =>
    ipcRenderer.invoke('orbit:supabase-sign-in', email, password),
  supabaseSignUp: (email: string, password: string, fullName: string) =>
    ipcRenderer.invoke('orbit:supabase-sign-up', email, password, fullName),
  supabaseSignOut: () => ipcRenderer.invoke('orbit:supabase-sign-out'),
  supabaseSyncNow: () => ipcRenderer.invoke('orbit:supabase-sync-now'),
  supabaseUploadBackup: (backupId: string) =>
    ipcRenderer.invoke('orbit:supabase-upload-backup', backupId),
  supabasePullProfileSession: (profileId: string) =>
    ipcRenderer.invoke('orbit:supabase-pull-profile-session', profileId),
  onCloudUpdated: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('orbit:cloud-updated', listener);
    return () => {
      ipcRenderer.removeListener('orbit:cloud-updated', listener);
    };
  },

  // Team & RBAC
  listTeamMembers: () => ipcRenderer.invoke('orbit:team-list'),
  inviteTeamMember: (email: string, role: 'admin' | 'member' | 'starter', allowedProjectIds: string[] | null) =>
    ipcRenderer.invoke('orbit:team-invite', email, role, allowedProjectIds),
  removeTeamMember: (memberId: string) => ipcRenderer.invoke('orbit:team-remove', memberId),
  revokeTeamInvite: (inviteId: string) => ipcRenderer.invoke('orbit:team-revoke-invite', inviteId),

  // Chrome Profile Importer
  scanChromeProfiles: () => ipcRenderer.invoke('orbit:scan-chrome-profiles'),
  importChromeProfiles: (sources, targetProjectId: string, options) =>
    ipcRenderer.invoke('orbit:import-chrome-profiles', sources, targetProjectId, options),

  // Cookies & Updates
  exportProfileCookies: (profileId: string) =>
    ipcRenderer.invoke('orbit:export-profile-cookies', profileId),
  importProfileCookies: (profileId: string) =>
    ipcRenderer.invoke('orbit:import-profile-cookies', profileId),
  checkForUpdates: () => ipcRenderer.invoke('orbit:check-for-updates'),
  getChromeVersionInfo: () => ipcRenderer.invoke('orbit:get-chrome-version-info'),

  // Multi-Browser & Embedded Engine
  rescanBrowsers: () => ipcRenderer.invoke('orbit:rescan-browsers'),
  listAvailableChromeVersions: () => ipcRenderer.invoke('orbit:list-chrome-versions'),
  downloadEmbeddedBrowser: (version?: string, downloadUrl?: string) =>
    ipcRenderer.invoke('orbit:download-embedded-browser', version, downloadUrl),
  removeEmbeddedBrowser: () => ipcRenderer.invoke('orbit:remove-embedded-browser'),
  onBrowserDownloadProgress: (callback) => {
    const listener = (_e: Electron.IpcRendererEvent, progress: Parameters<typeof callback>[0]) =>
      callback(progress);
    ipcRenderer.on('orbit:browser-download-progress', listener);
    return () => {
      ipcRenderer.removeListener('orbit:browser-download-progress', listener);
    };
  },

  // Settings
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('orbit:update-settings', patch),
  pickChromeExecutable: () => ipcRenderer.invoke('orbit:pick-chrome-executable'),
};

contextBridge.exposeInMainWorld('orbitAPI', api);
