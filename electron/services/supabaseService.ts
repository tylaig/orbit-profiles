import fs from 'fs';
import os from 'os';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { BrowserProfile, Project, SavedProxy } from '../../src/types/orbit';
import { DatabaseService } from './database';
import { BackupManager } from './backupManager';

export class SupabaseService {
  private db: DatabaseService;
  private backupManager: BackupManager;
  private client: SupabaseClient | null = null;
  private machineName = os.hostname();

  constructor(db: DatabaseService, backupManager: BackupManager) {
    this.db = db;
    this.backupManager = backupManager;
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
        }
      } catch {
        // Session expired — user will sign in again
      }
    }
  }

  private getClient(): SupabaseClient | null {
    if (this.client) return this.client;
    const supa = this.db.getState().settings.supabase;
    if (supa?.url && supa?.anonKey) {
      this.client = createClient(supa.url, supa.anonKey, {
        auth: { persistSession: false, autoRefreshToken: true },
      });
    }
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

    // Fallback: create workspace if trigger didn't run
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

    // Trigger immediate bidirectional sync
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

    try {
      // 1. Push local projects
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

      // 2. Push local proxies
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

      // 3. Push local profiles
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
          credentials: prof.credentials || [],
          last_launched_at: prof.lastLaunchedAt || null,
          created_at: prof.createdAt,
          updated_at: prof.updatedAt,
        });
      }

      // 4. Pull remote projects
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

      // 5. Pull remote proxies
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

      // 6. Pull remote profiles (including Live Session Lock & Latest Backup path)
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
          credentials: Array.isArray(rpr.credentials) ? rpr.credentials : [],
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

      this.db.updateSettings({
        supabase: { ...supa, lastSyncedAt: new Date().toISOString() },
      });

      return {
        ok: true,
        message: `Sincronizado com Supabase (${(remoteProjects || []).length} projetos, ${(remoteProfiles || []).length} perfis).`,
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

  public async uploadBackupToSupabase(backupId: string): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId || !supa.userId) {
      return { ok: false, message: 'Faça login no Supabase para enviar backups.' };
    }

    const rec = this.db.getBackupRecord(backupId);
    if (!rec || !fs.existsSync(rec.filePath)) {
      return { ok: false, message: 'Arquivo de backup local não encontrado.' };
    }

    const storagePath = `${supa.workspaceId}/${rec.fileName}`;
    const fileBuf = fs.readFileSync(rec.filePath);

    const { error } = await client.storage
      .from('orbit-backups')
      .upload(storagePath, fileBuf, { contentType: 'application/octet-stream', upsert: true });

    if (error) {
      return { ok: false, message: `Erro no Supabase Storage: ${error.message}` };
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

    if (rec.kind === 'profile') {
      await client
        .from('orbit_profiles')
        .update({
          latest_backup_path: storagePath,
          latest_backup_encrypted: Boolean(rec.encrypted),
          latest_backup_at: new Date().toISOString(),
        })
        .eq('id', rec.targetId);
    }

    this.db.updateBackupRecord(backupId, { cloudStatus: 'synced', cloudKey: storagePath });
    this.db.logActivity('cloud_upload', rec.targetName, `Supabase Storage (${rec.fileName})`);
    return { ok: true, message: 'Backup enviado para o Supabase Storage!' };
  }

  public async pullProfileSessionFromSupabase(profileId: string): Promise<{ ok: boolean; message: string }> {
    const client = this.getClient();
    const supa = this.db.getState().settings.supabase;
    if (!client || !supa?.workspaceId) {
      return { ok: false, message: 'Faça login no Supabase primeiro.' };
    }

    const { data: remoteProf } = await client
      .from('orbit_profiles')
      .select('latest_backup_path, project_id, name')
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

    const res = this.backupManager.importProfileFromZip(localFile, remoteProf.project_id);
    if (!res.ok) return { ok: false, message: res.error || 'Falha ao restaurar sessão.' };

    return { ok: true, message: `Sessão de "${remoteProf.name}" baixada do Supabase!` };
  }
}
