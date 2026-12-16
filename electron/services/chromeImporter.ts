import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  BrowserProfile,
  ChromeAccountType,
  ChromeImportOptions,
  DetectedChromeProfile,
} from '../../src/types/orbit';
import { DatabaseService, getDirectorySize } from './database';

const ALWAYS_SKIP = new Set([
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
  'LOCK',
  'Crashpad',
  'BrowserMetrics',
  'Safe Browsing',
  'Shared Dictionary',
  'component_crx_cache',
  'extensions_crx_cache',
  'OptimizationHints',
  'OptGuideOnDeviceModel',
  'OptimizationGuideModelsManifest',
  'optimization_guide_model_store',
  'OnDeviceHeadSuggestModel',
  'WidevineCdm',
  'GPUPersistentCache',
]);

const MEDIA_AND_CACHE_ITEMS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'GrShaderCache',
  'ShaderCache',
  'GraphiteDawnCache',
  'DawnCache',
  'Media Cache',
  'Service Worker',
  'blob_storage',
  'File System',
  'WebStorage',
  'VideoDecodeStats',
  'IndexedDB',
  'Web Applications',
  'Site Characteristics Database',
  'BudgetDatabase',
  'GCM Store',
  'Feature Engagement Tracker',
]);

const BOOKMARK_ITEMS = new Set(['Bookmarks', 'Bookmarks.bak', 'Favicons', 'Favicons-journal']);

const EXTENSION_ITEMS = new Set([
  'Extensions',
  'Extension Rules',
  'Extension Scripts',
  'Extension State',
  'Local Extension Settings',
  'Sync Extension Settings',
  'Managed Extension Settings',
]);

const HISTORY_ITEMS = new Set([
  'History',
  'History-journal',
  'Top Sites',
  'Top Sites-journal',
  'Sessions',
  'Visited Links',
  'Shortcuts',
  'Shortcuts-journal',
]);

const SESSION_AND_LOGIN_ITEMS = new Set([
  'Network',
  'Cookies',
  'Cookies-journal',
  'Login Data',
  'Login Data-journal',
  'Login Data For Account',
  'Login Data For Account-journal',
  'Web Data',
  'Web Data-journal',
  'Local Storage',
  'Session Storage',
  'Preferences',
  'Secure Preferences',
  'Sync Data',
  'Account Web Data',
  'Google Profile Picture.png',
]);

export const DEFAULT_CHROME_IMPORT_OPTIONS: ChromeImportOptions = {
  sessionsAndLogins: true,
  bookmarks: true,
  extensions: false,
  historyAndTabs: true,
  mediaAndCaches: false,
};

function detectAccountType(info: {
  ai_subscription_tier?: number;
  hosted_domain?: string;
  is_managed?: number | boolean;
  enterprise_label?: string;
  user_name?: string;
  name?: string;
}): { accountType: ChromeAccountType; accountTypeLabel: string; hostedDomain?: string } {
  const tier = Number(info.ai_subscription_tier || 0);
  const hd =
    info.hosted_domain && info.hosted_domain !== 'NO_HOSTED_DOMAIN'
      ? info.hosted_domain.trim()
      : undefined;
  const email = (info.user_name || '').trim();
  const displayName = (info.name || '').toLowerCase();
  const isManaged = Boolean(info.is_managed) || Boolean(info.enterprise_label);

  if (tier >= 2 || /\b(gemini\s*ultra|ai\s*ultra|ultra)\b/i.test(displayName)) {
    return {
      accountType: 'google_ai_ultra',
      accountTypeLabel: hd ? `Google AI Ultra • ${hd}` : 'Google AI Ultra',
      hostedDomain: hd,
    };
  }
  if (tier === 1 || /\b(google\s*pro|ai\s*pro|gemini\s*pro)\b/i.test(displayName)) {
    return {
      accountType: 'google_ai_pro',
      accountTypeLabel: hd ? `Google AI Pro • ${hd}` : 'Google AI Pro',
      hostedDomain: hd,
    };
  }
  if (/\b(google\s*plus|ai\s*plus|gemini\s*plus|one\s*plus)\b/i.test(displayName)) {
    return {
      accountType: 'google_ai_plus',
      accountTypeLabel: hd ? `Google AI Plus • ${hd}` : 'Google AI Plus',
      hostedDomain: hd,
    };
  }
  if (hd || isManaged) {
    return {
      accountType: 'workspace',
      accountTypeLabel: hd ? `Workspace (${hd})` : 'Google Workspace',
      hostedDomain: hd,
    };
  }
  if (email) {
    const domain = email.split('@')[1]?.toLowerCase();
    if (domain && domain !== 'gmail.com' && domain !== 'googlemail.com') {
      return {
        accountType: 'workspace',
        accountTypeLabel: `Corporativa (${domain})`,
        hostedDomain: domain,
      };
    }
    return {
      accountType: 'personal',
      accountTypeLabel: 'Google Pessoal',
    };
  }
  return {
    accountType: 'local',
    accountTypeLabel: 'Perfil Local',
  };
}

