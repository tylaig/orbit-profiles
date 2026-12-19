import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import {
  BackupRecord,
  BrowserProfile,
  CloudBackupItem,
  CloudSyncConfig,
} from '../../src/types/orbit';
import { DatabaseService } from './database';

const ENC_MAGIC = Buffer.from('ORBITENC1', 'utf-8');

const EXCLUDED_NAMES = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'GrShaderCache',
  'ShaderCache',
  'GraphiteDawnCache',
  'DawnCache',
  'GPUPersistentCache',
  'Media Cache',
  'Crashpad',
  'BrowserMetrics',
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
  'LOCK',
  'Service Worker',
  'blob_storage',
  'File System',
  'WebStorage',
  'VideoDecodeStats',
  'IndexedDB',
  'Extensions',
  'Shared Dictionary',
  'Web Applications',
  'Safe Browsing',
  'OptimizationHints',
  'OptGuideOnDeviceModel',
  'OptimizationGuideModelsManifest',
  'optimization_guide_model_store',
  'OnDeviceHeadSuggestModel',
  'component_crx_cache',
  'extensions_crx_cache',
  'WidevineCdm',
  'FirstPartySetsPreloaded',
  'PrivacySandboxAttestationsPreloaded',
  'ZxcvbnData',
  'WasmTtsEngine',
  'hyphen-data',
  'Subresource Filter',
  'MEIPreload',
  'Crowd Deny',
  'PKIMetadata',
  'CertificateRevocation',
  'OriginTrials',
  'TrustTokenKeyCommitments',
  'segmentation_platform',
  'Site Characteristics Database',
  'BudgetDatabase',
  'GCM Store',
  'Feature Engagement Tracker',
]);

function addDirectoryFiltered(zip: AdmZip, localDir: string, zipPrefix: string): number {
  if (!fs.existsSync(localDir)) return 0;
  let count = 0;
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) continue;
    const fullPath = path.join(localDir, entry.name);
    const entryZipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    try {
      if (entry.isDirectory()) {
        count += addDirectoryFiltered(zip, fullPath, entryZipPath);
      } else if (entry.isFile()) {
        zip.addLocalFile(fullPath, zipPrefix || '');
        count += 1;
      }
    } catch {
      // Skip locked/transient Chromium files
    }
  }
  return count;
}

function sanitizeFileName(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 48) || 'perfil'
  );
}

function encryptBuffer(plain: Buffer, password: string): Buffer {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([ENC_MAGIC, salt, iv, authTag, encrypted]);
}

function isEncryptedBuffer(buf: Buffer): boolean {
  return buf.length > ENC_MAGIC.length + 44 && buf.subarray(0, ENC_MAGIC.length).equals(ENC_MAGIC);
}

