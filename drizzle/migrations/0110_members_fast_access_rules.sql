-- Faster member access rules. Each helper answers once per query for the signed-in person,
-- so the rules no longer re-check roles for every member row. Who can see what is unchanged.

CREATE OR REPLACE FUNCTION public.my_tenant_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT CASE WHEN public.session_account_disabled() THEN '{}'::uuid[]
    ELSE COALESCE((SELECT array_agg(tm.tenant_id) FROM public.tenant_memberships tm
                   WHERE tm.user_id = auth.uid() AND tm.tenant_id IS NOT NULL), '{}'::uuid[]) END
$f$;

CREATE OR REPLACE FUNCTION public.my_is_admin_everywhere() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT NOT public.session_account_disabled() AND EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = auth.uid() AND r.role = 'super_admin'::app_role)
$f$;

CREATE OR REPLACE FUNCTION public.my_admin_tenant_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT CASE WHEN public.session_account_disabled() THEN '{}'::uuid[]
    ELSE COALESCE((SELECT array_agg(s.t) FROM (
      SELECT r.tenant_id AS t FROM public.user_roles r
      WHERE r.user_id = auth.uid() AND r.role = 'admin'::app_role AND r.tenant_id IS NOT NULL
      UNION
      SELECT tm.tenant_id FROM public.tenant_memberships tm
      WHERE tm.user_id = auth.uid() AND tm.role IN ('owner', 'admin') AND tm.tenant_id IS NOT NULL
    ) s), '{}'::uuid[]) END
$f$;

CREATE OR REPLACE FUNCTION public.my_tenant_ids_with_role(_role app_role) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT CASE WHEN public.session_account_disabled() THEN '{}'::uuid[]
    ELSE COALESCE((SELECT array_agg(r.tenant_id) FROM public.user_roles r
                   WHERE r.user_id = auth.uid() AND r.role = _role AND r.tenant_id IS NOT NULL), '{}'::uuid[]) END
$f$;

CREATE OR REPLACE FUNCTION public.my_children_church_tenant_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT CASE WHEN public.session_account_disabled() THEN '{}'::uuid[]
    ELSE COALESCE((SELECT array_agg(s.t) FROM (
      SELECT m.tenant_id AS t FROM public.members m
      WHERE m.user_id = auth.uid() AND m.tenant_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) AS u(name)
          WHERE lower(btrim(u.name)) IN (
            'children church','childrens church','children''s church',
            'children','children ministry','childrens ministry','children''s ministry'))
      UNION
      SELECT ula.tenant_id FROM public.unit_leader_assignments ula
      WHERE ula.user_id = auth.uid() AND ula.tenant_id IS NOT NULL
        AND lower(btrim(ula.unit_name)) IN (
          'children church','childrens church','children''s church',
          'children','children ministry','childrens ministry','children''s ministry')
    ) s), '{}'::uuid[]) END
$f$;

CREATE OR REPLACE FUNCTION public.my_followup_team_tenant_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT COALESCE((SELECT array_agg(s.t) FROM (
    SELECT a.tenant_id AS t FROM public.unit_leader_assignments a
    WHERE a.user_id = auth.uid() AND a.tenant_id IS NOT NULL
      AND lower(a.unit_name) IN ('follow-up', 'follow up', 'followup')
    UNION
    SELECT m.tenant_id FROM public.members m
    WHERE m.user_id = auth.uid() AND m.tenant_id IS NOT NULL
      AND lower(coalesce(m.church_unit, '')) IN ('follow-up', 'follow up', 'followup')
  ) s), '{}'::uuid[])
$f$;

CREATE OR REPLACE FUNCTION public.my_referred_member_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT COALESCE((SELECT array_agg(DISTINCT r.member_id)
    FROM public.followup_referrals r
    JOIN public.members m ON m.id = r.member_id AND m.tenant_id = r.tenant_id
    WHERE r.assigned_leader_id = auth.uid()
      AND r.status <> 'closed'
      AND EXISTS (SELECT 1 FROM public.tenant_memberships tm
                  WHERE tm.user_id = auth.uid() AND tm.tenant_id = r.tenant_id)
  ), '{}'::uuid[])
$f$;

CREATE OR REPLACE FUNCTION public.my_led_wsf_centre_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT COALESCE((SELECT array_agg(DISTINCT wc.id)
    FROM public.wsf_centres wc
    JOIN public.members m ON m.id = wc.leader_id
    WHERE m.user_id = auth.uid()
      AND m.tenant_id = wc.tenant_id
      AND public.user_has_tenant_access(wc.tenant_id)
  ), '{}'::uuid[])
$f$;