function getCandidateChromeDataRoots(): Array<{ browser: string; root: string }> {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const local = process.env['LOCALAPPDATA'] || path.join(home, 'AppData', 'Local');
    return [
      { browser: 'Google Chrome', root: path.join(local, 'Google', 'Chrome', 'User Data') },
      { browser: 'Brave Browser', root: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data') },
      { browser: 'Microsoft Edge', root: path.join(local, 'Microsoft', 'Edge', 'User Data') },
    ];
  }
  if (process.platform === 'darwin') {
    const appSup = path.join(home, 'Library', 'Application Support');
    return [
      { browser: 'Google Chrome', root: path.join(appSup, 'Google', 'Chrome') },
      { browser: 'Brave Browser', root: path.join(appSup, 'BraveSoftware', 'Brave-Browser') },
      { browser: 'Microsoft Edge', root: path.join(appSup, 'Microsoft Edge') },
    ];
  }
  return [
    { browser: 'Google Chrome', root: path.join(home, '.config', 'google-chrome') },
    { browser: 'Chromium', root: path.join(home, '.config', 'chromium') },
    { browser: 'Brave Browser', root: path.join(home, '.config', 'BraveSoftware', 'Brave-Browser') },
    { browser: 'Microsoft Edge', root: path.join(home, '.config', 'microsoft-edge') },
  ];
}

export class ChromeImporter {
  private db: DatabaseService;

  constructor(db: DatabaseService) {
    this.db = db;
  }

  public scanSystemChromeProfiles(): DetectedChromeProfile[] {
    const results: DetectedChromeProfile[] = [];
    const roots = getCandidateChromeDataRoots();

    for (const { browser, root } of roots) {
      const localStatePath = path.join(root, 'Local State');
      if (!fs.existsSync(localStatePath)) continue;

      try {
        const raw = fs.readFileSync(localStatePath, 'utf-8');
        const parsed = JSON.parse(raw) as {
          profile?: {
            info_cache?: Record<
              string,
              {
                name?: string;
                gaia_name?: string;
                user_name?: string;
                shortcut_name?: string;
                is_ephemeral?: boolean;
                ai_subscription_tier?: number;
                hosted_domain?: string;
                is_managed?: number | boolean;
                enterprise_label?: string;
                gaia_picture_file_name?: string;
              }
            >;
          };
        };

        const cache = parsed.profile?.info_cache || {};
        for (const [dirName, info] of Object.entries(cache)) {
          if (info.is_ephemeral) continue;
          const profilePath = path.join(root, dirName);
          if (!fs.existsSync(profilePath)) continue;

          // Read Google Profile Picture.png as base64 data URL (if <= 250 KB)
          let avatarDataUrl: string | undefined;
          try {
            const picName = info.gaia_picture_file_name || 'Google Profile Picture.png';
            const picPath = path.join(profilePath, picName);
            if (fs.existsSync(picPath)) {
              const stat = fs.statSync(picPath);
              if (stat.isFile() && stat.size > 0 && stat.size <= 250 * 1024) {
                avatarDataUrl = `data:image/png;base64,${fs.readFileSync(picPath).toString('base64')}`;
              }
            }
          } catch {
            // ignore unreadable avatar
          }

          // Also read Preferences -> sync.ai_subscription_tier & account_info[0].hd if Local State is stale
          let prefTier = Number(info.ai_subscription_tier || 0);
          let prefHd = info.hosted_domain;
          try {
            const prefPath = path.join(profilePath, 'Preferences');
            if (fs.existsSync(prefPath)) {
              const pref = JSON.parse(fs.readFileSync(prefPath, 'utf-8')) as {
                sync?: { ai_subscription_tier?: number };
                account_info?: Array<{ hd?: string }>;
              };
              if (pref.sync?.ai_subscription_tier && pref.sync.ai_subscription_tier > prefTier) {
                prefTier = pref.sync.ai_subscription_tier;
              }
              if ((!prefHd || prefHd === 'NO_HOSTED_DOMAIN') && pref.account_info?.[0]?.hd) {
                prefHd = pref.account_info[0].hd;
              }
            }
          } catch {
            // ignore unreadable Preferences
          }

          const typeInfo = detectAccountType({
            ...info,
            ai_subscription_tier: prefTier,
            hosted_domain: prefHd,
          });
          results.push({
            id: `${browser}::${dirName}`,
            browserName: browser,
            rootDir: root,
            profileDirName: dirName,
            profilePath,
            displayName: info.name || info.shortcut_name || info.gaia_name || dirName,
            email: info.user_name || '',
            avatarDataUrl,
            diskSizeBytes: getDirectorySize(profilePath),
            accountType: typeInfo.accountType,
            accountTypeLabel: typeInfo.accountTypeLabel,
            hostedDomain: typeInfo.hostedDomain,
            aiSubscriptionTier: prefTier,
          });
        }
      } catch {
        // Ignore unreadable Local State
      }
    }

    // Sort: AI Ultra/Pro & Workspace first, then alphabetically by display name
    const rank: Record<ChromeAccountType, number> = {
      google_ai_ultra: 0,
      google_ai_pro: 1,
      google_ai_plus: 2,
      workspace: 3,
      personal: 4,
      local: 5,
    };
    return results.sort(
      (a, b) => rank[a.accountType] - rank[b.accountType] || a.displayName.localeCompare(b.displayName)
    );
  }

