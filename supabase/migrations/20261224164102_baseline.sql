-- ============================================================================
-- Tether CRM - Hardened Multi-Tenant RBAC Schema, RLS Policies & RPCs
-- ============================================================================
-- Historical baseline. Apply all migrations in order, never this file alone.

-- ==========================================
-- 1. Core Tables
-- ==========================================

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  industry text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  username text,
  settings jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(org_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  token text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  expires_at timestamp with time zone DEFAULT (timezone('utc'::text, now()) + interval '7 days') NOT NULL,
  max_uses integer NOT NULL DEFAULT 1,
  uses_count integer NOT NULL DEFAULT 0,
  used_at timestamp with time zone,
  used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.lead_snapshots (
  id bigint PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text,
  email text,
  phone text,
  source text,
  status text,
  archived boolean DEFAULT false,
  archived_at timestamp with time zone,
  notes jsonb DEFAULT '[]'::jsonb,
  timeline jsonb DEFAULT '[]'::jsonb,
  lead_score integer,
  service_type text,
  company_name text,
  date_added text,
  created_at timestamp with time zone,
  assigned_to text,
  revenue numeric DEFAULT 0,
  invoice_url text,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'completed')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  due_date timestamp with time zone,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  lead_id bigint REFERENCES public.lead_snapshots(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Idempotent column additions for upgrades from earlier prototype schemas
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid();
ALTER TABLE public.invitations ADD COLUMN IF NOT EXISTS max_uses integer NOT NULL DEFAULT 1;
ALTER TABLE public.invitations ADD COLUMN IF NOT EXISTS uses_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.invitations ADD COLUMN IF NOT EXISTS used_at timestamp with time zone;
ALTER TABLE public.invitations ADD COLUMN IF NOT EXISTS used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.lead_snapshots ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;
ALTER TABLE public.lead_snapshots ADD COLUMN IF NOT EXISTS invoice_url text;
ALTER TABLE public.lead_snapshots ADD COLUMN IF NOT EXISTS lost_reason text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS settings jsonb DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.email_templates (
  id bigint PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  category text NOT NULL DEFAULT 'follow-up',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.email_logs (
  id bigint PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  lead_id bigint REFERENCES public.lead_snapshots(id) ON DELETE SET NULL,
  lead_name text,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  template_id bigint,
  status text NOT NULL DEFAULT 'sent',
  sent_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  opened_at timestamp with time zone,
  bounced boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  recipient_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_lead', 'lead_assigned', 'deal_closed', 'task_assigned')),
  title text NOT NULL,
  body text,
  link_path text,
  read_at timestamp with time zone,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Helpful indexes for org-scoped queries
CREATE INDEX IF NOT EXISTS organization_members_user_id_idx ON public.organization_members (user_id);
CREATE INDEX IF NOT EXISTS organization_members_org_id_idx ON public.organization_members (org_id);
CREATE INDEX IF NOT EXISTS lead_snapshots_org_id_idx ON public.lead_snapshots (org_id);
CREATE INDEX IF NOT EXISTS tasks_org_id_idx ON public.tasks (org_id);
CREATE INDEX IF NOT EXISTS email_templates_org_id_idx ON public.email_templates (org_id);
CREATE INDEX IF NOT EXISTS email_logs_org_id_idx ON public.email_logs (org_id);
CREATE INDEX IF NOT EXISTS notifications_org_id_idx ON public.notifications (org_id, created_at DESC);


-- ==========================================
-- 2. Sync Profiles from auth.users
-- ==========================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, username)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        username = COALESCE(EXCLUDED.username, public.profiles.username),
        updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill existing auth users into profiles
INSERT INTO public.profiles (id, email, username)
SELECT
  id,
  email,
  COALESCE(raw_user_meta_data->>'username', split_part(email, '@', 1))
FROM auth.users
ON CONFLICT (id) DO NOTHING;


-- ==========================================
-- 3. Enable RLS & Revoke Anonymous Access
-- ==========================================

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organizations FROM anon;
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.organization_members FROM anon;
REVOKE ALL ON public.invitations FROM anon;
REVOKE ALL ON public.lead_snapshots FROM anon;
REVOKE ALL ON public.tasks FROM anon;
REVOKE ALL ON public.email_templates FROM anon;
REVOKE ALL ON public.email_logs FROM anon;
REVOKE ALL ON public.notifications FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_snapshots TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_templates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;


-- ==========================================
-- 4. RLS Helper Functions (SECURITY DEFINER)
-- ==========================================

CREATE OR REPLACE FUNCTION public.get_user_orgs()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT org_id FROM public.organization_members WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(check_org_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT role FROM public.organization_members WHERE user_id = auth.uid() AND org_id = check_org_id;
$$;


-- ==========================================
-- 5. Secure RPCs for Org Creation & Invites
-- ==========================================

-- Atomically create an organization and assign the creator as owner
CREATE OR REPLACE FUNCTION public.create_organization(
  org_name text,
  org_industry text DEFAULT NULL
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(COALESCE(org_name, ''));
  v_clean_industry text := NULLIF(trim(COALESCE(org_industry, '')), '');
  v_org public.organizations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Organization name must be at least 2 characters';
  END IF;

  INSERT INTO public.organizations (name, industry, created_by)
  VALUES (v_clean_name, v_clean_industry, v_user_id)
  RETURNING * INTO v_org;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_org.id, v_user_id, 'owner');

  RETURN v_org;
END;
$$;

-- Atomically validate and redeem an invitation token without exposing invitations publicly
CREATE OR REPLACE FUNCTION public.accept_invitation(invite_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_token text := trim(COALESCE(invite_token, ''));
  v_invite public.invitations;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_clean_token = '' THEN
    RAISE EXCEPTION 'Invitation token is required';
  END IF;

  SELECT *
  INTO v_invite
  FROM public.invitations
  WHERE token = v_clean_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired invitation token';
  END IF;

  IF v_invite.expires_at < timezone('utc'::text, now()) THEN
    RAISE EXCEPTION 'This invitation has expired';
  END IF;

  IF v_invite.uses_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'This invitation has already been used';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE org_id = v_invite.org_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'You are already a member of this organization';
  END IF;

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (v_invite.org_id, v_user_id, v_invite.role);

  UPDATE public.invitations
  SET uses_count = uses_count + 1,
      used_at = timezone('utc'::text, now()),
      used_by = v_user_id
  WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'org_id', v_invite.org_id,
    'role', v_invite.role
  );
END;
$$;

-- Atomically transfer organization ownership from current owner to another existing member
CREATE OR REPLACE FUNCTION public.transfer_organization_ownership(
  target_org_id uuid,
  new_owner_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_current_role text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF new_owner_user_id IS NULL OR new_owner_user_id = v_user_id THEN
    RAISE EXCEPTION 'Select another team member to transfer ownership to';
  END IF;

  SELECT role INTO v_current_role
  FROM public.organization_members
  WHERE org_id = target_org_id AND user_id = v_user_id;

  IF v_current_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only the workspace owner can transfer ownership';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE org_id = target_org_id AND user_id = new_owner_user_id
  ) THEN
    RAISE EXCEPTION 'Target user must already be a member of this workspace';
  END IF;

  UPDATE public.organization_members
  SET role = 'owner'
  WHERE org_id = target_org_id AND user_id = new_owner_user_id;

  UPDATE public.organization_members
  SET role = 'admin'
  WHERE org_id = target_org_id AND user_id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_organization(text, text) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.accept_invitation(text) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.transfer_organization_ownership(uuid, uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_organization_ownership(uuid, uuid) TO authenticated;


-- ==========================================
-- 6. Hardened RLS Policies
-- ==========================================

-- Drop legacy wide-open prototype policies if present
DROP POLICY IF EXISTS "Anyone can read lead rows" ON public.lead_snapshots;
DROP POLICY IF EXISTS "Anyone can insert lead rows" ON public.lead_snapshots;
DROP POLICY IF EXISTS "Owner can update lead rows" ON public.lead_snapshots;
DROP POLICY IF EXISTS "Owner can delete lead rows" ON public.lead_snapshots;

-- Profiles: Users can view profiles in their shared orgs (or their own)
DROP POLICY IF EXISTS "Users can view org member profiles" ON public.profiles;
CREATE POLICY "Users can view org member profiles"
ON public.profiles FOR SELECT
USING (
  id = auth.uid()
  OR id IN (
    SELECT om.user_id
    FROM public.organization_members om
    WHERE om.org_id IN (SELECT public.get_user_orgs())
  )
);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Organizations
DROP POLICY IF EXISTS "Users can view their own organizations" ON public.organizations;
CREATE POLICY "Users can view their own organizations"
ON public.organizations FOR SELECT
USING (
  id IN (SELECT public.get_user_orgs()) OR created_by = auth.uid()
);

DROP POLICY IF EXISTS "Users can create organizations" ON public.organizations;
CREATE POLICY "Users can create organizations"
ON public.organizations FOR INSERT
WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Owners and admins can update organizations" ON public.organizations;
CREATE POLICY "Owners and admins can update organizations"
ON public.organizations FOR UPDATE
USING (public.get_user_role(id) IN ('owner', 'admin'))
WITH CHECK (public.get_user_role(id) IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Owners can delete organizations" ON public.organizations;
CREATE POLICY "Owners can delete organizations"
ON public.organizations FOR DELETE
USING (public.get_user_role(id) = 'owner');

-- Organization Members (no arbitrary self-insert into arbitrary orgs!)
DROP POLICY IF EXISTS "Users can view members of their organizations" ON public.organization_members;
CREATE POLICY "Users can view members of their organizations"
ON public.organization_members FOR SELECT
USING (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can insert members" ON public.organization_members;
DROP POLICY IF EXISTS "Admins can add members" ON public.organization_members;
CREATE POLICY "Admins can add members"
ON public.organization_members FOR INSERT
WITH CHECK (
  public.get_user_role(org_id) IN ('owner', 'admin')
  AND role IN ('admin', 'member')
);

DROP POLICY IF EXISTS "Owners can update member roles" ON public.organization_members;
CREATE POLICY "Owners can update member roles"
ON public.organization_members FOR UPDATE
USING (public.get_user_role(org_id) = 'owner' AND user_id <> auth.uid())
WITH CHECK (public.get_user_role(org_id) = 'owner' AND role IN ('admin', 'member'));

DROP POLICY IF EXISTS "Admins or self can remove members" ON public.organization_members;
CREATE POLICY "Admins or self can remove members"
ON public.organization_members FOR DELETE
USING (
  (user_id = auth.uid() AND role <> 'owner')
  OR (public.get_user_role(org_id) IN ('owner', 'admin') AND role <> 'owner')
);

-- Invitations (ONLY org owners/admins can view, create, or revoke; redemption goes via accept_invitation RPC)
DROP POLICY IF EXISTS "Anyone can view invitation by token" ON public.invitations;
DROP POLICY IF EXISTS "Users can view org invitations" ON public.invitations;
DROP POLICY IF EXISTS "Admins can view org invitations" ON public.invitations;
CREATE POLICY "Admins can view org invitations"
ON public.invitations FOR SELECT
USING (public.get_user_role(org_id) IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Owners and admins can create invitations" ON public.invitations;
CREATE POLICY "Owners and admins can create invitations"
ON public.invitations FOR INSERT
WITH CHECK (
  public.get_user_role(org_id) IN ('owner', 'admin')
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "Owners and admins can delete invitations" ON public.invitations;
CREATE POLICY "Owners and admins can delete invitations"
ON public.invitations FOR DELETE
USING (public.get_user_role(org_id) IN ('owner', 'admin'));

-- Lead Snapshots (org-scoped + owner/admin RBAC enforced server-side)
DROP POLICY IF EXISTS "Users can view org leads" ON public.lead_snapshots;
CREATE POLICY "Users can view org leads"
ON public.lead_snapshots FOR SELECT
USING (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can insert org leads" ON public.lead_snapshots;
CREATE POLICY "Users can insert org leads"
ON public.lead_snapshots FOR INSERT
WITH CHECK (
  org_id IN (SELECT public.get_user_orgs())
  AND (user_id = auth.uid() OR user_id IS NULL)
);

DROP POLICY IF EXISTS "Users can update org leads" ON public.lead_snapshots;
CREATE POLICY "Users can update org leads"
ON public.lead_snapshots FOR UPDATE
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (
    user_id = auth.uid()
    OR user_id IS NULL
    OR public.get_user_role(org_id) IN ('owner', 'admin')
  )
)
WITH CHECK (
  org_id IN (SELECT public.get_user_orgs())
  AND (
    user_id = auth.uid()
    OR user_id IS NULL
    OR public.get_user_role(org_id) IN ('owner', 'admin')
  )
);

DROP POLICY IF EXISTS "Users can delete org leads" ON public.lead_snapshots;
CREATE POLICY "Users can delete org leads"
ON public.lead_snapshots FOR DELETE
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (
    user_id = auth.uid()
    OR public.get_user_role(org_id) IN ('owner', 'admin')
  )
);

-- Tasks (org-scoped + creator/admin delete protection)
DROP POLICY IF EXISTS "Users can view org tasks" ON public.tasks;
CREATE POLICY "Users can view org tasks"
ON public.tasks FOR SELECT
USING (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can insert org tasks" ON public.tasks;
CREATE POLICY "Users can insert org tasks"
ON public.tasks FOR INSERT
WITH CHECK (
  org_id IN (SELECT public.get_user_orgs())
  AND (created_by = auth.uid() OR created_by IS NULL)
);

DROP POLICY IF EXISTS "Users can update org tasks" ON public.tasks;
CREATE POLICY "Users can update org tasks"
ON public.tasks FOR UPDATE
USING (org_id IN (SELECT public.get_user_orgs()))
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can delete org tasks" ON public.tasks;
CREATE POLICY "Users can delete org tasks"
ON public.tasks FOR DELETE
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (
    created_by = auth.uid()
    OR created_by IS NULL
    OR public.get_user_role(org_id) IN ('owner', 'admin')
  )
);

-- Email Templates (org-scoped)
DROP POLICY IF EXISTS "Users can view org email templates" ON public.email_templates;
CREATE POLICY "Users can view org email templates"
ON public.email_templates FOR SELECT
USING (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can insert org email templates" ON public.email_templates;
CREATE POLICY "Users can insert org email templates"
ON public.email_templates FOR INSERT
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can update org email templates" ON public.email_templates;
CREATE POLICY "Users can update org email templates"
ON public.email_templates FOR UPDATE
USING (org_id IN (SELECT public.get_user_orgs()))
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can delete org email templates" ON public.email_templates;
CREATE POLICY "Users can delete org email templates"
ON public.email_templates FOR DELETE
USING (org_id IN (SELECT public.get_user_orgs()));

-- Email Logs (org-scoped)
DROP POLICY IF EXISTS "Users can view org email logs" ON public.email_logs;
CREATE POLICY "Users can view org email logs"
ON public.email_logs FOR SELECT
USING (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can insert org email logs" ON public.email_logs;
CREATE POLICY "Users can insert org email logs"
ON public.email_logs FOR INSERT
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

-- Notifications (org-scoped realtime alerts)
DROP POLICY IF EXISTS "Users can view org notifications" ON public.notifications;
CREATE POLICY "Users can view org notifications"
ON public.notifications FOR SELECT
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (recipient_user_id IS NULL OR recipient_user_id = auth.uid())
);

DROP POLICY IF EXISTS "Users can insert org notifications" ON public.notifications;
CREATE POLICY "Users can insert org notifications"
ON public.notifications FOR INSERT
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can update org notifications" ON public.notifications;
CREATE POLICY "Users can update org notifications"
ON public.notifications FOR UPDATE
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (recipient_user_id IS NULL OR recipient_user_id = auth.uid())
)
WITH CHECK (org_id IN (SELECT public.get_user_orgs()));

DROP POLICY IF EXISTS "Users can delete org notifications" ON public.notifications;
CREATE POLICY "Users can delete org notifications"
ON public.notifications FOR DELETE
USING (
  org_id IN (SELECT public.get_user_orgs())
  AND (recipient_user_id IS NULL OR recipient_user_id = auth.uid() OR public.get_user_role(org_id) IN ('owner', 'admin'))
);

-- Enable Supabase Realtime safely for core collaborative tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'lead_snapshots'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.lead_snapshots;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tasks'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END;
$$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
