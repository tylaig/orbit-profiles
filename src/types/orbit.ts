export type ProxyType = 'none' | 'http' | 'https' | 'socks5';

export interface ProxyConfig {
  type: ProxyType;
  host: string;
  port: number | string;
  username?: string;
  password?: string;
}

export interface SavedProxy {
  id: string;
  name: string;
  type: Exclude<ProxyType, 'none'>;
  host: string;
  port: number;
  username?: string;
  password?: string;
  rotationUrl?: string;
  country?: string;
  city?: string;
  publicIp?: string;
  timezone?: string;
  lastTestedAt?: string;
  lastStatus?: 'ok' | 'error' | 'unknown';
  latencyMs?: number;
  createdAt: string;
}

export interface ProfileCredential {
  id: string;
  service: string;
  username: string;
  password: string;
  totpSecret?: string;
  notes?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  extensionPaths?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfileFingerprint {
  enabled: boolean;
  seed: number;
  os: 'Windows' | 'macOS' | 'Linux';
  platform: string;
  hardwareConcurrency: number;
  deviceMemory: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  webglVendor: string;
  webglRenderer: string;
  canvasNoise: 'off' | 'noise';
  audioNoise: 'off' | 'noise';
  doNotTrack: 'unset' | '1' | '0';
}

export type ProfileAccountStatus =
  | 'active'
  | 'warming'
  | 'verification'
  | 'pending_payment'
  | 'banned';

export interface BrowserProfile {
  id: string;
  projectId: string;
  name: string;
  accountEmail?: string;
  avatarDataUrl?: string;
  color: string;
  tags: string[];
  accountStatus?: ProfileAccountStatus;
  pinned?: boolean;
  autoGeoFromProxy?: boolean;
  notes: string;
  startupUrls: string[];
  proxyMode: 'none' | 'saved' | 'custom';
  savedProxyId?: string;
  proxy: ProxyConfig;
  userAgent: string;
  language: string;
  timezone: string;
  windowSize: string;
  browserExecutablePath?: string;
  fingerprint?: ProfileFingerprint;
  webrtcProtection?: boolean;
  credentials?: ProfileCredential[];
  activeLockEmail?: string | null;
  activeLockMachine?: string | null;
  activeLockAt?: string | null;
  latestCloudBackupPath?: string | null;
  createdAt: string;
  updatedAt: string;
  lastLaunchedAt?: string;
  lastBackupAt?: string;
  diskSizeBytes?: number;
}

export interface BackupRecord {
  id: string;
  kind: 'profile' | 'project';
  targetId: string;
  targetName: string;
  projectName?: string;
  filePath: string;
  fileName: string;
  sizeBytes: number;
  encrypted?: boolean;
  createdAt: string;
  cloudStatus: 'local' | 'synced' | 'pending';
  cloudKey?: string;
}

export interface CloudBackupItem {
  key: string;
  fileName: string;
  sizeBytes: number;
  lastModified: string;
}

export interface CloudSyncConfig {
  enabled: boolean;
  provider: 's3' | 'r2' | 'custom_http';
  endpoint: string;
  bucket: string;
  region: string;
  accessKey: string;
  secretKey: string;
  autoBackupOnClose: boolean;
  encryptionPassword?: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action:
    | 'launch'
    | 'stop'
    | 'backup'
    | 'restore'
    | 'cloud_upload'
    | 'cloud_download'
    | 'cache_cleared'
    | 'profile_created'
    | 'project_created';
  targetName: string;
  details?: string;
}

export interface SupabaseSettings {
  url: string;
  anonKey: string;
  autoSyncOnLaunch: boolean;
  workspaceId?: string;
  workspaceName?: string;
  userId?: string;
  userEmail?: string;
  userRole?: 'owner' | 'admin' | 'member' | 'starter';
  accessToken?: string;
  refreshToken?: string;
  lastSyncedAt?: string;
}

export interface AppSettings {
  chromeExecutablePath: string;
  detectedBrowsers: Array<{ name: string; path: string }>;
  dataDirectory: string;
  theme: 'light' | 'dark';
  defaultLanguage: string;
  defaultTimezone: string;
  appLockEnabled?: boolean;
  appLockPinHash?: string;
  localApiEnabled?: boolean;
  localApiPort?: number;
  localApiToken?: string;
  scheduledBackupHours?: number;
  lastScheduledBackupAt?: string;
  autoCloseIdleMinutes?: number;
  cloudSync: CloudSyncConfig;
  supabase?: SupabaseSettings;
}

export interface OrbitDatabase {
  projects: Project[];
  profiles: BrowserProfile[];
  proxies: SavedProxy[];
  backups: BackupRecord[];
  activityLogs: ActivityLogEntry[];
  settings: AppSettings;
}

export interface RunningProfileInfo {
  profileId: string;
  pid: number;
  startedAt: string;
  debugPort?: number;
  wsEndpoint?: string;
  memoryMb?: number;
}

export interface CookieRobotResult {
  ok: boolean;
  visitedCount: number;
  message: string;
}

export type RpaStepType = 'goto' | 'wait' | 'click' | 'type' | 'scroll';

export interface RpaStep {
  id: string;
  type: RpaStepType;
  value: string;
  selector?: string;
}

export interface RpaRunResult {
  ok: boolean;
  completedProfiles: number;
  message: string;
}

export interface SyncSessionStatus {
  active: boolean;
  masterProfileId?: string;
  followerProfileIds: string[];
}

export interface ProxyTestResult {
  ok: boolean;
  latencyMs?: number;
  ip?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  timezone?: string;
  error?: string;
}

export type ChromeAccountType =
  | 'google_ai_ultra'
  | 'google_ai_pro'
  | 'google_ai_plus'
  | 'workspace'
  | 'personal'
  | 'local';

export interface DetectedChromeProfile {
  id: string;
  browserName: string;
  rootDir: string;
  profileDirName: string;
  profilePath: string;
  displayName: string;
  email: string;
  avatarDataUrl?: string;
  diskSizeBytes: number;
  accountType: ChromeAccountType;
  accountTypeLabel: string;
  hostedDomain?: string;
  aiSubscriptionTier?: number;
}

export interface ChromeImportOptions {
  sessionsAndLogins: boolean;
  bookmarks: boolean;
  extensions: boolean;
  historyAndTabs: boolean;
  mediaAndCaches: boolean;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  userEmail: string;
  role: 'owner' | 'admin' | 'member' | 'starter';
  allowedProjectIds: string[] | null;
  createdAt: string;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  email: string;
  role: 'admin' | 'member' | 'starter';
  allowedProjectIds: string[] | null;
  createdAt: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  releaseUrl?: string;
  message?: string;
}

export interface ChromeVersionInfo {
  ok: boolean;
  installedVersion: string | null;
  latestVersion: string | null;
  hasUpdate: boolean;
  executablePath: string;
  platform: string;
  updateHint: string;
  downloadUrl: string;
}

export interface BrowserDownloadProgress {
  stage: 'fetching' | 'downloading' | 'extracting' | 'done' | 'error';
  percent: number;
  downloadedMb?: number;
  totalMb?: number;
  version?: string;
  message?: string;
}

export interface AvailableChromeVersion {
  milestone: string;
  version: string;
  channel?: 'Stable' | 'Beta' | 'Dev' | 'Canary';
  downloadUrl: string;
}

export interface OrbitAPI {
  // Initial load & DB
  getState: () => Promise<{
    db: OrbitDatabase;
    running: RunningProfileInfo[];
    isElectron: boolean;
  }>;