  private shouldCopyTopLevelItem(name: string, opts: ChromeImportOptions): boolean {
    if (ALWAYS_SKIP.has(name)) return false;

    if (MEDIA_AND_CACHE_ITEMS.has(name)) {
      return opts.mediaAndCaches;
    }
    if (BOOKMARK_ITEMS.has(name)) {
      return opts.bookmarks;
    }
    if (HISTORY_ITEMS.has(name)) {
      return opts.historyAndTabs;
    }
    if (EXTENSION_ITEMS.has(name)) {
      return opts.extensions;
    }
    if (SESSION_AND_LOGIN_ITEMS.has(name)) {
      return opts.sessionsAndLogins;
    }

    // Other lightweight Chrome config files (e.g. DIPS, Trust Tokens, Affiliation Database)
    return opts.sessionsAndLogins || opts.mediaAndCaches;
  }

  private writeCleanLocalState(
    srcLocalStatePath: string,
    destLocalStatePath: string,
    profileName: string,
    accountEmail: string
  ): void {
    const cleanState: Record<string, unknown> = {
      profile: {
        last_used: 'Default',
        last_active_profiles: ['Default'],
        info_cache: {
          Default: {
            name: profileName,
            shortcut_name: profileName,
            user_name: accountEmail || '',
            is_using_default_name: false,
            gaia_picture_file_name: 'Google Profile Picture.png',
            use_gaia_picture: true,
          },
        },
      },
    };

    if (fs.existsSync(srcLocalStatePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(srcLocalStatePath, 'utf-8')) as Record<string, unknown>;
        if (parsed.os_crypt) {
          cleanState.os_crypt = parsed.os_crypt;
        }
      } catch {
        // Ignore unreadable source Local State
      }
    }

