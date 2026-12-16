import fs from 'fs';
import os from 'os';
import path from 'path';
import { BrowserProfile, DetectedChromeProfile } from '../../src/types/orbit';
import { DatabaseService, getDirectorySize } from './database';

const SKIP_COPY_NAMES = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'GrShaderCache',
  'ShaderCache',
  'GraphiteDawnCache',
  'DawnCache',
  'Crashpad',
  'BrowserMetrics',
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
  'Service Worker',
  'blob_storage',
]);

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
              }
            >;
          };
        };

        const cache = parsed.profile?.info_cache || {};
        for (const [dirName, info] of Object.entries(cache)) {
          if (info.is_ephemeral) continue;
          const profilePath = path.join(root, dirName);
          if (!fs.existsSync(profilePath)) continue;

          results.push({
            id: `${browser}::${dirName}`,
            browserName: browser,
            rootDir: root,
            profileDirName: dirName,
            profilePath,
            displayName: info.name || info.shortcut_name || info.gaia_name || dirName,
            email: info.user_name || '',
            diskSizeBytes: getDirectorySize(profilePath),
          });
        }
      } catch {
        // Ignore unreadable Local State
      }
    }

    return results;
  }

  public importChromeProfile(
    source: DetectedChromeProfile,
    targetProjectId: string
  ): { ok: boolean; profile?: BrowserProfile; error?: string } {
    try {
      if (!fs.existsSync(source.profilePath)) {
        return { ok: false, error: `Pasta do perfil não encontrada: ${source.profilePath}` };
      }

      const colors = ['#1A73E8', '#1E8E3E', '#D93025', '#F29900', '#9334E6', '#007B83'];
      const color = colors[Math.floor(Math.random() * colors.length)];

      const created = this.db.createProfile({
        projectId: targetProjectId,
        name: source.displayName || source.profileDirName,
        accountEmail: source.email || '',
        color,
        tags: ['Importado Chrome', source.browserName],
        notes: `Importado de ${source.browserName} (${source.profileDirName}).`,
        startupUrls: ['https://www.google.com'],
        proxyMode: 'none',
        proxy: { type: 'none', host: '', port: '' },
        userAgent: '',
        language: this.db.getState().settings.defaultLanguage || 'pt-BR',
        timezone: this.db.getState().settings.defaultTimezone || 'America/Sao_Paulo',
        windowSize: '1440,900',
        webrtcProtection: true,
        credentials: [],
      });

      const destRoot = this.db.getProfileDataDir(created.id);
      const destDefault = path.join(destRoot, 'Default');
      fs.mkdirSync(destDefault, { recursive: true });

      // Copy Local State so Chrome can preserve profile encryption/settings context on the same OS
      const srcLocalState = path.join(source.rootDir, 'Local State');
      if (fs.existsSync(srcLocalState)) {
        try {
          fs.copyFileSync(srcLocalState, path.join(destRoot, 'Local State'));
        } catch {
          // ignore if locked
        }
      }

      // Copy profile folder into Orbit's isolated Default directory (skipping heavy caches/locks)
      fs.cpSync(source.profilePath, destDefault, {
        recursive: true,
        force: true,
        errorOnExist: false,
        filter: (src) => !SKIP_COPY_NAMES.has(path.basename(src)),
      });

      this.db.logActivity(
        'restore',
        created.name,
        `Importado do ${source.browserName} (${source.profileDirName})`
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