-- Not answerable by calling it directly, so one church cannot list other suspended churches.
CREATE OR REPLACE FUNCTION public.suspended_tenant_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
  SELECT CASE WHEN coalesce(current_setting('request.path', true), '') = '/rpc/suspended_tenant_ids' THEN '{}'::uuid[]
    ELSE COALESCE((SELECT array_agg(t.id) FROM public.tenants t
                   WHERE lower(coalesce(t.subscription_status, '')) = 'suspended'), '{}'::uuid[]) END
$f$;

REVOKE EXECUTE ON FUNCTION public.my_tenant_ids(), public.my_is_admin_everywhere(), public.my_admin_tenant_ids(),
  public.my_tenant_ids_with_role(app_role), public.my_children_church_tenant_ids(), public.my_followup_team_tenant_ids(),
  public.my_referred_member_ids(), public.my_led_wsf_centre_ids(), public.suspended_tenant_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_tenant_ids(), public.my_is_admin_everywhere(), public.my_admin_tenant_ids(),
  public.my_tenant_ids_with_role(app_role), public.my_children_church_tenant_ids(), public.my_followup_team_tenant_ids(),
  public.my_referred_member_ids(), public.my_led_wsf_centre_ids(), public.suspended_tenant_ids() TO authenticated, service_role;

CREATE INDEX IF NOT EXISTS idx_followups_member_id ON public.followups (member_id);
CREATE INDEX IF NOT EXISTS idx_child_guardians_member_id ON public.child_guardians (member_id);
CREATE INDEX IF NOT EXISTS idx_wsf_centres_leader_id ON public.wsf_centres (leader_id);

ALTER POLICY "Require completed two-step verification" ON public.members
  USING ((SELECT public.mfa_satisfied()))
  WITH CHECK ((SELECT public.mfa_satisfied()));

ALTER POLICY "Super admins can manage members" ON public.members
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::app_role)));

ALTER POLICY "Suspended tenants restrict member directory" ON public.members
  USING (
    (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::app_role))
    OR (SELECT public.my_is_admin_everywhere())
    OR tenant_id = ANY ((SELECT public.my_admin_tenant_ids())::uuid[])
    OR user_id = (SELECT auth.uid())
    OR NOT COALESCE(tenant_id = ANY ((SELECT public.suspended_tenant_ids())::uuid[]), false)
  );

ALTER POLICY "Admins can view all members" ON public.members
  USING (
    (SELECT public.my_is_admin_everywhere())
    OR tenant_id = ANY ((SELECT public.my_admin_tenant_ids())::uuid[])
  );

ALTER POLICY "Assigned followup users can view followup member" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    AND (id, tenant_id) IN (
      SELECT f.member_id, f.tenant_id FROM public.followups f
      WHERE f.assigned_to = (SELECT auth.uid()))
  );

ALTER POLICY "Assigned referral leaders can view referred member" ON public.members
  USING (id = ANY ((SELECT public.my_referred_member_ids())::uuid[]));

ALTER POLICY "Children church workers can view guardian members" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_children_church_tenant_ids())::uuid[])
    AND (
      (id, tenant_id) IN (SELECT c.primary_guardian_member_id, c.tenant_id FROM public.children c)
      OR (id, tenant_id) IN (SELECT g.member_id, g.tenant_id FROM public.child_guardians g)
    )
  );

ALTER POLICY "Followup team can view centre leader members" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    AND tenant_id = ANY ((SELECT public.my_followup_team_tenant_ids())::uuid[])
    AND (id, tenant_id) IN (SELECT c.leader_id, c.tenant_id FROM public.wsf_centres c)
  );

ALTER POLICY "Followup viewers can view followup member" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    AND (
      (SELECT public.my_is_admin_everywhere())
      OR tenant_id = ANY ((SELECT public.my_admin_tenant_ids())::uuid[])
      OR tenant_id = ANY ((SELECT public.my_tenant_ids_with_role('unit_leader'::app_role))::uuid[])
      OR tenant_id = ANY ((SELECT public.my_tenant_ids_with_role('wsf_leader'::app_role))::uuid[])
    )
    AND (id, tenant_id) IN (SELECT f.member_id, f.tenant_id FROM public.followups f)
  );

ALTER POLICY "Members can view own record" ON public.members
  USING (
    user_id = (SELECT auth.uid())
    AND tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
  );

ALTER POLICY "Reports officers can view all" ON public.members
  USING (tenant_id = ANY ((SELECT public.my_tenant_ids_with_role('reports_officer'::app_role))::uuid[]));

ALTER POLICY "Unit leaders can view unit members" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    AND tenant_id = ANY ((SELECT public.my_tenant_ids_with_role('unit_leader'::app_role))::uuid[])
    AND public.is_unit_leader_for_member((SELECT auth.uid()), church_unit, tenant_id)
  );

ALTER POLICY "WSF leaders can view centre members" ON public.members
  USING (
    tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    AND wsf_centre_id = ANY ((SELECT public.my_led_wsf_centre_ids())::uuid[])
  );