    try {
      fs.writeFileSync(destLocalStatePath, JSON.stringify(cleanState, null, 2), 'utf-8');
    } catch {
      // Ignore write error
    }
  }

  public importChromeProfile(
    source: DetectedChromeProfile,
    targetProjectId: string,
    options?: ChromeImportOptions
  ): { ok: boolean; profile?: BrowserProfile; error?: string } {
    try {
      if (!fs.existsSync(source.profilePath)) {
        return { ok: false, error: `Pasta do perfil não encontrada: ${source.profilePath}` };
      }

      const opts: ChromeImportOptions = { ...DEFAULT_CHROME_IMPORT_OPTIONS, ...(options || {}) };

      const colorByType: Record<ChromeAccountType, string> = {
        google_ai_ultra: '#F29900',
        google_ai_pro: '#9334E6',
        google_ai_plus: '#007B83',
        workspace: '#1A73E8',
        personal: '#1E8E3E',
        local: '#5F6368',
      };

      const tags = ['Chrome', source.accountTypeLabel];
      if (!opts.mediaAndCaches) tags.push('Leve');

      const state = this.db.getState();
      const detectedBrowsers = state.settings.detectedBrowsers || [];
      const matchingBrowser = detectedBrowsers.find((b) =>
        b.name.toLowerCase().includes(source.browserName.toLowerCase().split(' ')[0]) &&
        !b.name.toLowerCase().includes('embutido')
      );

      // Avoid creating duplicate profiles when re-importing the same Chrome profile into the same project
      const sourceMarker = `(${source.profileDirName})`;
      const existing = state.profiles.find(
        (p) =>
          p.projectId === targetProjectId &&
          ((source.email && (p.accountEmail || '').toLowerCase() === source.email.toLowerCase() && (p.notes || '').includes(sourceMarker)) ||
            (p.name === (source.displayName || source.profileDirName) && (p.notes || '').includes(sourceMarker)))
      );

      const created = existing
        ? this.db.updateProfile(existing.id, {
            name: source.displayName || source.profileDirName,
            accountEmail: source.email || existing.accountEmail,
            avatarDataUrl: source.avatarDataUrl || existing.avatarDataUrl,
            color: colorByType[source.accountType] || existing.color,
            tags,
            browserExecutablePath: existing.browserExecutablePath || matchingBrowser?.path || '',
          }) || existing
        : this.db.createProfile({
            projectId: targetProjectId,
            name: source.displayName || source.profileDirName,
            accountEmail: source.email || '',
            avatarDataUrl: source.avatarDataUrl,
            color: colorByType[source.accountType] || '#1A73E8',
            tags,
            notes: `Importado de ${source.browserName} (${source.profileDirName}) • ${source.accountTypeLabel}.`,
            startupUrls: ['https://www.google.com'],
            proxyMode: 'none',
            proxy: { type: 'none', host: '', port: '' },
            userAgent: '',
            language: state.settings.defaultLanguage || 'pt-BR',
            timezone: state.settings.defaultTimezone || 'America/Sao_Paulo',
            windowSize: '1440,900',
            browserExecutablePath: matchingBrowser?.path || '',
            webrtcProtection: true,
            credentials: [],
          });

      const destRoot = this.db.getProfileDataDir(created.id);
      const destDefault = path.join(destRoot, 'Default');
      fs.mkdirSync(destDefault, { recursive: true });

      if (opts.sessionsAndLogins) {
        const srcLocalState = path.join(source.rootDir, 'Local State');
        this.writeCleanLocalState(
          srcLocalState,
          path.join(destRoot, 'Local State'),
          created.name,
          created.accountEmail || ''
        );
      }

      // Selective copy of top-level entries inside the source Chrome profile folder
      const entries = fs.readdirSync(source.profilePath, { withFileTypes: true });
      for (const entry of entries) {
        if (!this.shouldCopyTopLevelItem(entry.name, opts)) continue;
        const srcItem = path.join(source.profilePath, entry.name);
        const dstItem = path.join(destDefault, entry.name);
        try {
          if (entry.isDirectory()) {
            fs.cpSync(srcItem, dstItem, {
              recursive: true,
              force: true,
              errorOnExist: false,
              filter: (p) => {
                const base = path.basename(p);
                if (ALWAYS_SKIP.has(base)) return false;
                if (!opts.mediaAndCaches && MEDIA_AND_CACHE_ITEMS.has(base)) return false;
                return true;
              },
            });
          } else if (entry.isFile()) {
            fs.copyFileSync(srcItem, dstItem);
          }
        } catch {
          // Skip transient locked files gracefully
        }
      }

      this.db.logActivity(
        'restore',
        created.name,
        `Importado do ${source.browserName} (${source.accountTypeLabel})`
      );

      return { ok: true, profile: created };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao importar perfil do Chrome.',
      };
    }
  }
}
