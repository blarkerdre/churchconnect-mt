-- 1) Children Church: nobody adds themselves to the team from their own profile.
CREATE OR REPLACE FUNCTION public.members_guard_children_unit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  kids text[] := ARRAY['children church','childrens church','children''s church','children','children ministry','childrens ministry','children''s ministry'];
  old_units text[] := ARRAY[]::text[];
  cleaned text;
  had_blocked boolean;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN RETURN NEW; END IF;
  IF NEW.church_unit IS NULL OR btrim(NEW.church_unit) = '' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.church_unit IS NOT DISTINCT FROM OLD.church_unit THEN RETURN NEW; END IF;
    SELECT coalesce(array_agg(lower(btrim(u))), ARRAY[]::text[]) INTO old_units
    FROM unnest(string_to_array(coalesce(OLD.church_unit, ''), ',')) AS u;
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM unnest(string_to_array(NEW.church_unit, ',')) AS u
    WHERE lower(btrim(u)) = ANY(kids) AND NOT (lower(btrim(u)) = ANY(old_units))
  ) INTO had_blocked;
  IF NOT had_blocked THEN RETURN NEW; END IF;
  IF public.is_admin(auth.uid(), NEW.tenant_id)
     OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
     OR public.is_children_church_leader(auth.uid(), NEW.tenant_id) THEN
    RETURN NEW;
  END IF;
  SELECT string_agg(btrim(x.u), ', ' ORDER BY x.ord) INTO cleaned
  FROM unnest(string_to_array(NEW.church_unit, ',')) WITH ORDINALITY AS x(u, ord)
  WHERE btrim(x.u) <> ''
    AND NOT (lower(btrim(x.u)) = ANY(kids) AND NOT (lower(btrim(x.u)) = ANY(old_units)));
  NEW.church_unit := cleaned;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.members_guard_children_unit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_members_guard_children_unit ON public.members;
CREATE TRIGGER trg_members_guard_children_unit
BEFORE INSERT OR UPDATE ON public.members
FOR EACH ROW EXECUTE FUNCTION public.members_guard_children_unit();

-- 2) Children Church team members do not see check-ins of archived children.
DROP POLICY IF EXISTS "Child checkins select" ON public.child_checkins;
CREATE POLICY "Child checkins select" ON public.child_checkins
FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid(), tenant_id)
  OR public.is_reports_officer(auth.uid(), tenant_id)
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id))
  OR (public.is_children_church_member(auth.uid(), tenant_id) AND service_date = CURRENT_DATE
      AND NOT public.child_is_archived(child_id))
);

-- 3) Sermon notes: membership of a suspended church no longer allows writing (its admins excepted).
CREATE OR REPLACE FUNCTION public.can_write_sermon_notes()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships m
      WHERE m.user_id = auth.uid()
        AND (NOT public.tenant_is_suspended(m.tenant_id) OR public.is_admin(auth.uid(), m.tenant_id))
    )
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.personal_note_overrides o
      WHERE o.user_id = auth.uid() AND o.mode = 'grant'
        AND (o.expires_at IS NULL OR o.expires_at > now())
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.personal_note_subscriptions s
        WHERE s.user_id = auth.uid()
          AND s.status IN ('active','trialing')
          AND s.current_period_end > now() - interval '3 days'
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.personal_note_overrides o
        WHERE o.user_id = auth.uid() AND o.mode = 'block'
          AND (o.expires_at IS NULL OR o.expires_at > now())
      )
    )
  )
$function$;

-- 4) Announcements: two-step verification, no repeat alerts, like totals only for reports.
DROP POLICY IF EXISTS "Require completed two-step verification" ON public.announcements;
CREATE POLICY "Require completed two-step verification" ON public.announcements
AS RESTRICTIVE FOR ALL TO authenticated
USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());

