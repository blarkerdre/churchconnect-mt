-- ===== 1. Audit helper: server code only =====
REVOKE ALL ON FUNCTION public.write_audit(text, text, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit(text, text, text, jsonb, uuid) TO service_role;

-- ===== 2. Member photos: current church membership required =====
CREATE OR REPLACE FUNCTION public.can_view_member_photo_folder(_folder text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _folder LIKE 'member-%'
    AND EXISTS (
      SELECT 1
      FROM public.members owner_m
      WHERE 'member-' || owner_m.id::text = _folder
        AND (
          public.user_has_tenant_access(owner_m.tenant_id)
          OR public.has_role(auth.uid(), 'super_admin'::app_role)
        )
    );
$function$;

-- ===== 3. Archived children are hidden from parents =====
DROP POLICY IF EXISTS "Children select access" ON public.children;
CREATE POLICY "Children select access" ON public.children FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid(), tenant_id)
    OR public.is_reports_officer(auth.uid(), tenant_id)
    OR public.is_children_church_leader(auth.uid(), tenant_id)
    OR (public.is_children_church_member(auth.uid(), tenant_id) AND is_active IS TRUE AND archived_at IS NULL)
    OR ((public.is_child_primary_guardian(auth.uid(), id, tenant_id) OR public.is_child_co_parent(auth.uid(), id, tenant_id)) AND archived_at IS NULL)
    OR public.is_child_active_today(auth.uid(), id, tenant_id)
  );

-- Archiving hides the row from the parent, so it runs as a checked action.
CREATE OR REPLACE FUNCTION public.archive_child(_child_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';
  END IF;
  IF NOT public.mfa_satisfied() THEN
    RAISE EXCEPTION 'Two-step verification is required' USING ERRCODE = '42501';
  END IF;
  SELECT c.tenant_id INTO v_tenant FROM public.children c WHERE c.id = _child_id;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Child not found' USING ERRCODE = '42501';
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR public.is_admin(auth.uid(), v_tenant)
    OR (public.user_has_tenant_access(v_tenant) AND public.is_child_primary_guardian(auth.uid(), _child_id, v_tenant))
  ) THEN
    RAISE EXCEPTION 'Only the main parent or a church admin can archive a child' USING ERRCODE = '42501';
  END IF;
  UPDATE public.children SET archived_at = COALESCE(archived_at, now()) WHERE id = _child_id;
