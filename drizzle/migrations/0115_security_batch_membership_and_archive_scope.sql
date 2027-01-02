-- 1. Notification switch is an admin-only setting
DROP POLICY IF EXISTS "Members view non-sensitive settings, admins view all" ON public.app_settings;
CREATE POLICY "Members view non-sensitive settings, admins view all" ON public.app_settings
FOR SELECT TO authenticated
USING (
  public.user_has_tenant_access(tenant_id)
  AND (
    public.is_admin(auth.uid(), tenant_id)
    OR key <> ALL (ARRAY[
      'africastalking_api_key','africastalking_username','africastalking_sender_id',
      'termii_api_key','termii_sender_id','custom_sms_provider_config',
      'custom_voice_provider_config','testimony_recipient_email','sms_notifications_enabled'
    ]::text[])
  )
);

-- 2. Likes only on announcements the person may see
CREATE OR REPLACE FUNCTION public.announcement_reactions_pin()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.created_at := now();
    IF NOT EXISTS (
      SELECT 1 FROM public.announcements a
      WHERE a.id = NEW.announcement_id
        AND a.tenant_id IS NOT DISTINCT FROM NEW.tenant_id
        AND (
          public.is_admin(auth.uid(), a.tenant_id)
          OR a.created_by = auth.uid()
          OR (a.is_published = true
              AND NOT public.tenant_is_suspended(a.tenant_id)
              AND public.announcement_visible_to_me(a.tenant_id, a.target_audience))
        )
    ) THEN
      RAISE EXCEPTION 'That announcement is not available' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- 3. Reports officers do not see archived children's check-ins or pickup contacts
DROP POLICY IF EXISTS "Child checkins select" ON public.child_checkins;
CREATE POLICY "Child checkins select" ON public.child_checkins
FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid(), tenant_id)
  OR (public.is_reports_officer(auth.uid(), tenant_id) AND NOT public.child_is_archived(child_id))
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id))
  OR (public.is_children_church_member(auth.uid(), tenant_id) AND service_date = CURRENT_DATE AND NOT public.child_is_archived(child_id))
);

DROP POLICY IF EXISTS "Child guardians select" ON public.child_guardians;
CREATE POLICY "Child guardians select" ON public.child_guardians
FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid(), tenant_id)
  OR (public.is_reports_officer(auth.uid(), tenant_id) AND NOT public.child_is_archived(child_id))
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR (public.is_children_church_member(auth.uid(), tenant_id) AND NOT public.child_is_archived(child_id)
      AND (public.child_is_current(child_id) OR public.is_child_active_today(auth.uid(), child_id, tenant_id)))
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id))
);

-- 4. Church access rows: nobody signed in adds another account or re-points a row
DROP POLICY IF EXISTS "Tenant admins can add members" ON public.tenant_memberships;
DROP POLICY IF EXISTS "Tenant admins can update member rows" ON public.tenant_memberships;

CREATE OR REPLACE FUNCTION public.tenant_memberships_guard_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'People join a church through an invitation they accept.' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'Church access cannot be moved to another account or church.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_tenant_memberships_guard_identity ON public.tenant_memberships;
CREATE TRIGGER trg_tenant_memberships_guard_identity
BEFORE INSERT OR UPDATE ON public.tenant_memberships
FOR EACH ROW EXECUTE FUNCTION public.tenant_memberships_guard_identity();