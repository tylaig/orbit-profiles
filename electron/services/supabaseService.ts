import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  BrowserProfile,
  ProfileCredential,
  Project,
  SavedProxy,
  WorkspaceInvite,
  WorkspaceMember,
} from '../../src/types/orbit';
import { DatabaseService } from './database';
import { BackupManager } from './backupManager';

const CRED_ENC_MARKER = '__orbit_enc_v1__';

function encryptCredentialsPayload(creds: ProfileCredential[], password: string): unknown {
  if (!password || creds.length === 0) return creds;
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(creds), 'utf-8');
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    [CRED_ENC_MARKER]: true,
    payload: Buffer.concat([salt, iv, tag, enc]).toString('base64'),
  };
}

function decryptCredentialsPayload(raw: unknown, password: string): ProfileCredential[] {
  if (Array.isArray(raw)) return raw as ProfileCredential[];
  if (
    raw &&
    typeof raw === 'object' &&
    (raw as Record<string, unknown>)[CRED_ENC_MARKER] === true &&
    typeof (raw as Record<string, unknown>).payload === 'string'
  ) {
    if (!password) return [];
    try {
      const buf = Buffer.from((raw as { payload: string }).payload, 'base64');
      const salt = buf.subarray(0, 16);
      const iv = buf.subarray(16, 28);
      const tag = buf.subarray(28, 44);
      const ciphertext = buf.subarray(44);
      const key = crypto.scryptSync(password, salt, 32);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf-8');
      const parsed = JSON.parse(plain);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export class SupabaseService {
  private db: DatabaseService;
  private backupManager: BackupManager;
  private client: SupabaseClient | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private onRealtimeChange?: () => void;
  private machineName = os.hostname();

  constructor(db: DatabaseService, backupManager: BackupManager, onRealtimeChange?: () => void) {
    this.db = db;
    this.backupManager = backupManager;
    this.onRealtimeChange = onRealtimeChange;
    this.initFromSavedSettings().catch(() => {});
  }

  private async initFromSavedSettings(): Promise<void> {
    const supa = this.db.getState().settings.supabase;
    const url = supa?.url || process.env.ORBIT_SUPABASE_URL || 'https://ouzohiiulrusrcegwvla.supabase.co';
    const anonKey =
      supa?.anonKey ||
      process.env.ORBIT_SUPABASE_ANON_KEY ||
      'sb_publishable_k6fNUo0OGu2IXJ2eBH3GHA_GhpB0xnk';
    if (!url || !anonKey) return;

    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: true },
    });

    if (supa?.accessToken && supa?.refreshToken) {
      try {
        const { data } = await this.client.auth.setSession({
          access_token: supa.accessToken,
          refresh_token: supa.refreshToken,
        });
        if (data.session) {
          this.db.updateSettings({
            supabase: {
              ...supa,
              accessToken: data.session.access_token,
              refreshToken: data.session.refresh_token,
              userId: data.session.user.id,
              userEmail: data.session.user.email || supa.userEmail,
            },
          });
          if (supa.workspaceId) {
            this.subscribeRealtime(supa.workspaceId);
          }
        }
      } catch {
        // Session expired — user will sign in again
      }
    }
  }

  private subscribeRealtime(workspaceId: string): void {
    const client = this.getClient();
    if (!client) return;
    if (this.realtimeChannel) {
      client.removeChannel(this.realtimeChannel).catch(() => {});
      this.realtimeChannel = null;
    }

    this.realtimeChannel = client
      .channel(`orbit-ws-${workspaceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orbit_profiles',
          filter: `workspace_id=eq.${workspaceId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Record<string, unknown> | null;
            if (oldRow && typeof oldRow.id === 'string') {
              this.db.deleteProfile(oldRow.id);
              this.onRealtimeChange?.();
            }
            return;
          }
          const row = payload.new as Record<string, unknown> | null;
          if (row && typeof row.id === 'string') {
            const encPwd = this.db.getState().settings.cloudSync.encryptionPassword?.trim() || '';
            const mapped: BrowserProfile = {
              id: row.id,
              projectId: String(row.project_id || ''),
              name: String(row.name || 'Perfil'),
              accountEmail: String(row.account_email || ''),
              color: String(row.color || '#1A73E8'),
              tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
              notes: String(row.notes || ''),
              startupUrls: Array.isArray(row.startup_urls) ? (row.startup_urls as string[]) : [],
              proxyMode: (row.proxy_mode as BrowserProfile['proxyMode']) || 'none',
              savedProxyId: (row.saved_proxy_id as string) || undefined,
              proxy: (row.proxy_config as BrowserProfile['proxy']) || { type: 'none', host: '', port: '' },
              userAgent: String(row.user_agent || ''),
              language: String(row.language || 'pt-BR'),
              timezone: String(row.timezone || 'America/Sao_Paulo'),
              windowSize: String(row.window_size || '1440,900'),
              webrtcProtection: Boolean(row.webrtc_protection),
              credentials: decryptCredentialsPayload(row.credentials, encPwd),
              activeLockEmail: (row.active_lock_email as string) || null,
              activeLockMachine: (row.active_lock_machine as string) || null,
              activeLockAt: (row.active_lock_at as string) || null,
              latestCloudBackupPath: (row.latest_backup_path as string) || null,
              lastLaunchedAt: (row.last_launched_at as string) || undefined,
              lastBackupAt: (row.latest_backup_at as string) || undefined,
              createdAt: String(row.created_at || new Date().toISOString()),
              updatedAt: String(row.updated_at || new Date().toISOString()),
            };
            this.db.upsertProfileFromCloud(mapped);
            this.onRealtimeChange?.();
          }
        }
      )
      .subscribe();
  }

  private getClient(): SupabaseClient {
    if (this.client) return this.client;
    const supa = this.db.getState().settings.supabase;
    const url = supa?.url || process.env.ORBIT_SUPABASE_URL || 'https://ouzohiiulrusrcegwvla.supabase.co';
    const anonKey =
      supa?.anonKey ||
      process.env.ORBIT_SUPABASE_ANON_KEY ||
      'sb_publishable_k6fNUo0OGu2IXJ2eBH3GHA_GhpB0xnk';
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: true },
    });
    return this.client;
  }

  public isAuthenticated(): boolean {
    const supa = this.db.getState().settings.supabase;
    return Boolean(this.getClient() && supa?.userId && supa?.workspaceId);
  }

  public async configure(
    url: string,
    anonKey: string,
    autoSyncOnLaunch = true
  ): Promise<{ ok: boolean; message: string }> {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();
    if (!cleanUrl || !cleanKey) {
      return { ok: false, message: 'Informe a URL do projeto e a Anon Key do Supabase.' };
    }

    try {
      new URL(cleanUrl);
    } catch {
      return { ok: false, message: 'URL do Supabase inválida.' };
    }

    this.client = createClient(cleanUrl, cleanKey, {
      auth: { persistSession: false, autoRefreshToken: true },
    });

    const existing = this.db.getState().settings.supabase;
    this.db.updateSettings({
      supabase: {
        ...existing,
        url: cleanUrl,
        anonKey: cleanKey,
        autoSyncOnLaunch,
      },
    });

    return { ok: true, message: 'Supabase conectado! Agora faça login ou crie sua conta.' };
  }

  private async ensureWorkspace(userId: string, userEmail: string): Promise<{ id: string; name: string }> {
    const client = this.getClient()!;
    const { data: memberships } = await client
      .from('orbit_workspace_members')
      .select('workspace_id, orbit_workspaces(id, name)')
      .eq('user_id', userId)
      .limit(1);

    if (memberships && memberships.length > 0) {
      const ws = (memberships[0] as unknown as { orbit_workspaces: { id: string; name: string } })
        .orbit_workspaces;
      if (ws?.id) return ws;
    }

    const wsId = 'ws_' + Math.random().toString(36).slice(2, 12);
    const wsName = `${userEmail.split('@')[0]} — Workspace`;
    await client.from('orbit_workspaces').insert({ id: wsId, name: wsName, owner_id: userId });
    await client
      .from('orbit_workspace_members')
      .insert({ workspace_id: wsId, user_id: userId, user_email: userEmail, role: 'owner' });

    return { id: wsId, name: wsName };
  }

  public async signIn(
    email: string,
    password: string
  ): Promise<{ ok: boolean; email?: string; workspaceName?: string; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'Configure a URL e Anon Key do Supabase primeiro.' };

    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.session || !data.user) {
      return { ok: false, error: error?.message || 'Credenciais inválidas.' };
    }

    const ws = await this.ensureWorkspace(data.user.id, data.user.email || email);
    const current = this.db.getState().settings.supabase!;
    this.db.updateSettings({
      supabase: {
        ...current,
        userId: data.user.id,
        userEmail: data.user.email || email,
        workspaceId: ws.id,
        workspaceName: ws.name,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      },
    });

    this.subscribeRealtime(ws.id);
    await this.syncNow().catch(() => {});

    return { ok: true, email: data.user.email || email, workspaceName: ws.name };
  }

  public async signUp(
    email: string,
    password: string,
    fullName: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'Configure a URL e Anon Key do Supabase primeiro.' };

    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() || email.split('@')[0] } },
    });

    if (error) return { ok: false, error: error.message };

    if (data.session && data.user) {
      const ws = await this.ensureWorkspace(data.user.id, data.user.email || email);
      const current = this.db.getState().settings.supabase!;
      this.db.updateSettings({
        supabase: {
          ...current,
          userId: data.user.id,
          userEmail: data.user.email || email,
          workspaceId: ws.id,
          workspaceName: ws.name,
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        },
      });
      this.subscribeRealtime(ws.id);
      await this.syncNow().catch(() => {});
      return { ok: true, message: 'Conta criada e conectada ao Supabase!' };
    }

    return {
      ok: true,
      message: 'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.',
    };
  }

  public async signOut(): Promise<{ ok: boolean }> {
    const client = this.getClient();
    if (client) {
      if (this.realtimeChannel) {
        await client.removeChannel(this.realtimeChannel).catch(() => {});
        this.realtimeChannel = null;
      }
      await client.auth.signOut().catch(() => {});
    }
    const current = this.db.getState().settings.supabase;
    if (current) {
      this.db.updateSettings({
        supabase: {
          ...current,
          userId: undefined,
          userEmail: undefined,
          workspaceId: undefined,
          workspaceName: undefined,
          accessToken: undefined,
          refreshToken: undefined,
        },
      });
    }
    return { ok: true };
  }

  public async syncNow(): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) {
      return { ok: false, message: 'Faça login no Supabase para sincronizar.' };
    }

    const wsId = supa.workspaceId;
    const state = this.db.getState();
    const encPwd = state.settings.cloudSync.encryptionPassword?.trim() || '';

    try {
      for (const proj of state.projects) {
        await client.from('orbit_projects').upsert({
          id: proj.id,
          workspace_id: wsId,
          name: proj.name,
          description: proj.description,
          color: proj.color,
          icon: proj.icon,
          extension_paths: proj.extensionPaths || [],
          created_at: proj.createdAt,
          updated_at: proj.updatedAt,
        });
      }

      for (const prx of state.proxies) {
        await client.from('orbit_proxies').upsert({
          id: prx.id,
          workspace_id: wsId,
          name: prx.name,
          type: prx.type,
          host: prx.host,
          port: prx.port,
          username: prx.username || null,
          password: prx.password || null,
          country: prx.country || null,
          city: prx.city || null,
          public_ip: prx.publicIp || null,
          timezone: prx.timezone || null,
          latency_ms: prx.latencyMs ?? null,
          last_status: prx.lastStatus || 'unknown',
          last_tested_at: prx.lastTestedAt || null,
          created_at: prx.createdAt,
        });
      }

      for (const prof of state.profiles) {
        await client.from('orbit_profiles').upsert({
          id: prof.id,
          workspace_id: wsId,
          project_id: prof.projectId,
          name: prof.name,
          account_email: prof.accountEmail || '',
          color: prof.color,
          tags: prof.tags || [],
          notes: prof.notes || '',
          startup_urls: prof.startupUrls || [],
          proxy_mode: prof.proxyMode,
          saved_proxy_id: prof.savedProxyId || null,
          proxy_config: prof.proxy || {},
          user_agent: prof.userAgent || '',
          language: prof.language || 'pt-BR',
          timezone: prof.timezone || 'America/Sao_Paulo',
          window_size: prof.windowSize || '1440,900',
          webrtc_protection: Boolean(prof.webrtcProtection),
          credentials: encryptCredentialsPayload(prof.credentials || [], encPwd),
          last_launched_at: prof.lastLaunchedAt || null,
          created_at: prof.createdAt,
          updated_at: prof.updatedAt,
        });
      }

      const { data: remoteProjects } = await client
        .from('orbit_projects')
        .select('*')
        .eq('workspace_id', wsId);

      for (const rp of remoteProjects || []) {
        const mapped: Project = {
          id: rp.id,
          name: rp.name,
          description: rp.description || '',
          color: rp.color || '#1A73E8',
          icon: rp.icon || 'folder',
          extensionPaths: Array.isArray(rp.extension_paths) ? rp.extension_paths : [],
          createdAt: rp.created_at,
          updatedAt: rp.updated_at,
        };
        this.db.upsertProjectFromCloud(mapped);
      }

      const { data: remoteProxies } = await client
        .from('orbit_proxies')
        .select('*')
        .eq('workspace_id', wsId);

      for (const rx of remoteProxies || []) {
        const mapped: SavedProxy = {
          id: rx.id,
          name: rx.name,
          type: rx.type,
          host: rx.host,
          port: rx.port,
          username: rx.username || undefined,
          password: rx.password || undefined,
          country: rx.country || undefined,
          city: rx.city || undefined,
          publicIp: rx.public_ip || undefined,
          timezone: rx.timezone || undefined,
          latencyMs: rx.latency_ms ?? undefined,
          lastStatus: rx.last_status || 'unknown',
          lastTestedAt: rx.last_tested_at || undefined,
          createdAt: rx.created_at,
        };
        this.db.upsertProxyFromCloud(mapped);
      }

      const { data: remoteProfiles } = await client
        .from('orbit_profiles')
        .select('*')
        .eq('workspace_id', wsId);

      for (const rpr of remoteProfiles || []) {
        const mapped: BrowserProfile = {
          id: rpr.id,
          projectId: rpr.project_id,
          name: rpr.name,
          accountEmail: rpr.account_email || '',
          color: rpr.color || '#1A73E8',
          tags: Array.isArray(rpr.tags) ? rpr.tags : [],
          notes: rpr.notes || '',
          startupUrls: Array.isArray(rpr.startup_urls) ? rpr.startup_urls : [],
          proxyMode: rpr.proxy_mode || 'none',
          savedProxyId: rpr.saved_proxy_id || undefined,
          proxy: rpr.proxy_config || { type: 'none', host: '', port: '' },
          userAgent: rpr.user_agent || '',
          language: rpr.language || 'pt-BR',
          timezone: rpr.timezone || 'America/Sao_Paulo',
          windowSize: rpr.window_size || '1440,900',
          webrtcProtection: Boolean(rpr.webrtc_protection),
          credentials: decryptCredentialsPayload(rpr.credentials, encPwd),
          activeLockEmail: rpr.active_lock_email,
          activeLockMachine: rpr.active_lock_machine,
          activeLockAt: rpr.active_lock_at,
          latestCloudBackupPath: rpr.latest_backup_path,
          lastLaunchedAt: rpr.last_launched_at || undefined,
          lastBackupAt: rpr.latest_backup_at || undefined,
          createdAt: rpr.created_at,
          updatedAt: rpr.updated_at,
        };
        this.db.upsertProfileFromCloud(mapped);
      }

      let userRole: 'owner' | 'admin' | 'member' | 'starter' | undefined = supa.userRole;
      try {
        if (supa.userId) {
          const { data: mem } = await client
            .from('orbit_workspace_members')
            .select('role')
            .eq('workspace_id', wsId)
            .eq('user_id', supa.userId)
            .single();
          if (mem?.role) {
            userRole = mem.role as 'owner' | 'admin' | 'member' | 'starter';
          }
        }
      } catch {
        // keep cached role
      }

      this.db.updateSettings({
        supabase: { ...supa, userRole, lastSyncedAt: new Date().toISOString() },
      });

      return {
        ok: true,
        message: `Sincronizado (${(remoteProjects || []).length} projetos, ${(remoteProfiles || []).length} perfis).`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `Erro ao sincronizar: ${err instanceof Error ? err.message : 'falha de rede'}`,
      };
    }
  }

  public async acquireProfileLock(profileId: string): Promise<{ ok: boolean; warning?: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId || !supa.userId) return { ok: true };

    try {
      const { data } = await client
        .from('orbit_profiles')
        .select('active_lock_email, active_lock_machine, active_lock_at')
        .eq('id', profileId)
        .single();

      if (data?.active_lock_email && data.active_lock_machine !== this.machineName) {
        const lockAgeMin = data.active_lock_at
          ? (Date.now() - new Date(data.active_lock_at).getTime()) / 60000
          : 999;
        if (lockAgeMin < 180) {
          return {
            ok: false,
            warning: `Este perfil já está em uso por ${data.active_lock_email} (${data.active_lock_machine}). Feche na outra máquina antes de abrir.`,
          };
        }
      }

      await client
        .from('orbit_profiles')
        .update({
          active_lock_user_id: supa.userId,
          active_lock_email: supa.userEmail,
          active_lock_machine: this.machineName,
          active_lock_at: new Date().toISOString(),
        })
        .eq('id', profileId);

      return { ok: true };
    } catch {
      return { ok: true };
    }
  }

  public async releaseProfileLock(profileId: string): Promise<void> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) return;

    await client
      .from('orbit_profiles')
      .update({
        active_lock_user_id: null,
        active_lock_email: null,
        active_lock_machine: null,
        active_lock_at: null,
      })
      .eq('id', profileId);
  }

  public async deleteProfileFromCloud(profileId: string): Promise<void> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) return;
    await client
      .from('orbit_profiles')
      .delete()
      .eq('id', profileId)
      .eq('workspace_id', supa.workspaceId);
  }

  public async deleteProjectFromCloud(projectId: string): Promise<void> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) return;
    await client
      .from('orbit_projects')
      .delete()
      .eq('id', projectId)
      .eq('workspace_id', supa.workspaceId);
  }

  public async deleteProxyFromCloud(proxyId: string): Promise<void> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) return;
    await client
      .from('orbit_proxies')
      .delete()
      .eq('id', proxyId)
      .eq('workspace_id', supa.workspaceId);
  }

  public async uploadBackupToSupabase(backupId: string): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId || !supa.userId) {
      return { ok: false, message: 'Faça login no Orbit Cloud para enviar backups.' };
    }

    const rec = this.db.getBackupRecord(backupId);
    if (!rec || !fs.existsSync(rec.filePath)) {
      return { ok: false, message: 'Arquivo de backup local não encontrado.' };
    }

    const storagePath = `${supa.workspaceId}/${rec.fileName}`;
    const fileBuf = fs.readFileSync(rec.filePath);
    const maxBytes = 48 * 1024 * 1024;
    if (fileBuf.length > maxBytes) {
      const sizeMb = (fileBuf.length / (1024 * 1024)).toFixed(1);
      return {
        ok: false,
        message: `Backup muito grande para a nuvem (${sizeMb} MB, limite 48 MB). Clique em "Limpar Cache" no perfil e gere um novo backup leve.`,
      };
    }

    const { error } = await client.storage
      .from('orbit-backups')
      .upload(storagePath, fileBuf, { contentType: 'application/octet-stream', upsert: true });

    if (error) {
      return { ok: false, message: `Erro ao enviar para o Orbit Cloud: ${error.message}` };
    }

    await client.from('orbit_backups').upsert({
      id: rec.id,
      workspace_id: supa.workspaceId,
      profile_id: rec.kind === 'profile' ? rec.targetId : null,
      project_id: rec.kind === 'project' ? rec.targetId : null,
      kind: rec.kind,
      target_name: rec.targetName,
      storage_path: storagePath,
      file_name: rec.fileName,
      size_bytes: rec.sizeBytes,
      encrypted: Boolean(rec.encrypted),
      uploaded_by: supa.userId,
    });

    const uploadedAt = new Date().toISOString();
    if (rec.kind === 'profile') {
      await client
        .from('orbit_profiles')
        .update({
          latest_backup_path: storagePath,
          latest_backup_encrypted: Boolean(rec.encrypted),
          latest_backup_at: uploadedAt,
        })
        .eq('id', rec.targetId);
      this.writeSyncMarker(rec.targetId, uploadedAt);
      this.db.updateProfile(rec.targetId, {
        latestCloudBackupPath: storagePath,
        lastBackupAt: uploadedAt,
      });
    }

    this.db.updateBackupRecord(backupId, { cloudStatus: 'synced', cloudKey: storagePath });
    this.db.logActivity('cloud_upload', rec.targetName, `Supabase Storage (${rec.fileName})`);
    return { ok: true, message: 'Backup enviado para o Supabase Storage!' };
  }

  private getSyncMarkerPath(profileId: string): string {
    return path.join(this.db.getProfileDataDir(profileId), '.orbit-last-sync.json');
  }

  private readSyncMarkerMs(profileId: string): number {
    try {
      const markerPath = this.getSyncMarkerPath(profileId);
      if (!fs.existsSync(markerPath)) return 0;
      const raw = JSON.parse(fs.readFileSync(markerPath, 'utf-8')) as { syncedAt?: string };
      const ms = raw?.syncedAt ? Date.parse(raw.syncedAt) : 0;
      return Number.isFinite(ms) ? ms : 0;
    } catch {
      return 0;
    }
  }

  private writeSyncMarker(profileId: string, isoTimestamp: string): void {
    try {
      const dir = this.db.getProfileDataDir(profileId);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        this.getSyncMarkerPath(profileId),
        JSON.stringify({ syncedAt: isoTimestamp }),
        'utf-8'
      );
    } catch {
      // ignore marker write errors
    }
  }

  public async pullIfCloudNewer(
    profileId: string
  ): Promise<{ pulled: boolean; message?: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) return { pulled: false };

    try {
      const { data: remoteProf } = await client
        .from('orbit_profiles')
        .select('latest_backup_path, latest_backup_at, name')
        .eq('id', profileId)
        .single();

      if (!remoteProf?.latest_backup_path) return { pulled: false };

      const localDir = this.db.getProfileDataDir(profileId);
      const defaultDir = path.join(localDir, 'Default');
      const hasLocalDefault = fs.existsSync(defaultDir);

      if (!hasLocalDefault) {
        const res = await this.pullProfileSessionFromSupabase(profileId, true);
        if (res.ok) {
          this.db.logActivity(
            'cloud_download',
            remoteProf.name || profileId,
            'Sessão baixada automaticamente do Orbit Cloud ao abrir.'
          );
        }
        return { pulled: res.ok, message: res.message };
      }

      if (!remoteProf.latest_backup_at) return { pulled: false };
      const remoteMs = Date.parse(remoteProf.latest_backup_at);
      if (!Number.isFinite(remoteMs)) return { pulled: false };

      const markerMs = this.readSyncMarkerMs(profileId);
      const localProf = this.db.getProfile(profileId);
      const profBackupMs = localProf?.lastBackupAt ? Date.parse(localProf.lastBackupAt) : 0;

      let localMs: number;
      if (markerMs > 0) {
        localMs = Math.max(markerMs, Number.isFinite(profBackupMs) ? profBackupMs : 0);
      } else {
        const profLaunchMs = localProf?.lastLaunchedAt ? Date.parse(localProf.lastLaunchedAt) : 0;
        let defaultMtimeMs = 0;
        try {
          defaultMtimeMs = fs.statSync(defaultDir).mtimeMs;
        } catch {
          defaultMtimeMs = 0;
        }
        localMs = Math.max(
          Number.isFinite(profBackupMs) ? profBackupMs : 0,
          Number.isFinite(profLaunchMs) ? profLaunchMs : 0,
          defaultMtimeMs
        );
      }

      if (remoteMs > localMs + 5000) {
        const res = await this.pullProfileSessionFromSupabase(profileId, true);
        if (res.ok) {
          this.db.logActivity(
            'cloud_download',
            remoteProf.name || profileId,
            'Sessão mais recente sincronizada automaticamente do Orbit Cloud ao abrir.'
          );
        }
        return { pulled: res.ok, message: res.message };
      }

      return { pulled: false };
    } catch {
      return { pulled: false };
    }
  }

  public async pullProfileSessionFromSupabase(
    profileId: string,
    inPlace = false
  ): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) {
      return { ok: false, message: 'Faça login no Supabase primeiro.' };
    }

    const { data: remoteProf } = await client
      .from('orbit_profiles')
      .select('latest_backup_path, latest_backup_at, project_id, name')
      .eq('id', profileId)
      .single();

    if (!remoteProf?.latest_backup_path) {
      return { ok: false, message: 'Nenhum backup em nuvem encontrado para este perfil.' };
    }

    const { data: blob, error } = await client.storage
      .from('orbit-backups')
      .download(remoteProf.latest_backup_path);

    if (error || !blob) {
      return { ok: false, message: `Erro ao baixar sessão: ${error?.message || 'arquivo vazio'}` };
    }

    const buf = Buffer.from(await blob.arrayBuffer());
    const localFile = path.join(this.db.getBackupsDir(), path.basename(remoteProf.latest_backup_path));
    fs.writeFileSync(localFile, buf);

    if (inPlace) {
      // Unpack directly into existing profile's isolated directory (Zero-Friction Cross-Device Sync)
      const destDir = this.db.getProfileDataDir(profileId);
      const ok = this.backupManager.unpackBackupIntoDirectory(localFile, destDir);
      if (!ok.ok) return { ok: false, message: ok.error || 'Falha ao extrair sessão.' };
      const syncedAt = remoteProf.latest_backup_at || new Date().toISOString();
      this.writeSyncMarker(profileId, syncedAt);
      this.db.updateProfile(profileId, {
        latestCloudBackupPath: remoteProf.latest_backup_path,
        lastBackupAt: syncedAt,
      });
      return { ok: true, message: `Sessão atualizada do Orbit Cloud para "${remoteProf.name}"!` };
    }

    const res = this.backupManager.importProfileFromZip(localFile, remoteProf.project_id);
    if (!res.ok) return { ok: false, message: res.error || 'Falha ao restaurar sessão.' };
    return { ok: true, message: `Sessão de "${remoteProf.name}" baixada do Supabase!` };
  }

  // Team & RBAC Management
  public async listTeamMembers(): Promise<{
    ok: boolean;
    members: WorkspaceMember[];
    invites: WorkspaceInvite[];
    error?: string;
  }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) {
      return { ok: false, members: [], invites: [], error: 'Faça login no Supabase para gerenciar a equipe.' };
    }

    const [{ data: mems, error: memErr }, { data: invs }] = await Promise.all([
      client
        .from('orbit_workspace_members')
        .select('*')
        .eq('workspace_id', supa.workspaceId)
        .order('created_at', { ascending: true }),
      client
        .from('orbit_workspace_invites')
        .select('*')
        .eq('workspace_id', supa.workspaceId)
        .order('created_at', { ascending: false }),
    ]);

    if (memErr) return { ok: false, members: [], invites: [], error: memErr.message };

    const members: WorkspaceMember[] = (mems || []).map((m) => ({
      id: m.id,
      workspaceId: m.workspace_id,
      userId: m.user_id,
      userEmail: m.user_email || '',
      role: m.role,
      allowedProjectIds: m.allowed_project_ids || null,
      createdAt: m.created_at,
    }));

    const invites: WorkspaceInvite[] = (invs || []).map((i) => ({
      id: i.id,
      workspaceId: i.workspace_id,
      email: i.email,
      role: i.role,
      allowedProjectIds: i.allowed_project_ids || null,
      createdAt: i.created_at,
    }));

    return { ok: true, members, invites };
  }

  public async inviteTeamMember(
    email: string,
    role: 'admin' | 'member' | 'starter',
    allowedProjectIds: string[] | null
  ): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId || !supa.userId) {
      return { ok: false, message: 'Faça login no Supabase primeiro.' };
    }

    const { error } = await client.from('orbit_workspace_invites').upsert(
      {
        workspace_id: supa.workspaceId,
        email: email.trim().toLowerCase(),
        role,
        allowed_project_ids: allowedProjectIds && allowedProjectIds.length > 0 ? allowedProjectIds : null,
        invited_by: supa.userId,
      },
      { onConflict: 'workspace_id,email' }
    );

    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      message: `Convite criado para ${email.trim()}. Assim que a pessoa criar conta no Orbit Profiles, entrará automaticamente neste workspace!`,
    };
  }

  public async removeTeamMember(memberId: string): Promise<{ ok: boolean; message?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, message: 'Supabase desconectado.' };
    const { error } = await client.from('orbit_workspace_members').delete().eq('id', memberId);
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  public async revokeTeamInvite(inviteId: string): Promise<{ ok: boolean }> {
    const client = this.getClient();
    if (!client) return { ok: false };
    await client.from('orbit_workspace_invites').delete().eq('id', inviteId);
    return { ok: true };
  }
}