function decryptBuffer(data: Buffer, password: string): Buffer {
  let offset = ENC_MAGIC.length;
  const salt = data.subarray(offset, offset + 16);
  offset += 16;
  const iv = data.subarray(offset, offset + 12);
  offset += 12;
  const authTag = data.subarray(offset, offset + 16);
  offset += 16;
  const ciphertext = data.subarray(offset);

  const key = crypto.scryptSync(password, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function createS3Client(config: CloudSyncConfig): S3Client {
  return new S3Client({
    region: config.region || (config.provider === 'r2' ? 'auto' : 'us-east-1'),
    endpoint: config.endpoint ? config.endpoint.trim() : undefined,
    forcePathStyle: config.provider !== 's3' || Boolean(config.endpoint),
    credentials: {
      accessKeyId: config.accessKey.trim(),
      secretAccessKey: config.secretKey.trim(),
    },
  });
}

const SESSION_CRITICAL_REL_PATHS = [
  'Local State',
  path.join('Default', 'Network', 'Cookies'),
  path.join('Default', 'Network', 'Cookies-journal'),
  path.join('Default', 'Cookies'),
  path.join('Default', 'Cookies-journal'),
  path.join('Default', 'Login Data'),
  path.join('Default', 'Login Data-journal'),
  path.join('Default', 'Login Data For Account'),
  path.join('Default', 'Web Data'),
  path.join('Default', 'Preferences'),
  path.join('Default', 'Secure Preferences'),
  path.join('Default', 'Bookmarks'),
  path.join('Default', 'Google Profile Picture.png'),
];

function addSessionCriticalFiles(zip: AdmZip, profileDir: string): number {
  let count = 0;
  for (const rel of SESSION_CRITICAL_REL_PATHS) {
    const full = path.join(profileDir, rel);
    if (!fs.existsSync(full)) continue;
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      const zipDir = path.dirname(path.join('user-data', rel)).replace(/\\/g, '/');
      zip.addLocalFile(full, zipDir);
      count += 1;
    } catch {
      // skip locked transient file
    }
  }
  return count;
}

export class BackupManager {
  private db: DatabaseService;

  constructor(db: DatabaseService) {
    this.db = db;
  }

  public backupProfile(
    profileId: string,
    customDestinationPath?: string,
    incremental = false
  ): { ok: boolean; backup?: BackupRecord; error?: string } {
    try {
      const profile = this.db.getProfile(profileId);
      if (!profile) return { ok: false, error: 'Perfil não encontrado.' };

      const state = this.db.getState();
      const project = state.projects.find((p) => p.id === profile.projectId);
      const profileDir = this.db.getProfileDataDir(profileId);

      const zip = new AdmZip();
      const metadata = {
        format: 'orbit-profile-backup',
        version: 2,
        incremental,
        exportedAt: new Date().toISOString(),
        projectName: project?.name || 'Sem Projeto',
        profile,
      };

      zip.addFile('orbit-meta.json', Buffer.from(JSON.stringify(metadata, null, 2), 'utf-8'));
      const filesAdded = incremental
        ? addSessionCriticalFiles(zip, profileDir)
        : addDirectoryFiltered(zip, profileDir, 'user-data');
      if (filesAdded === 0) {
        return {
          ok: false,
          error:
            'Este perfil ainda não possui dados de sessão (pasta vazia). Abra o perfil ou importe os dados do Chrome antes de gerar o backup.',
        };
      }

      const encPassword = state.settings.cloudSync.encryptionPassword?.trim() || '';
      const isEncrypted = encPassword.length > 0;
      const zipBuffer = zip.toBuffer();
      const finalBuffer = isEncrypted ? encryptBuffer(zipBuffer, encPassword) : zipBuffer;

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const ext = isEncrypted ? '.orbit.enc' : '.orbit.zip';
      const fileName = `${sanitizeFileName(profile.name)}_${timestamp}${ext}`;
      const targetPath = customDestinationPath || path.join(this.db.getBackupsDir(), fileName);

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, finalBuffer);

      const stats = fs.statSync(targetPath);
      const now = new Date().toISOString();
      const record: BackupRecord = {
        id: 'bkp_' + crypto.randomUUID().slice(0, 8),
        kind: 'profile',
        targetId: profile.id,
        targetName: profile.name,
        projectName: project?.name,
        filePath: targetPath,
        fileName: path.basename(targetPath),
        sizeBytes: stats.size,
        encrypted: isEncrypted,
        createdAt: now,
        cloudStatus: state.settings.cloudSync.enabled ? 'pending' : 'local',
      };

      this.db.addBackupRecord(record);
      this.db.updateProfile(profile.id, { lastBackupAt: now });
      this.db.logActivity(
        'backup',
        profile.name,
        isEncrypted ? 'Backup criptografado (AES-256)' : 'Backup local (.orbit.zip)'
      );

      return { ok: true, backup: record };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao gerar backup do perfil.',
      };
    }
  }

  public backupProject(
    projectId: string,
    customDestinationPath?: string
  ): { ok: boolean; backup?: BackupRecord; error?: string } {
    try {
      const state = this.db.getState();
      const project = state.projects.find((p) => p.id === projectId);
      if (!project) return { ok: false, error: 'Projeto não encontrado.' };

      const profiles = state.profiles.filter((pr) => pr.projectId === projectId);
      const zip = new AdmZip();

      const manifest = {
        format: 'orbit-project-backup',
        version: 2,
        exportedAt: new Date().toISOString(),
        project,
        profiles,
      };

      zip.addFile('orbit-project.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf-8'));

      for (const profile of profiles) {
        const profileDir = this.db.getProfileDataDir(profile.id);
        addDirectoryFiltered(zip, profileDir, `profiles/${profile.id}`);
      }

      const encPassword = state.settings.cloudSync.encryptionPassword?.trim() || '';
      const isEncrypted = encPassword.length > 0;
      const zipBuffer = zip.toBuffer();
      const finalBuffer = isEncrypted ? encryptBuffer(zipBuffer, encPassword) : zipBuffer;

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const ext = isEncrypted ? '.orbit.enc' : '.orbit.zip';
      const fileName = `projeto_${sanitizeFileName(project.name)}_${timestamp}${ext}`;
      const targetPath = customDestinationPath || path.join(this.db.getBackupsDir(), fileName);

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, finalBuffer);

      const stats = fs.statSync(targetPath);
      const record: BackupRecord = {
        id: 'bkp_' + crypto.randomUUID().slice(0, 8),
        kind: 'project',
        targetId: project.id,
        targetName: project.name,
        projectName: project.name,
        filePath: targetPath,
        fileName: path.basename(targetPath),
        sizeBytes: stats.size,
        encrypted: isEncrypted,
        createdAt: new Date().toISOString(),
        cloudStatus: state.settings.cloudSync.enabled ? 'pending' : 'local',
      };

      this.db.addBackupRecord(record);
      this.db.logActivity('backup', `Projeto: ${project.name}`, `${profiles.length} perfil(is)`);
      return { ok: true, backup: record };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao gerar backup do projeto.',
      };
    }
  }

  public importProfileFromZip(
    zipFilePath: string,
    targetProjectId: string
  ): { ok: boolean; profile?: BrowserProfile; error?: string } {
    try {
      if (!fs.existsSync(zipFilePath)) {
        return { ok: false, error: 'Arquivo de backup não encontrado.' };
      }

      let raw: Buffer = fs.readFileSync(zipFilePath);
      if (isEncryptedBuffer(raw)) {
        const encPassword = this.db.getState().settings.cloudSync.encryptionPassword?.trim() || '';
        if (!encPassword) {
          return {
            ok: false,
            error:
              'Este backup está criptografado com AES-256. Configure a Senha de Criptografia na aba Backups & Nuvem antes de restaurar.',
          };
        }
        try {
          raw = decryptBuffer(raw, encPassword);
        } catch {
          return {
            ok: false,
            error: 'Senha de criptografia incorreta para este backup.',
          };
        }
      }

      const zip = new AdmZip(raw);
      const metaEntry = zip.getEntry('orbit-meta.json');
      if (!metaEntry) {
        return {
          ok: false,
          error: 'Arquivo inválido: não contém metadados de perfil Orbit (orbit-meta.json).',
        };
      }

      const meta = JSON.parse(metaEntry.getData().toString('utf-8')) as {
        profile: BrowserProfile;
      };

      const sourceProfile = meta.profile;
      const created = this.db.createProfile({
        projectId: targetProjectId,
        name: `${sourceProfile.name} (Restaurado)`,
        accountEmail: sourceProfile.accountEmail || '',
        color: sourceProfile.color || '#1A73E8',
        tags: Array.isArray(sourceProfile.tags) ? sourceProfile.tags : [],
        notes: sourceProfile.notes || '',
        startupUrls: Array.isArray(sourceProfile.startupUrls) ? sourceProfile.startupUrls : [],
        proxyMode: sourceProfile.proxyMode === 'custom' ? 'custom' : 'none',
        proxy: sourceProfile.proxy || { type: 'none', host: '', port: '' },
        userAgent: sourceProfile.userAgent || '',
        language: sourceProfile.language || 'pt-BR',
        timezone: sourceProfile.timezone || 'America/Sao_Paulo',
        windowSize: sourceProfile.windowSize || '1440,900',
        webrtcProtection: Boolean(sourceProfile.webrtcProtection),
        credentials: Array.isArray(sourceProfile.credentials) ? sourceProfile.credentials : [],
      });

      const destDir = this.db.getProfileDataDir(created.id);
      fs.mkdirSync(destDir, { recursive: true });

      const entries = zip.getEntries();
      for (const entry of entries) {
        if (!entry.entryName.startsWith('user-data/')) continue;
        const rel = entry.entryName.slice('user-data/'.length);
        if (!rel || rel.includes('..')) continue;
        const outPath = path.join(destDir, rel);
        if (entry.isDirectory) {
          fs.mkdirSync(outPath, { recursive: true });
        } else {
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          fs.writeFileSync(outPath, entry.getData());
        }
      }

      this.db.logActivity('restore', created.name, path.basename(zipFilePath));
      return { ok: true, profile: created };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao importar backup do perfil.',
      };
    }
  }

  public unpackBackupIntoDirectory(
    zipFilePath: string,
    destDir: string
  ): { ok: boolean; error?: string } {
    try {
      if (!fs.existsSync(zipFilePath)) {
        return { ok: false, error: 'Arquivo de backup não encontrado.' };
      }
      let raw: Buffer = fs.readFileSync(zipFilePath);
      if (isEncryptedBuffer(raw)) {
        const encPassword = this.db.getState().settings.cloudSync.encryptionPassword?.trim() || '';
        if (!encPassword) {
          return { ok: false, error: 'Backup criptografado. Defina a senha AES-256 em Backups & Nuvem.' };
        }
        try {
          raw = decryptBuffer(raw, encPassword);
        } catch {
          return { ok: false, error: 'Senha de criptografia AES-256 incorreta.' };
        }
      }

      const zip = new AdmZip(raw);
      fs.mkdirSync(destDir, { recursive: true });
      for (const entry of zip.getEntries()) {
        if (!entry.entryName.startsWith('user-data/')) continue;
        const rel = entry.entryName.slice('user-data/'.length);
        if (!rel || rel.includes('..')) continue;
        const outPath = path.join(destDir, rel);
        if (entry.isDirectory) {
          fs.mkdirSync(outPath, { recursive: true });
        } else {
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          fs.writeFileSync(outPath, entry.getData());
        }
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Erro ao extrair backup.' };
    }
  }

  public exportProfileCookies(profileId: string, destPath: string): { ok: boolean; message: string } {
    const profile = this.db.getProfile(profileId);
    if (!profile) return { ok: false, message: 'Perfil não encontrado.' };
    const profileDir = this.db.getProfileDataDir(profileId);
    const customCookiesFile = path.join(profileDir, 'orbit-cookies.json');
    const chromeCookiesFile = path.join(profileDir, 'Default', 'Network', 'Cookies');
    const legacyCookiesFile = path.join(profileDir, 'Default', 'Cookies');

    if (fs.existsSync(customCookiesFile)) {
      fs.copyFileSync(customCookiesFile, destPath);
      return { ok: true, message: `Cookies JSON exportados para ${path.basename(destPath)}.` };
    }

    const src = fs.existsSync(chromeCookiesFile)
      ? chromeCookiesFile
      : fs.existsSync(legacyCookiesFile)
        ? legacyCookiesFile
        : null;

    if (!src) {
      return { ok: false, message: 'Nenhum arquivo de cookies encontrado ainda. Abra o perfil e faça login primeiro.' };
    }

    const payload = {
      format: 'orbit-cookies-bundle',
      profileName: profile.name,
      exportedAt: new Date().toISOString(),
      chromeCookiesBase64: fs.readFileSync(src).toString('base64'),
    };
    fs.writeFileSync(destPath, JSON.stringify(payload, null, 2), 'utf-8');
    return { ok: true, message: `Cookies exportados para ${path.basename(destPath)}.` };
  }

  public importProfileCookies(profileId: string, srcPath: string): { ok: boolean; message: string } {
    const profile = this.db.getProfile(profileId);
    if (!profile) return { ok: false, message: 'Perfil não encontrado.' };
    if (!fs.existsSync(srcPath)) return { ok: false, message: 'Arquivo de cookies não encontrado.' };

    const profileDir = this.db.getProfileDataDir(profileId);
    fs.mkdirSync(path.join(profileDir, 'Default', 'Network'), { recursive: true });

    const text = fs.readFileSync(srcPath, 'utf-8');
    try {
      const parsed = JSON.parse(text);
      if (parsed.format === 'orbit-cookies-bundle' && typeof parsed.chromeCookiesBase64 === 'string') {
        const buf = Buffer.from(parsed.chromeCookiesBase64, 'base64');
        fs.writeFileSync(path.join(profileDir, 'Default', 'Network', 'Cookies'), buf);
        return { ok: true, message: `Sessão de cookies restaurada em "${profile.name}"!` };
      }
      // Standard JSON cookie array (e.g. from EditThisCookie / Cookie-Editor)
      const cookieArray = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.cookies)
          ? parsed.cookies
          : [];
      if (cookieArray.length > 0) {
        fs.writeFileSync(
          path.join(profileDir, 'orbit-pending-cookies.json'),
          JSON.stringify(cookieArray, null, 2),
          'utf-8'
        );
        fs.writeFileSync(
          path.join(profileDir, 'orbit-cookies.json'),
          JSON.stringify(cookieArray, null, 2),
          'utf-8'
        );
        return {
          ok: true,
          message: `${cookieArray.length} cookie(s) JSON preparados para "${profile.name}". Eles serão injetados automaticamente no Chrome ao abrir o perfil!`,
        };
      }
      fs.writeFileSync(path.join(profileDir, 'orbit-cookies.json'), JSON.stringify(parsed, null, 2), 'utf-8');
      return { ok: true, message: `Arquivo JSON de cookies salvo no perfil "${profile.name}".` };
    } catch {
      // Parse Netscape cookies.txt into CDP-ready pending cookies JSON
      const parsedNetscape = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
        .map((line) => line.split('\t'))
        .filter((cols) => cols.length >= 7)
        .map((cols) => ({
          domain: cols[0],
          path: cols[2] || '/',
          secure: cols[3]?.toUpperCase() === 'TRUE',
          expirationDate: Number(cols[4]) || undefined,
          name: cols[5],
          value: cols[6],
        }));
      if (parsedNetscape.length > 0) {
        fs.writeFileSync(
          path.join(profileDir, 'orbit-pending-cookies.json'),
          JSON.stringify(parsedNetscape, null, 2),
          'utf-8'
        );
        return {
          ok: true,
          message: `${parsedNetscape.length} cookie(s) Netscape preparados para "${profile.name}" — serão injetados automaticamente ao abrir o perfil!`,
        };
      }
      fs.writeFileSync(path.join(profileDir, 'orbit-cookies.txt'), text, 'utf-8');
      return { ok: true, message: `Cookies Netscape salvos no perfil "${profile.name}".` };
    }
  }

  public async testCloudConnection(config: CloudSyncConfig): Promise<{ ok: boolean; message: string }> {
    if (config.provider === 's3' || config.provider === 'r2') {
      if (!config.bucket || !config.accessKey || !config.secretKey) {
        return { ok: false, message: 'Informe Bucket, Access Key e Secret Key.' };
      }
      try {
        const client = createS3Client(config);
        await client.send(new HeadBucketCommand({ Bucket: config.bucket.trim() }));
        return { ok: true, message: `Conectado ao bucket "${config.bucket}" com sucesso!` };
      } catch (err) {
        return {
          ok: false,
          message: `Erro S3/R2: ${err instanceof Error ? err.message : 'falha ao autenticar'}`,
        };
      }
    }

    if (!config.endpoint || !config.endpoint.trim()) {
      return { ok: false, message: 'Informe a URL do endpoint HTTP.' };
    }
    try {
      const url = new URL(config.endpoint.trim());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url.toString(), { method: 'HEAD', signal: controller.signal });
      clearTimeout(timer);
      return { ok: true, message: `Endpoint acessível (HTTP ${res.status}).` };
    } catch (err) {
      return {
        ok: false,
        message: `Não foi possível conectar: ${err instanceof Error ? err.message : 'erro de rede'}`,
      };
    }
  }

  public async uploadBackupToCloud(backupId: string): Promise<{ ok: boolean; message: string }> {
    const rec = this.db.getBackupRecord(backupId);
    if (!rec || !fs.existsSync(rec.filePath)) {
      return { ok: false, message: 'Arquivo de backup local não encontrado.' };
    }

    const config = this.db.getState().settings.cloudSync;
    if (!config.enabled) {
      return { ok: false, message: 'Ative e configure a sincronização em nuvem primeiro.' };
    }

    const fileBuffer = fs.readFileSync(rec.filePath);
    const cloudKey = `orbit-backups/${rec.fileName}`;

    try {
      if (config.provider === 's3' || config.provider === 'r2') {
        const client = createS3Client(config);
        await client.send(
          new PutObjectCommand({
            Bucket: config.bucket.trim(),
            Key: cloudKey,
            Body: fileBuffer,
            ContentType: 'application/octet-stream',
          })
        );
      } else {
        const targetUrl = `${config.endpoint.replace(/\/+$/, '')}/${encodeURIComponent(rec.fileName)}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
        if (config.accessKey) headers['Authorization'] = `Bearer ${config.accessKey}`;
        const res = await fetch(targetUrl, { method: 'PUT', headers, body: fileBuffer });
        if (!res.ok) {
          return { ok: false, message: `Servidor retornou HTTP ${res.status}.` };
        }
      }

      this.db.updateBackupRecord(backupId, { cloudStatus: 'synced', cloudKey });
      this.db.logActivity('cloud_upload', rec.targetName, cloudKey);
      return { ok: true, message: `Backup enviado para a nuvem (${cloudKey})!` };
    } catch (err) {
      return {
        ok: false,
        message: `Falha no upload: ${err instanceof Error ? err.message : 'erro desconhecido'}`,
      };
    }
  }

  public async listCloudBackups(): Promise<{ ok: boolean; items: CloudBackupItem[]; error?: string }> {
    const config = this.db.getState().settings.cloudSync;
    if (!config.enabled || (config.provider !== 's3' && config.provider !== 'r2')) {
      return {
        ok: false,
        items: [],
        error: 'Listagem remota disponível para buckets S3 e Cloudflare R2 configurados.',
      };
    }

    try {
      const client = createS3Client(config);
      const res = await client.send(
        new ListObjectsV2Command({
          Bucket: config.bucket.trim(),
          Prefix: 'orbit-backups/',
        })
      );

      const items: CloudBackupItem[] = (res.Contents || [])
        .filter((obj) => obj.Key && (obj.Key.endsWith('.orbit.zip') || obj.Key.endsWith('.orbit.enc')))
        .map((obj) => ({
          key: obj.Key!,
          fileName: path.basename(obj.Key!),
          sizeBytes: obj.Size || 0,
          lastModified: obj.LastModified ? obj.LastModified.toISOString() : new Date().toISOString(),
        }))
        .sort((a, b) => b.lastModified.localeCompare(a.lastModified));

      return { ok: true, items };
    } catch (err) {
      return {
        ok: false,
        items: [],
        error: err instanceof Error ? err.message : 'Erro ao listar backups na nuvem.',
      };
    }
  }

  public async downloadCloudBackup(
    cloudKey: string,
    targetProjectId: string
  ): Promise<{ ok: boolean; profile?: BrowserProfile; error?: string }> {
    const config = this.db.getState().settings.cloudSync;
    if (!config.enabled || (config.provider !== 's3' && config.provider !== 'r2')) {
      return { ok: false, error: 'Nuvem S3/R2 não configurada.' };
    }

    try {
      const client = createS3Client(config);
      const res = await client.send(
        new GetObjectCommand({
          Bucket: config.bucket.trim(),
          Key: cloudKey,
        })
      );

      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return { ok: false, error: 'Arquivo vazio na nuvem.' };

      const localPath = path.join(this.db.getBackupsDir(), path.basename(cloudKey));
      fs.writeFileSync(localPath, Buffer.from(bytes));

      const restored = this.importProfileFromZip(localPath, targetProjectId);
      if (restored.ok && restored.profile) {
        this.db.logActivity('cloud_download', restored.profile.name, cloudKey);
      }
      return restored;
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao baixar backup da nuvem.',
      };
    }
  }
}
