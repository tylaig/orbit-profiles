-- ============================================================================
-- Orbit Profiles v3.0 — Supabase Cloud Schema, RLS & Storage Migration
-- Idempotent migration ready for Supabase Postgres (PostgreSQL 15+)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Workspaces (Empresas / Equipes)
CREATE TABLE IF NOT EXISTS public.orbit_workspaces (
  id TEXT PRIMARY KEY DEFAULT ('ws_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Workspace Members & Permissions (RBAC)
CREATE TABLE IF NOT EXISTS public.orbit_workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  allowed_project_ids TEXT[] DEFAULT NULL, -- NULL = acesso a todos os projetos do workspace
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

-- 3. Projects
CREATE TABLE IF NOT EXISTS public.orbit_projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#1A73E8',
  icon TEXT NOT NULL DEFAULT 'folder',
  extension_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Saved Proxies
CREATE TABLE IF NOT EXISTS public.orbit_proxies (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('http', 'https', 'socks5')),
  host TEXT NOT NULL,
  port INTEGER NOT NULL,
  username TEXT,
  password TEXT,
  country TEXT,
  city TEXT,
  public_ip TEXT,
  timezone TEXT,
  latency_ms INTEGER,
  last_status TEXT DEFAULT 'unknown',
  last_tested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Browser Profiles (with Live Session Lock & Latest Cloud Snapshot)
CREATE TABLE IF NOT EXISTS public.orbit_profiles (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.orbit_projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_email TEXT DEFAULT '',
  color TEXT NOT NULL DEFAULT '#1A73E8',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  startup_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  proxy_mode TEXT NOT NULL DEFAULT 'none' CHECK (proxy_mode IN ('none', 'saved', 'custom')),
  saved_proxy_id TEXT,
  proxy_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  user_agent TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'pt-BR',
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  window_size TEXT NOT NULL DEFAULT '1440,900',
  webrtc_protection BOOLEAN NOT NULL DEFAULT true,
  credentials JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Live Session Lock (evita conflito de cookies/sessão em equipe)
  active_lock_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  active_lock_email TEXT,
  active_lock_machine TEXT,
  active_lock_at TIMESTAMPTZ,
  -- Cloud Backup Snapshot (Supabase Storage)
  latest_backup_path TEXT,
  latest_backup_encrypted BOOLEAN DEFAULT false,
  latest_backup_at TIMESTAMPTZ,
  last_launched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Cloud Backups History
CREATE TABLE IF NOT EXISTS public.orbit_backups (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  profile_id TEXT REFERENCES public.orbit_profiles(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES public.orbit_projects(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('profile', 'project')),
  target_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  encrypted BOOLEAN NOT NULL DEFAULT false,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Centralized Activity Audit Logs
CREATE TABLE IF NOT EXISTS public.orbit_activity_logs (
  id TEXT PRIMARY KEY DEFAULT ('log_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  machine_name TEXT,
  action TEXT NOT NULL,
  target_name TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_orbit_members_user ON public.orbit_workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_orbit_projects_ws ON public.orbit_projects(workspace_id);
CREATE INDEX IF NOT EXISTS idx_orbit_profiles_ws ON public.orbit_profiles(workspace_id);
CREATE INDEX IF NOT EXISTS idx_orbit_profiles_proj ON public.orbit_profiles(project_id);
CREATE INDEX IF NOT EXISTS idx_orbit_backups_ws ON public.orbit_backups(workspace_id);
CREATE INDEX IF NOT EXISTS idx_orbit_logs_ws ON public.orbit_activity_logs(workspace_id, created_at DESC);

-- Helper function: checks if current authenticated user is a member of workspace
CREATE OR REPLACE FUNCTION public.orbit_is_workspace_member(ws_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orbit_workspace_members m
    WHERE m.workspace_id = ws_id
      AND m.user_id = auth.uid()
  );
$$;

-- Trigger: automatically create default workspace when a new user signs up
CREATE OR REPLACE FUNCTION public.orbit_handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_ws_id TEXT;
BEGIN
  new_ws_id := 'ws_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  INSERT INTO public.orbit_workspaces (id, name, owner_id)
  VALUES (
    new_ws_id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)) || ' — Workspace',
    NEW.id
  );
  INSERT INTO public.orbit_workspace_members (workspace_id, user_id, user_email, role)
  VALUES (new_ws_id, NEW.id, NEW.email, 'owner');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_orbit ON auth.users;
CREATE TRIGGER on_auth_user_created_orbit
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.orbit_handle_new_user();

-- Enable Row Level Security (RLS) on all tables
ALTER TABLE public.orbit_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_proxies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orbit_activity_logs ENABLE ROW LEVEL SECURITY;

-- Policies: Workspaces
DROP POLICY IF EXISTS "orbit_workspaces_select" ON public.orbit_workspaces;
CREATE POLICY "orbit_workspaces_select" ON public.orbit_workspaces
  FOR SELECT USING (public.orbit_is_workspace_member(id) OR owner_id = auth.uid());

DROP POLICY IF EXISTS "orbit_workspaces_insert" ON public.orbit_workspaces;
CREATE POLICY "orbit_workspaces_insert" ON public.orbit_workspaces
  FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "orbit_workspaces_update" ON public.orbit_workspaces;
CREATE POLICY "orbit_workspaces_update" ON public.orbit_workspaces
  FOR UPDATE USING (owner_id = auth.uid());

-- Policies: Workspace Members
DROP POLICY IF EXISTS "orbit_members_select" ON public.orbit_workspace_members;
CREATE POLICY "orbit_members_select" ON public.orbit_workspace_members
  FOR SELECT USING (public.orbit_is_workspace_member(workspace_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS "orbit_members_insert" ON public.orbit_workspace_members;
CREATE POLICY "orbit_members_insert" ON public.orbit_workspace_members
  FOR INSERT WITH CHECK (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.orbit_workspaces w WHERE w.id = workspace_id AND w.owner_id = auth.uid())
  );

-- Policies: Projects
DROP POLICY IF EXISTS "orbit_projects_all" ON public.orbit_projects;
CREATE POLICY "orbit_projects_all" ON public.orbit_projects
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- Policies: Proxies
DROP POLICY IF EXISTS "orbit_proxies_all" ON public.orbit_proxies;
CREATE POLICY "orbit_proxies_all" ON public.orbit_proxies
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- Policies: Profiles
DROP POLICY IF EXISTS "orbit_profiles_all" ON public.orbit_profiles;
CREATE POLICY "orbit_profiles_all" ON public.orbit_profiles
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- Policies: Backups
DROP POLICY IF EXISTS "orbit_backups_all" ON public.orbit_backups;
CREATE POLICY "orbit_backups_all" ON public.orbit_backups
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- Policies: Activity Logs
DROP POLICY IF EXISTS "orbit_logs_all" ON public.orbit_activity_logs;
CREATE POLICY "orbit_logs_all" ON public.orbit_activity_logs
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- ============================================================================
-- Supabase Storage: Private Bucket for Encrypted Profile Backups
-- Path format: <workspace_id>/<profile_or_project_file>.orbit.zip|.orbit.enc
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('orbit-backups', 'orbit-backups', false, 524288000) -- 500 MB max per backup
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "orbit_storage_select" ON storage.objects;
CREATE POLICY "orbit_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'orbit-backups'
    AND public.orbit_is_workspace_member((storage.foldername(name))[1])
  );

DROP POLICY IF EXISTS "orbit_storage_insert" ON storage.objects;
CREATE POLICY "orbit_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'orbit-backups'
    AND public.orbit_is_workspace_member((storage.foldername(name))[1])
  );

DROP POLICY IF EXISTS "orbit_storage_update" ON storage.objects;
CREATE POLICY "orbit_storage_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'orbit-backups'
    AND public.orbit_is_workspace_member((storage.foldername(name))[1])
  );

DROP POLICY IF EXISTS "orbit_storage_delete" ON storage.objects;
CREATE POLICY "orbit_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'orbit-backups'
    AND public.orbit_is_workspace_member((storage.foldername(name))[1])
  );
