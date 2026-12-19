-- Allow 'starter' (Somente Abrir) role in workspace invites and members
ALTER TABLE public.orbit_workspace_invites
  DROP CONSTRAINT IF EXISTS orbit_workspace_invites_role_check;
ALTER TABLE public.orbit_workspace_invites
  ADD CONSTRAINT orbit_workspace_invites_role_check
  CHECK (role IN ('admin', 'member', 'starter'));

ALTER TABLE public.orbit_workspace_members
  DROP CONSTRAINT IF EXISTS orbit_workspace_members_role_check;
ALTER TABLE public.orbit_workspace_members
  ADD CONSTRAINT orbit_workspace_members_role_check
  CHECK (role IN ('owner', 'admin', 'member', 'starter'));