END $function$;
REVOKE ALL ON FUNCTION public.archive_child(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_child(uuid) TO authenticated, service_role;

-- ===== 4. Own profile: removed members can no longer save =====
DO $do$
DECLARE
  v_oid oid;
  v_def text;
  v_anchor text := E'  IF p_tenant_id IS NULL THEN\n    SELECT tenant_id INTO p_tenant_id FROM tenant_memberships WHERE user_id = _uid LIMIT 1;\n  END IF;\n';
  v_add text := E'\n  IF NOT public.has_role(_uid, ''super_admin''::public.app_role) AND (\n    p_tenant_id IS NULL OR NOT EXISTS (\n      SELECT 1 FROM public.tenant_memberships tm WHERE tm.user_id = _uid AND tm.tenant_id = p_tenant_id\n    )\n  ) THEN\n    RAISE EXCEPTION ''You are not a member of this church'' USING ERRCODE = ''42501'';\n  END IF;\n';
BEGIN
  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'upsert_own_member_profile';
  IF v_oid IS NULL THEN RAISE EXCEPTION 'upsert_own_member_profile not found'; END IF;
  v_def := pg_get_functiondef(v_oid);
  IF position('You are not a member of this church' in v_def) > 0 THEN RETURN; END IF;
  IF position(v_anchor in v_def) = 0 THEN RAISE EXCEPTION 'upsert_own_member_profile: expected text not found'; END IF;
  EXECUTE replace(v_def, v_anchor, v_anchor || v_add);
END $do$;

-- ===== 5. Course enrolments: no self-approval, no forged "sent" marks =====
CREATE OR REPLACE FUNCTION public.course_registrations_pin_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_super boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  v_super := public.has_role(auth.uid(), 'super_admin'::public.app_role);

  -- Nobody records an approval for their own enrolment.
  IF NOT v_super
     AND NEW.status IN ('approved','enrolled','active','completed')
     AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status)
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  IF v_super OR public.is_admin(auth.uid(), NEW.tenant_id) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.registered_at := now();
    NEW.registration_email_sent_at := NULL;
    NEW.exam_link_sent_at := NULL;
  ELSE
    NEW.registered_at := OLD.registered_at;
    NEW.registration_email_sent_at := OLD.registration_email_sent_at;
    NEW.exam_link_sent_at := OLD.exam_link_sent_at;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.approve_course_registration(_registration_id uuid)
 RETURNS TABLE(id uuid, student_number text, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid;
  v_course uuid;
  v_member uuid;
  v_existing text;
  v_new text;
BEGIN
  SELECT cr.tenant_id, cr.course_id, cr.member_id, cr.student_number
    INTO v_tenant, v_course, v_member, v_existing
  FROM public.course_registrations cr
  WHERE cr.id = _registration_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Registration not found';
  END IF;

  IF NOT (public.is_admin(auth.uid(), v_tenant)) THEN
    RAISE EXCEPTION 'Not authorised';
  END IF;

  -- Nobody approves their own enrolment.
  IF NOT public.has_role(auth.uid(), 'super_admin'::public.app_role)
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = v_member AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  IF v_existing IS NULL OR v_existing = '' THEN
    v_new := public.next_student_number(v_tenant, v_course, CURRENT_DATE);
  ELSE
    v_new := v_existing;
  END IF;

  UPDATE public.course_registrations
     SET status = 'approved',
         approved_at = COALESCE(approved_at, now()),
         approved_by = COALESCE(approved_by, auth.uid()),
         student_number = v_new
   WHERE course_registrations.id = _registration_id;

  RETURN QUERY
    SELECT cr.id, cr.student_number, cr.status
    FROM public.course_registrations cr
    WHERE cr.id = _registration_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.approve_course_registration(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_course_registration(uuid) TO authenticated, service_role;

-- ===== 6. Driver availability: bounded seats, honest status =====
CREATE OR REPLACE FUNCTION public.driver_availability_pin_driver()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;

  IF (TG_OP = 'INSERT' OR NEW.seats_available IS DISTINCT FROM OLD.seats_available)
     AND (NEW.seats_available IS NULL OR NEW.seats_available < 1 OR NEW.seats_available > 20) THEN
    RAISE EXCEPTION 'Seats available must be between 1 and 20' USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.status := 'open';
    -- A driver is always shown under their own member record.
    NEW.driver_member_id := (SELECT m.id FROM public.members m
      WHERE m.user_id = NEW.driver_user_id AND m.tenant_id = NEW.tenant_id ORDER BY m.created_at LIMIT 1);
    RETURN NEW;
  END IF;

  -- Drivers may only cancel their own entry; leaders decide the rest.
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IS DISTINCT FROM 'cancelled'
     AND NOT (
       public.has_role(auth.uid(), 'super_admin'::public.app_role)
       OR public.is_admin(auth.uid(), OLD.tenant_id)
       OR EXISTS (
         SELECT 1 FROM public.unit_leader_assignments ula
         WHERE ula.user_id = auth.uid() AND ula.tenant_id = OLD.tenant_id
           AND ula.unit_name = ANY (ARRAY['Transportation'::text, 'Kingdom Chariot'::text])
       )
     ) THEN
    RAISE EXCEPTION 'Only a transport leader can change this status' USING ERRCODE = '42501';
  END IF;

  NEW.driver_user_id := OLD.driver_user_id; NEW.driver_member_id := OLD.driver_member_id;
  NEW.tenant_id := OLD.tenant_id; NEW.created_at := OLD.created_at;
  RETURN NEW;
END $function$;

-- ===== 7. Children check-in search without names in web addresses =====
CREATE OR REPLACE FUNCTION public.children_church_family_search(_tenant_id uuid, _term text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH t AS (
    SELECT '%' || replace(replace(replace(btrim(coalesce(_term, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS pat,
           length(btrim(coalesce(_term, ''))) AS len
  )
  SELECT jsonb_build_object(
    'members', COALESCE((
      SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT m.id, m.first_name, m.last_name, m.phone, m.email
        FROM public.members m, t
        WHERE t.len >= 2 AND m.tenant_id = _tenant_id
          AND (m.first_name ILIKE t.pat OR m.last_name ILIKE t.pat OR m.phone ILIKE t.pat)
        ORDER BY m.first_name, m.last_name, m.id
        LIMIT 20
      ) x), '[]'::jsonb),
    'children', COALESCE((
      SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT c.id, c.first_name, c.last_name, c.age_group, c.allergies,
               c.primary_guardian_member_id, c.parental_consent_given
        FROM public.children c, t
        WHERE t.len >= 2 AND c.tenant_id = _tenant_id AND c.is_active IS TRUE
          AND (c.first_name ILIKE t.pat OR c.last_name ILIKE t.pat)
        ORDER BY c.first_name, c.last_name, c.id
        LIMIT 20
      ) x), '[]'::jsonb)
  );
$function$;
REVOKE ALL ON FUNCTION public.children_church_family_search(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.children_church_family_search(uuid, text) TO authenticated, service_role;