CREATE OR REPLACE FUNCTION public.notify_new_announcement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.is_published IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  -- Alert once, when the announcement is first published; later edits stay quiet.
  IF TG_OP = 'UPDATE' AND OLD.is_published IS TRUE THEN
    RETURN NEW;
  END IF;

  IF NEW.target_audience IS NULL OR NEW.target_audience = 'All' OR NEW.target_audience = 'All Members' THEN
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    SELECT tm.user_id, NEW.tenant_id, 'New Announcement', NEW.title, 'announcement', NEW.id::text, 'announcement'
    FROM public.tenant_memberships tm
    WHERE tm.tenant_id = NEW.tenant_id
      AND tm.user_id IS NOT NULL
      AND tm.user_id != COALESCE(NEW.created_by, '00000000-0000-0000-0000-000000000000');

  ELSIF NEW.target_audience = 'Leaders Only' THEN
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    SELECT DISTINCT ur.user_id, NEW.tenant_id, 'New Announcement', NEW.title, 'announcement', NEW.id::text, 'announcement'
    FROM public.user_roles ur
    WHERE ur.tenant_id = NEW.tenant_id
      AND ur.role IN ('unit_leader', 'wsf_leader', 'admin')
      AND ur.user_id != COALESCE(NEW.created_by, '00000000-0000-0000-0000-000000000000');

  ELSE
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    SELECT DISTINCT m.user_id, NEW.tenant_id, 'New Announcement', NEW.title, 'announcement', NEW.id::text, 'announcement'
    FROM public.members m
    WHERE m.tenant_id = NEW.tenant_id
      AND m.user_id IS NOT NULL
      AND m.user_id != COALESCE(NEW.created_by, '00000000-0000-0000-0000-000000000000')
      AND (
        m.church_unit ILIKE '%' || NEW.target_audience || '%'
        OR m.wsf_centre_id IN (
          SELECT wc.id FROM public.wsf_centres wc
          WHERE wc.tenant_id = NEW.tenant_id AND wc.name = NEW.target_audience
        )
      );
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.announcement_like_stats(_tenant_id uuid, _since timestamptz DEFAULT NULL)
RETURNS TABLE(announcement_id uuid, day date, likes integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT r.announcement_id, (r.created_at AT TIME ZONE 'UTC')::date, count(*)::int
  FROM public.announcement_reactions r
  JOIN public.announcements a ON a.id = r.announcement_id
  WHERE r.tenant_id = _tenant_id
    AND a.tenant_id = _tenant_id
    AND (_since IS NULL OR r.created_at >= _since)
    AND public.mfa_satisfied()
    AND (
      public.is_admin(auth.uid(), _tenant_id)
      OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR (public.is_reports_officer(auth.uid(), _tenant_id) AND a.is_published IS TRUE)
    )
  GROUP BY 1, 2
$function$;
REVOKE ALL ON FUNCTION public.announcement_like_stats(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_like_stats(uuid, timestamptz) TO authenticated, service_role;

DROP POLICY IF EXISTS "Reports officers view reactions on published" ON public.announcement_reactions;

-- 5) Visitor statistics are read through the summary functions only.
DROP POLICY IF EXISTS apv_super_admin_read ON public.analytics_page_views;

-- 6) Data downloads: no self-approval for anyone, and approval dates cannot be edited.
CREATE OR REPLACE FUNCTION public.data_export_requests_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (
      SELECT 1 FROM public.data_export_requests
      WHERE tenant_id = NEW.tenant_id AND user_id = NEW.user_id
        AND (status = 'pending'
          OR (status = 'approved' AND (expires_at IS NULL OR expires_at > now()) AND downloaded_at IS NULL))
    ) THEN
      RAISE EXCEPTION 'You already have an active data download request' USING ERRCODE = 'check_violation';
    END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.created_at := now(); NEW.updated_at := now();
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
    IF auth.uid() IS NOT NULL THEN
      NEW.user_id := OLD.user_id; NEW.tenant_id := OLD.tenant_id; NEW.member_id := OLD.member_id;
      NEW.created_at := OLD.created_at;
      -- Approval, expiry and download times are set by the system only.
      NEW.approved_at := OLD.approved_at; NEW.expires_at := OLD.expires_at; NEW.downloaded_at := OLD.downloaded_at;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        -- Nobody signs off their own download, whatever their role.
        IF NEW.status = 'approved' AND OLD.user_id = auth.uid() THEN
          RAISE EXCEPTION 'Someone else must approve your own data download request.' USING ERRCODE = 'insufficient_privilege';
        END IF;
        NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
      ELSE
        NEW.reviewed_by := OLD.reviewed_by; NEW.reviewed_at := OLD.reviewed_at;
      END IF;
    END IF;
    IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
      NEW.approved_at := now();
      NEW.expires_at := now() + interval '7 days';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$function$;

-- 7) Bible School: nobody approves their own enrolment or application, whatever their role.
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

  IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = v_member AND m.user_id = auth.uid()) THEN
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

CREATE OR REPLACE FUNCTION public.course_registrations_pin_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;

  -- Nobody records an approval for their own enrolment.
  IF NEW.status IN ('approved','enrolled','active','completed')
     AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status)
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  IF public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.is_admin(auth.uid(), NEW.tenant_id) THEN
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

CREATE OR REPLACE FUNCTION public.wofbi_applications_no_self_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_email text := lower(btrim(coalesce(NEW.email, '')));
BEGIN
  IF auth.uid() IS NULL OR NEW.status IS DISTINCT FROM 'approved' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.status = 'approved'
     AND NEW.member_id IS NOT DISTINCT FROM OLD.member_id
     AND NEW.course_id IS NOT DISTINCT FROM OLD.course_id
     AND lower(btrim(coalesce(OLD.email, ''))) = v_email THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
       SELECT 1 FROM public.members m
       WHERE m.tenant_id = NEW.tenant_id AND m.user_id = auth.uid()
         AND (m.id = NEW.member_id OR (v_email <> '' AND lower(btrim(coalesce(m.email, ''))) = v_email)))
     OR (v_email <> '' AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND lower(u.email) = v_email)) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course application' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.wofbi_applications_no_self_approval() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_a_wofbi_applications_no_self_approval ON public.wofbi_applications;
CREATE TRIGGER trg_a_wofbi_applications_no_self_approval
BEFORE INSERT OR UPDATE ON public.wofbi_applications
FOR EACH ROW EXECUTE FUNCTION public.wofbi_applications_no_self_approval();

-- 8) Attendance: check-ins people record for themselves are always labelled as such.
CREATE OR REPLACE FUNCTION public.attendance_records_pin()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN
      NEW.checked_in_at := now();
      IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
        NEW.check_in_method := 'self';
      END IF;
    END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
      NEW.member_id := OLD.member_id; NEW.session_id := OLD.session_id;
      NEW.checked_in_at := OLD.checked_in_at; NEW.check_in_method := OLD.check_in_method; NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  RETURN NEW;
END $function$;