  // Projects
  createProject: (input: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<Project>;
  deleteProject: (id: string) => Promise<{ ok: boolean }>;
  pickExtensionFolder: () => Promise<string | null>;

  // Profiles
  createProfile: (input: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>) => Promise<BrowserProfile>;
  updateProfile: (id: string, patch: Partial<BrowserProfile>) => Promise<BrowserProfile>;
  duplicateProfile: (id: string) => Promise<BrowserProfile>;
  deleteProfile: (id: string) => Promise<{ ok: boolean }>;
  openProfileFolder: (id: string) => Promise<{ ok: boolean }>;
  clearProfileCache: (id: string) => Promise<{ ok: boolean; freedBytes: number; error?: string }>;

  // Browser runtime
  launchProfile: (
    id: string,
    extraUrls?: string[],
    opts?: { remoteDebugging?: boolean }
  ) => Promise<{ ok: boolean; pid?: number; debugPort?: number; wsEndpoint?: string; error?: string }>;
  stopProfile: (id: string) => Promise<{ ok: boolean; error?: string }>;
  runCookieRobot: (
    profileId: string,
    urls: string[],
    staySecondsPerSite: number
  ) => Promise<CookieRobotResult>;
  startWindowSync: (
    masterProfileId: string,
    followerProfileIds: string[]
  ) => Promise<{ ok: boolean; message: string }>;
  stopWindowSync: () => Promise<{ ok: boolean }>;
  broadcastSyncUrl: (url: string) => Promise<{ ok: boolean; count: number }>;
  getWindowSyncStatus: () => Promise<SyncSessionStatus>;
  runRpaFlow: (profileIds: string[], steps: RpaStep[]) => Promise<RpaRunResult>;
  getLocalApiStatus: () => Promise<{ running: boolean; port: number; url: string; token: string }>;
  restartLocalApi: (enabled: boolean, port: number) => Promise<{ ok: boolean; running: boolean; port: number; url: string; error?: string }>;
  onRunningChanged: (callback: (running: RunningProfileInfo[]) => void) => () => void;

  // Proxies
  createProxy: (input: Omit<SavedProxy, 'id' | 'createdAt'>) => Promise<SavedProxy>;
  updateProxy: (id: string, patch: Partial<SavedProxy>) => Promise<SavedProxy>;
  deleteProxy: (id: string) => Promise<{ ok: boolean }>;
  testProxy: (proxy: ProxyConfig) => Promise<ProxyTestResult>;
  rotateProxyIp: (proxyId: string) => Promise<{ ok: boolean; ip?: string; message: string }>;

  // Backups & Cloud Sync
  backupProfile: (id: string, saveAs?: boolean) => Promise<{ ok: boolean; backup?: BackupRecord; error?: string }>;
  backupProject: (projectId: string) => Promise<{ ok: boolean; backup?: BackupRecord; error?: string }>;
  importProfileBackup: (targetProjectId: string) => Promise<{ ok: boolean; profile?: BrowserProfile; error?: string }>;
  restoreBackupRecord: (backupId: string, targetProjectId?: string) => Promise<{ ok: boolean; profile?: BrowserProfile; error?: string }>;
  deleteBackupRecord: (backupId: string) => Promise<{ ok: boolean }>;
  revealBackupFile: (backupId: string) => Promise<{ ok: boolean }>;
  testCloudConnection: (config: CloudSyncConfig) => Promise<{ ok: boolean; message: string }>;
  uploadBackupToCloud: (backupId: string) => Promise<{ ok: boolean; message: string }>;
  listCloudBackups: () => Promise<{ ok: boolean; items: CloudBackupItem[]; error?: string }>;
  downloadCloudBackup: (cloudKey: string, targetProjectId: string) => Promise<{ ok: boolean; profile?: BrowserProfile; error?: string }>;

  // Security & Activity Logs
  setAppLock: (enabled: boolean, pin?: string) => Promise<{ ok: boolean }>;
  verifyAppLock: (pin: string) => Promise<{ ok: boolean }>;
  clearActivityLogs: () => Promise<{ ok: boolean }>;

  // Supabase Cloud & Auth
  configureSupabase: (url: string, anonKey: string, autoSyncOnLaunch?: boolean) => Promise<{ ok: boolean; message: string }>;
  supabaseSignIn: (email: string, password: string) => Promise<{ ok: boolean; email?: string; workspaceName?: string; error?: string }>;
  supabaseSignUp: (email: string, password: string, fullName: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  supabaseSignOut: () => Promise<{ ok: boolean }>;
  supabaseSyncNow: () => Promise<{ ok: boolean; message: string }>;
  supabaseUploadBackup: (backupId: string) => Promise<{ ok: boolean; message: string }>;
  supabasePullProfileSession: (profileId: string) => Promise<{ ok: boolean; message: string }>;
  onCloudUpdated: (callback: () => void) => () => void;

  // Team & RBAC
  listTeamMembers: () => Promise<{ ok: boolean; members: WorkspaceMember[]; invites: WorkspaceInvite[]; error?: string }>;
  inviteTeamMember: (email: string, role: 'admin' | 'member' | 'starter', allowedProjectIds: string[] | null) => Promise<{ ok: boolean; message: string }>;
  removeTeamMember: (memberId: string) => Promise<{ ok: boolean; message?: string }>;
  revokeTeamInvite: (inviteId: string) => Promise<{ ok: boolean }>;

  // Chrome Profile Importer
  scanChromeProfiles: () => Promise<DetectedChromeProfile[]>;
  importChromeProfiles: (
    sources: DetectedChromeProfile[],
    targetProjectId: string,
    options?: ChromeImportOptions
  ) => Promise<{ ok: boolean; importedCount: number; error?: string }>;

  // Cookies & Updates
  exportProfileCookies: (profileId: string) => Promise<{ ok: boolean; message: string }>;
  importProfileCookies: (profileId: string) => Promise<{ ok: boolean; message: string }>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  getChromeVersionInfo: () => Promise<ChromeVersionInfo>;

  // Multi-Browser & Embedded Engine
  rescanBrowsers: () => Promise<Array<{ name: string; path: string }>>;
  listAvailableChromeVersions: () => Promise<AvailableChromeVersion[]>;
  downloadEmbeddedBrowser: (
    version?: string,
    downloadUrl?: string
  ) => Promise<{ ok: boolean; version?: string; executablePath?: string; error?: string }>;
  removeEmbeddedBrowser: () => Promise<{ ok: boolean }>;
  onBrowserDownloadProgress: (callback: (progress: BrowserDownloadProgress) => void) => () => void;

  // Settings
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  pickChromeExecutable: () => Promise<string | null>;
}

declare global {
  interface Window {
    orbitAPI?: OrbitAPI;
  }
}
