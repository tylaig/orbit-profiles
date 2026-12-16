-- ============================================================================
-- Orbit Profiles v4.0 — Team Invites & Auto-Join Trigger + Realtime
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orbit_workspace_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL REFERENCES public.orbit_workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  allowed_project_ids TEXT[] DEFAULT NULL,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, email)
);

ALTER TABLE public.orbit_workspace_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orbit_invites_all" ON public.orbit_workspace_invites;
CREATE POLICY "orbit_invites_all" ON public.orbit_workspace_invites
  FOR ALL USING (public.orbit_is_workspace_member(workspace_id))
  WITH CHECK (public.orbit_is_workspace_member(workspace_id));

-- Update member delete/update policies so owners/admins can manage team
DROP POLICY IF EXISTS "orbit_members_update" ON public.orbit_workspace_members;
CREATE POLICY "orbit_members_update" ON public.orbit_workspace_members
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.orbit_workspace_members m
      WHERE m.workspace_id = orbit_workspace_members.workspace_id
        AND m.user_id = auth.uid()
        AND m.role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS "orbit_members_delete" ON public.orbit_workspace_members;
CREATE POLICY "orbit_members_delete" ON public.orbit_workspace_members
  FOR DELETE USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.orbit_workspace_members m
      WHERE m.workspace_id = orbit_workspace_members.workspace_id
        AND m.user_id = auth.uid()
        AND m.role IN ('owner', 'admin')
    )
  );

-- Auto-accept pending workspace invites when a user signs up
CREATE OR REPLACE FUNCTION public.orbit_handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_ws_id TEXT;
  inv RECORD;
  joined_any BOOLEAN := false;
BEGIN
  FOR inv IN
    SELECT * FROM public.orbit_workspace_invites
    WHERE lower(email) = lower(NEW.email)
  LOOP
    INSERT INTO public.orbit_workspace_members (workspace_id, user_id, user_email, role, allowed_project_ids)
    VALUES (inv.workspace_id, NEW.id, NEW.email, inv.role, inv.allowed_project_ids)
    ON CONFLICT (workspace_id, user_id) DO NOTHING;
    DELETE FROM public.orbit_workspace_invites WHERE id = inv.id;
    joined_any := true;
  END LOOP;

  IF NOT joined_any THEN
    new_ws_id := 'ws_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    INSERT INTO public.orbit_workspaces (id, name, owner_id)
    VALUES (
      new_ws_id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)) || ' — Workspace',
      NEW.id
    );
    INSERT INTO public.orbit_workspace_members (workspace_id, user_id, user_email, role)
    VALUES (new_ws_id, NEW.id, NEW.email, 'owner');
  END IF;

  RETURN NEW;
END;
$$;

-- Enable Supabase Realtime on orbit_profiles so session locks & changes update live
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orbit_profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orbit_profiles;
  END IF;
END $$;
