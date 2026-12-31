-- 1. Is this account disabled? Server/owner use only.
CREATE OR REPLACE FUNCTION public.account_disabled(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = _user_id AND u.banned_until IS NOT NULL AND u.banned_until > now())
$function$;
REVOKE ALL ON FUNCTION public.account_disabled(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_disabled(uuid) TO service_role;

-- Stored super-admin role, regardless of disabled state: used by server code that
-- protects super-admin accounts from church admins.
CREATE OR REPLACE FUNCTION public.holds_super_admin_role(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = _user_id AND role = 'super_admin'::app_role AND tenant_id IS NULL)
$function$;
REVOKE ALL ON FUNCTION public.holds_super_admin_role(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.holds_super_admin_role(uuid) TO service_role;

-- 2. Permission helpers refuse disabled accounts whoever asks.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('has_role', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND (
        _role <> 'super_admin'::app_role
        OR tenant_id IS NULL
      )
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('has_role', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role AND tenant_id = _tenant_id
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_admin', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'super_admin')
      AND (tenant_id = _tenant_id OR role = 'super_admin')
  )
  OR EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = _user_id AND tenant_id = _tenant_id
      AND role IN ('owner', 'admin')
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_tenant_admin', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1
    FROM public.tenant_memberships
    WHERE user_id = _user_id
      AND tenant_id = _tenant_id
      AND role IN ('owner', 'admin')
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_reports_officer(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_reports_officer', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'reports_officer'::app_role
      AND tenant_id = _tenant_id
      AND _tenant_id IS NOT NULL
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.user_belongs_to_tenant(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('user_belongs_to_tenant', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = _user_id AND tenant_id = _tenant_id
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_children_church_leader(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_children_church_leader', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.unit_leader_assignments ula
    WHERE ula.user_id = _user_id
      AND ula.tenant_id = _tenant_id
      AND lower(btrim(ula.unit_name)) IN (
        'children church','childrens church','children''s church',
        'children','children ministry','childrens ministry','children''s ministry'
      )
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_children_church_member(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_children_church_member', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.user_id = _user_id
      AND m.tenant_id = _tenant_id
      AND EXISTS (
        SELECT 1
        FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) AS u(name)
        WHERE lower(btrim(u.name)) IN (
          'children church','childrens church','children''s church',
          'children','children ministry','childrens ministry','children''s ministry'
        )
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.unit_leader_assignments ula
    WHERE ula.user_id = _user_id
      AND ula.tenant_id = _tenant_id
      AND lower(btrim(ula.unit_name)) IN (
        'children church','childrens church','children''s church',
        'children','children ministry','childrens ministry','children''s ministry'
      )
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.current_user_in_tenant_text(_tenant text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT NOT public.session_account_disabled() AND (
    EXISTS (SELECT 1 FROM public.tenant_memberships
            WHERE user_id = auth.uid() AND tenant_id::text = _tenant)
    OR public.has_role(auth.uid(), 'super_admin'::app_role))
$function$;

-- 3. The two-step verification list still includes disabled people.
CREATE OR REPLACE FUNCTION public.users_with_mfa(_tenant_id uuid)
 RETURNS TABLE(user_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR (_tenant_id IS NOT NULL AND public.is_admin(auth.uid(), _tenant_id))
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT DISTINCT f.user_id
  FROM auth.mfa_factors f
  WHERE f.status = 'verified'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR EXISTS (SELECT 1 FROM public.tenant_memberships tm
                 WHERE tm.user_id = f.user_id AND tm.tenant_id = _tenant_id)
    );
END;
$function$;

-- 4. A disabled account can't edit its own profile.
GRANT EXECUTE ON FUNCTION public.session_account_disabled() TO authenticated;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND NOT public.session_account_disabled())
  WITH CHECK (auth.uid() = user_id AND NOT public.session_account_disabled());

-- 5. Likes: people see only their own; totals come from the count functions.
DROP POLICY IF EXISTS "Own reactions or admins view" ON public.announcement_reactions;
CREATE POLICY "Members view own reactions" ON public.announcement_reactions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.user_has_tenant_access(tenant_id));