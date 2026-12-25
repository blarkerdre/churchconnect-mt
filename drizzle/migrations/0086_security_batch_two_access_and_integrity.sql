
-- ===== 1. Password re-entry enforced by the database =====
CREATE OR REPLACE FUNCTION public.require_recent_password_for_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NOT public.password_recently_confirmed() THEN
    RAISE EXCEPTION 'Please re-enter your password to make this change.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.attendance_records_guard_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NOT public.password_recently_confirmed()
     AND EXISTS (SELECT 1 FROM public.attendance_sessions s
                 WHERE s.id = OLD.session_id AND lower(coalesce(s.status,'')) = 'closed') THEN
    RAISE EXCEPTION 'This meeting is closed. Please re-enter your password to remove attendance from it.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_wsf_zones_require_password_delete ON public.wsf_zones;
CREATE TRIGGER trg_wsf_zones_require_password_delete BEFORE DELETE ON public.wsf_zones
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_wsf_centres_require_password_delete ON public.wsf_centres;
CREATE TRIGGER trg_wsf_centres_require_password_delete BEFORE DELETE ON public.wsf_centres
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_followups_require_password_delete ON public.followups;
CREATE TRIGGER trg_followups_require_password_delete BEFORE DELETE ON public.followups
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_announcements_require_password_delete ON public.announcements;
CREATE TRIGGER trg_announcements_require_password_delete BEFORE DELETE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_attendance_sessions_require_password_delete ON public.attendance_sessions;
CREATE TRIGGER trg_attendance_sessions_require_password_delete BEFORE DELETE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_attendance_records_guard_delete ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_guard_delete BEFORE DELETE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.attendance_records_guard_delete();
DROP TRIGGER IF EXISTS trg_wofbi_attendance_records_require_password ON public.wofbi_attendance_records;
CREATE TRIGGER trg_wofbi_attendance_records_require_password BEFORE UPDATE OR DELETE ON public.wofbi_attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_change();

-- ===== 2. Suspended churches: follow-up sign-posts =====
DROP POLICY IF EXISTS "Suspended tenants restrict referrals" ON public.followup_referrals;
CREATE POLICY "Suspended tenants restrict referrals" ON public.followup_referrals AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((NOT public.tenant_is_suspended(tenant_id)) OR public.is_admin(auth.uid(), tenant_id));
DROP POLICY IF EXISTS "Suspended tenants restrict referral updates" ON public.followup_referral_updates;
CREATE POLICY "Suspended tenants restrict referral updates" ON public.followup_referral_updates AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((NOT public.tenant_is_suspended(tenant_id)) OR public.is_admin(auth.uid(), tenant_id));

-- ===== 3. Two-step verification on Bible School sessions =====
DROP POLICY IF EXISTS "Require completed two-step verification" ON public.exam_sessions;
CREATE POLICY "Require completed two-step verification" ON public.exam_sessions AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());

-- ===== 4. Teens / pre-teens self check-in =====
ALTER TABLE public.teen_self_enrolments ADD COLUMN IF NOT EXISTS claim_hash text;
ALTER TABLE public.preteen_self_enrolments ADD COLUMN IF NOT EXISTS claim_hash text;
DROP POLICY IF EXISTS teen_self_enrolments_worker_update ON public.teen_self_enrolments;
DROP POLICY IF EXISTS preteen_self_enrolments_worker_update ON public.preteen_self_enrolments;

CREATE OR REPLACE FUNCTION public.teen_self_request_enrolment(_qr_token uuid, _teen_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_session public.teen_attendance_sessions%ROWTYPE;
  v_teen public.teens%ROWTYPE;
  v_enrol_id uuid;
  v_recent int;
  v_claim text := encode(extensions.gen_random_bytes(24), 'hex');
BEGIN
  SELECT * INTO v_session FROM public.teen_attendance_sessions WHERE qr_token = _qr_token;
  IF NOT FOUND OR v_session.status <> 'open' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  SELECT * INTO v_teen FROM public.teens
    WHERE id = _teen_id AND tenant_id = v_session.tenant_id AND is_active = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_teen'); END IF;
  IF NOT COALESCE(v_teen.attendance_consent, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_consent');
  END IF;
  SELECT COUNT(*) INTO v_recent FROM public.teen_self_enrolments
    WHERE teen_id = v_teen.id AND requested_at > now() - interval '1 hour';
  IF v_recent >= 3 THEN RETURN jsonb_build_object('ok', false, 'error', 'rate_limited'); END IF;
  INSERT INTO public.teen_self_enrolments (tenant_id, teen_id, session_id, status, claim_hash)
    VALUES (v_teen.tenant_id, v_teen.id, v_session.id, 'pending',
            encode(extensions.digest(v_claim, 'sha256'::text), 'hex'))
    RETURNING id INTO v_enrol_id;
  RETURN jsonb_build_object('ok', true, 'enrolment_id', v_enrol_id, 'claim', v_claim);
END;
$function$;

CREATE OR REPLACE FUNCTION public.preteen_self_request_enrolment(_qr_token uuid, _preteen_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_session public.preteen_attendance_sessions%ROWTYPE;
  v_teen public.preteens%ROWTYPE;
  v_enrol_id uuid;
  v_recent int;
  v_claim text := encode(extensions.gen_random_bytes(24), 'hex');
BEGIN
  SELECT * INTO v_session FROM public.preteen_attendance_sessions WHERE qr_token = _qr_token;
  IF NOT FOUND OR v_session.status <> 'open' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_token');
  END IF;
  SELECT * INTO v_teen FROM public.preteens
    WHERE id = _preteen_id AND tenant_id = v_session.tenant_id AND is_active = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_preteen'); END IF;
  IF NOT COALESCE(v_teen.attendance_consent, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_consent');
  END IF;
  SELECT COUNT(*) INTO v_recent FROM public.preteen_self_enrolments
    WHERE preteen_id = v_teen.id AND requested_at > now() - interval '1 hour';
  IF v_recent >= 3 THEN RETURN jsonb_build_object('ok', false, 'error', 'rate_limited'); END IF;
  INSERT INTO public.preteen_self_enrolments (tenant_id, preteen_id, session_id, status, claim_hash)
    VALUES (v_teen.tenant_id, v_teen.id, v_session.id, 'pending',
            encode(extensions.digest(v_claim, 'sha256'::text), 'hex'))
    RETURNING id INTO v_enrol_id;
  RETURN jsonb_build_object('ok', true, 'enrolment_id', v_enrol_id, 'claim', v_claim);
END;
$function$;

CREATE OR REPLACE FUNCTION public.teen_self_approve(_enrolment_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.teen_self_enrolments%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.teen_self_enrolments WHERE id = _enrolment_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  -- Only a unit leader or church admin may vouch for a first-time PIN.
  IF auth.uid() IS NULL OR NOT public.mfa_satisfied()
     OR NOT (public.is_admin(auth.uid(), r.tenant_id) OR public.is_teens_unit_leader(auth.uid(), r.tenant_id)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF r.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'error', 'not_pending'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  UPDATE public.teen_self_enrolments
    SET status = 'approved', approved_by = auth.uid(), approved_at = now(),
        expires_at = GREATEST(expires_at, now() + interval '10 minutes')
    WHERE id = _enrolment_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.preteen_self_approve(_enrolment_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.preteen_self_enrolments%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.preteen_self_enrolments WHERE id = _enrolment_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  IF auth.uid() IS NULL OR NOT public.mfa_satisfied()
     OR NOT (public.is_admin(auth.uid(), r.tenant_id) OR public.is_children_church_leader(auth.uid(), r.tenant_id)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF r.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'error', 'not_pending'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  UPDATE public.preteen_self_enrolments
    SET status = 'approved', approved_by = auth.uid(), approved_at = now(),
        expires_at = GREATEST(expires_at, now() + interval '10 minutes')
    WHERE id = _enrolment_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

DROP FUNCTION IF EXISTS public.teen_self_set_pin(uuid, text);
CREATE OR REPLACE FUNCTION public.teen_self_set_pin(_enrolment_id uuid, _pin text, _claim text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE r public.teen_self_enrolments%ROWTYPE;
BEGIN
  IF _pin IS NULL OR length(_pin) < 4 OR length(_pin) > 6 OR _pin !~ '^[0-9]+$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_pin');
  END IF;
  SELECT * INTO r FROM public.teen_self_enrolments WHERE id = _enrolment_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  -- Only the device that asked may set the PIN (staff can see the request, not this secret).
  IF _claim IS NULL OR r.claim_hash IS NULL
     OR r.claim_hash <> encode(extensions.digest(_claim, 'sha256'::text), 'hex') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF r.status <> 'approved' THEN RETURN jsonb_build_object('ok', false, 'error', 'not_approved'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  UPDATE public.teens
    SET self_pin_hash = extensions.crypt(_pin, extensions.gen_salt('bf')),
        self_pin_set_at = now(), updated_at = now()
    WHERE id = r.teen_id;
  UPDATE public.teen_self_enrolments SET status = 'used' WHERE id = _enrolment_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;
GRANT EXECUTE ON FUNCTION public.teen_self_set_pin(uuid, text, text) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.preteen_self_set_pin(uuid, text);
CREATE OR REPLACE FUNCTION public.preteen_self_set_pin(_enrolment_id uuid, _pin text, _claim text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$
DECLARE r public.preteen_self_enrolments%ROWTYPE;
BEGIN
  IF _pin IS NULL OR length(_pin) < 4 OR length(_pin) > 6 OR _pin !~ '^[0-9]+$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_pin');
  END IF;
  SELECT * INTO r FROM public.preteen_self_enrolments WHERE id = _enrolment_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  IF _claim IS NULL OR r.claim_hash IS NULL
     OR r.claim_hash <> encode(extensions.digest(_claim, 'sha256'::text), 'hex') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF r.status <> 'approved' THEN RETURN jsonb_build_object('ok', false, 'error', 'not_approved'); END IF;
  IF r.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  UPDATE public.preteens
    SET self_pin_hash = extensions.crypt(_pin, extensions.gen_salt('bf')),
        self_pin_set_at = now(), updated_at = now()
    WHERE id = r.preteen_id;
  UPDATE public.preteen_self_enrolments SET status = 'used' WHERE id = _enrolment_id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;
GRANT EXECUTE ON FUNCTION public.preteen_self_set_pin(uuid, text, text) TO anon, authenticated, service_role;

-- ===== 5. Transport: only leaders and admins manage every booking =====
CREATE OR REPLACE FUNCTION public.is_transport_staff(_user_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF public.rpc_probe_blocked('is_transport_staff', _user_id) THEN RETURN false; END IF;
  RETURN public.has_role(_user_id, 'super_admin'::app_role)
    OR public.is_admin(_user_id, _tenant_id)
    OR EXISTS (SELECT 1 FROM public.unit_leader_assignments ula
      WHERE ula.user_id = _user_id AND ula.tenant_id = _tenant_id
        AND (ula.unit_name ILIKE '%transport%' OR ula.unit_name ILIKE '%kingdom chariot%'));
END $function$;

-- ===== 6. Children Church =====
CREATE OR REPLACE FUNCTION public.child_is_current(_child_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.children c WHERE c.id = _child_id AND c.is_active IS TRUE AND c.archived_at IS NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.child_is_current(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.child_is_current(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Children select access" ON public.children;
CREATE POLICY "Children select access" ON public.children FOR SELECT TO authenticated USING (
  public.is_admin(auth.uid(), tenant_id) OR public.is_reports_officer(auth.uid(), tenant_id)
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR (public.is_children_church_member(auth.uid(), tenant_id) AND is_active IS TRUE AND archived_at IS NULL)
  OR public.is_child_primary_guardian(auth.uid(), id, tenant_id)
  OR public.is_child_co_parent(auth.uid(), id, tenant_id)
  OR public.is_child_active_today(auth.uid(), id, tenant_id));

DROP POLICY IF EXISTS "Child guardians select" ON public.child_guardians;
CREATE POLICY "Child guardians select" ON public.child_guardians FOR SELECT TO authenticated USING (
  public.is_admin(auth.uid(), tenant_id) OR public.is_reports_officer(auth.uid(), tenant_id)
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR (public.is_children_church_member(auth.uid(), tenant_id)
      AND (public.child_is_current(child_id) OR public.is_child_active_today(auth.uid(), child_id, tenant_id)))
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id)));

DROP POLICY IF EXISTS "Child checkins select" ON public.child_checkins;
CREATE POLICY "Child checkins select" ON public.child_checkins FOR SELECT TO authenticated USING (
  public.is_admin(auth.uid(), tenant_id) OR public.is_reports_officer(auth.uid(), tenant_id)
  OR public.is_children_church_leader(auth.uid(), tenant_id)
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id))
  OR (public.is_children_church_member(auth.uid(), tenant_id) AND service_date = CURRENT_DATE));

-- Check-ins are only created by the check-in step, which sets the time and checks the parent.
DROP POLICY IF EXISTS "Workers insert checkins" ON public.child_checkins;

CREATE OR REPLACE FUNCTION public.children_pin_consent()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _me uuid;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND COALESCE(NEW.parental_consent_given, false) = COALESCE(OLD.parental_consent_given, false) THEN
    NEW.parental_consent_at := OLD.parental_consent_at;
    NEW.parental_consent_by := OLD.parental_consent_by;
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.parental_consent_given, false) THEN
    SELECT m.id INTO _me FROM public.members m
      WHERE m.user_id = auth.uid() AND m.tenant_id = NEW.tenant_id ORDER BY m.created_at LIMIT 1;
    NEW.parental_consent_at := now();
    NEW.parental_consent_by := _me;
  ELSE
    NEW.parental_consent_at := NULL;
    NEW.parental_consent_by := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_children_pin_consent ON public.children;
CREATE TRIGGER trg_children_pin_consent BEFORE INSERT OR UPDATE ON public.children
  FOR EACH ROW EXECUTE FUNCTION public.children_pin_consent();

-- ===== 7. Dashboard totals: admins only =====
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(_tenant_id uuid)
 RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE result json;
BEGIN
  IF _tenant_id IS NOT NULL AND NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'access denied for tenant %', _tenant_id;
  END IF;
  IF _tenant_id IS NULL OR NOT public.is_admin(auth.uid(), _tenant_id) OR NOT public.mfa_satisfied() THEN
    RETURN json_build_object(
      'total', 0, 'first_timers', 0, 'new_this_month', 0,
      'water_baptism', 0, 'hs_baptism', 0, 'bfc_completed', 0, 'winners_satellite', 0);
  END IF;
  SELECT json_build_object(
    'total', COUNT(*),
    'first_timers', COUNT(*) FILTER (WHERE membership_status = 'First Timer'),
    'new_this_month', COUNT(*) FILTER (
      WHERE created_at >= date_trunc('month', now())
        AND created_at <  date_trunc('month', now()) + interval '1 month'),
    'water_baptism', COUNT(*) FILTER (WHERE water_baptism IS TRUE AND membership_status = 'Active'),
    'hs_baptism', COUNT(*) FILTER (WHERE holy_spirit_baptism IS TRUE AND membership_status = 'Active'),
    'bfc_completed', COUNT(*) FILTER (WHERE bfc_completed IS TRUE AND membership_status = 'Active'),
    'winners_satellite', COUNT(*) FILTER (WHERE winners_satellite IS TRUE AND membership_status = 'Active')
  ) INTO result
  FROM public.members WHERE tenant_id = _tenant_id;
  RETURN result;
END;
$function$;

-- ===== 8. Inactive items hidden from ordinary members =====
CREATE OR REPLACE FUNCTION public.my_wsf_centre(_centre_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.wsf_centres c
    JOIN public.members m ON m.tenant_id = c.tenant_id AND m.user_id = auth.uid()
    WHERE c.id = _centre_id AND (m.wsf_centre_id = c.id OR c.leader_id = m.id OR c.host_member_id = m.id))
$$;
CREATE OR REPLACE FUNCTION public.my_course(_course_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_registrations cr
    JOIN public.members m ON m.id = cr.member_id
    WHERE cr.course_id = _course_id AND m.user_id = auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.exam_attempts ea
    JOIN public.members m ON m.id = ea.member_id
    JOIN public.exam_subjects s ON s.id = ea.subject_id
    WHERE s.course_id = _course_id AND m.user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.my_wsf_centre(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_course(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_wsf_centre(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_course(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view pickup locations" ON public.pickup_locations;
CREATE POLICY "Authenticated can view pickup locations" ON public.pickup_locations FOR SELECT TO authenticated
  USING (public.user_has_tenant_access(tenant_id) AND is_active IS TRUE);
DROP POLICY IF EXISTS "Authenticated can view exam titles" ON public.exam_titles;
CREATE POLICY "Authenticated can view exam titles" ON public.exam_titles FOR SELECT TO authenticated
  USING (public.user_has_tenant_access(tenant_id) AND (is_active IS TRUE OR public.my_course(id)));
DROP POLICY IF EXISTS "Authenticated can view exam subjects" ON public.exam_subjects;
CREATE POLICY "Authenticated can view exam subjects" ON public.exam_subjects FOR SELECT TO authenticated
  USING (public.user_has_tenant_access(tenant_id) AND (is_active IS TRUE OR public.my_course(course_id)));
DROP POLICY IF EXISTS "Authenticated can view centres" ON public.wsf_centres;
CREATE POLICY "Authenticated can view centres" ON public.wsf_centres FOR SELECT TO authenticated
  USING (public.user_has_tenant_access(tenant_id) AND (is_active IS TRUE OR public.my_wsf_centre(id)));

-- ===== 9. Home Cell reports: not every unit leader =====
DROP POLICY IF EXISTS "Admins/leaders can manage wsf reports" ON public.wsf_attendance_reports;
CREATE POLICY "Admins can manage wsf reports" ON public.wsf_attendance_reports FOR ALL TO authenticated
  USING (public.is_admin(auth.uid(), tenant_id)) WITH CHECK (public.is_admin(auth.uid(), tenant_id));
DROP POLICY IF EXISTS "Authorized can view wsf reports" ON public.wsf_attendance_reports;
CREATE POLICY "Authorized can view wsf reports" ON public.wsf_attendance_reports FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid(), tenant_id) OR public.is_home_cell_leader_for_centre(auth.uid(), centre_id, tenant_id));

-- ===== 10. Announcements =====
CREATE OR REPLACE FUNCTION public.announcement_reactions_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.created_at := now();
    -- The announcement must be one this person can see, in the same church.
    IF NOT EXISTS (SELECT 1 FROM public.announcements a
                   WHERE a.id = NEW.announcement_id AND a.tenant_id IS NOT DISTINCT FROM NEW.tenant_id) THEN
      RAISE EXCEPTION 'That announcement is not available' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

DROP POLICY IF EXISTS "Reports officers can view all" ON public.announcements;
CREATE POLICY "Reports officers can view published" ON public.announcements FOR SELECT TO authenticated
  USING (is_published = true AND public.is_reports_officer(auth.uid(), tenant_id));

-- ===== 11. Attendance integrity =====
CREATE OR REPLACE FUNCTION public.enforce_unit_attendance_eligibility()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  s_type text; s_unit text; s_tenant uuid;
  m_units text; m_tenant uuid;
BEGIN
  SELECT session_type, unit, tenant_id INTO s_type, s_unit, s_tenant
    FROM public.attendance_sessions WHERE id = NEW.session_id;
  SELECT church_unit, tenant_id INTO m_units, m_tenant FROM public.members WHERE id = NEW.member_id;

  IF s_tenant IS NOT NULL THEN
    IF m_tenant IS DISTINCT FROM s_tenant THEN
      RAISE EXCEPTION 'This person does not belong to the church holding this meeting.' USING ERRCODE = 'check_violation';
    END IF;
    NEW.tenant_id := s_tenant;
  END IF;

  IF s_type = 'Unit Meeting' AND s_unit IS NOT NULL AND length(trim(s_unit)) > 0 THEN
    IF m_units IS NULL OR NOT EXISTS (
      SELECT 1 FROM unnest(string_to_array(m_units, ',')) AS u
      WHERE lower(trim(u)) = lower(trim(s_unit))
    ) THEN
      RAISE EXCEPTION 'Member is not assigned to unit "%", cannot record attendance for this Unit Meeting.', s_unit
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.attendance_sessions_pin_author()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.created_by := auth.uid(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    NEW.created_at := OLD.created_at;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN NEW.created_by := OLD.created_by; END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.church_attendance_reports_pin_recorder()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.recorded_by := auth.uid(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    NEW.created_at := OLD.created_at;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN NEW.recorded_by := OLD.recorded_by; END IF;
  END IF;
  RETURN NEW;
END $function$;

-- ===== 12. Feedback, driver availability, join requests =====
CREATE OR REPLACE FUNCTION public.app_feedback_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.acknowledged_at := NULL; NEW.acknowledged_by := NULL; NEW.admin_response := NULL;
    RETURN NEW;
  END IF;
  NEW.tenant_id := OLD.tenant_id; NEW.user_id := OLD.user_id; NEW.created_at := OLD.created_at;
  IF OLD.tenant_id IS NULL OR NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
    NEW.acknowledged_at := OLD.acknowledged_at; NEW.acknowledged_by := OLD.acknowledged_by; NEW.admin_response := OLD.admin_response;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS trg_app_feedback_pin ON public.app_feedback;
CREATE TRIGGER trg_app_feedback_pin BEFORE INSERT OR UPDATE ON public.app_feedback
  FOR EACH ROW EXECUTE FUNCTION public.app_feedback_pin();

CREATE OR REPLACE FUNCTION public.driver_availability_pin_driver()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    -- A driver is always shown under their own member record.
    NEW.driver_member_id := (SELECT m.id FROM public.members m
      WHERE m.user_id = NEW.driver_user_id AND m.tenant_id = NEW.tenant_id ORDER BY m.created_at LIMIT 1);
    RETURN NEW;
  END IF;
  NEW.driver_user_id := OLD.driver_user_id; NEW.driver_member_id := OLD.driver_member_id;
  NEW.tenant_id := OLD.tenant_id; NEW.created_at := OLD.created_at;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS trg_driver_availability_pin_driver ON public.driver_availability;
CREATE TRIGGER trg_driver_availability_pin_driver BEFORE INSERT OR UPDATE ON public.driver_availability
  FOR EACH ROW EXECUTE FUNCTION public.driver_availability_pin_driver();

CREATE OR REPLACE FUNCTION public.unit_join_requests_pin_insert()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  NEW.created_at := now();
  IF public.is_admin(auth.uid(), NEW.tenant_id) AND NEW.status IS DISTINCT FROM 'pending' THEN
    NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
  ELSE
    NEW.reviewed_by := NULL; NEW.reviewed_at := NULL; NEW.decline_reason := NULL;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS trg_a_unit_join_requests_pin_insert ON public.unit_join_requests;
CREATE TRIGGER trg_a_unit_join_requests_pin_insert BEFORE INSERT ON public.unit_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.unit_join_requests_pin_insert();

-- ===== 13. Data download requests =====
CREATE OR REPLACE FUNCTION public.data_export_requests_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        -- Nobody signs off their own download, even a church's only admin.
        IF NEW.status = 'approved' AND OLD.user_id = auth.uid()
           AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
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

-- ===== 14. Pastoral appointments: a recorded outcome is final =====
CREATE OR REPLACE FUNCTION public.update_pastoral_appointment(_appointment_id uuid, _status text, _video_link text DEFAULT NULL::text, _location text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE _uid uuid := auth.uid(); _a public.pastoral_appointments; _member_user uuid; _link text; _loc text; _when text;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() THEN RAISE EXCEPTION 'Please sign in'; END IF;
  SELECT * INTO _a FROM public.pastoral_appointments WHERE id = _appointment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
  SELECT m.user_id INTO _member_user FROM public.members m WHERE m.id = _a.member_id;
  IF NOT (public.has_role(_uid, 'super_admin'::app_role)
          OR (public.user_has_tenant_access(_a.tenant_id) AND (_a.pastor_user_id = _uid OR public.is_admin(_uid, _a.tenant_id)))) THEN
    RAISE EXCEPTION 'Only the pastor or a church admin can update this appointment';
  END IF;
  IF _member_user = _uid THEN RAISE EXCEPTION 'You cannot record the outcome of your own appointment'; END IF;
  IF _status IS NULL OR _status NOT IN ('Scheduled','Completed','No Show') THEN RAISE EXCEPTION 'Unknown status'; END IF;
  IF _a.status = 'Cancelled' THEN RAISE EXCEPTION 'A cancelled appointment cannot be changed'; END IF;
  IF _a.status IN ('Completed','No Show') THEN
    RAISE EXCEPTION 'The outcome of this appointment has already been recorded and cannot be changed';
  END IF;
  IF _status IN ('Completed','No Show') AND _a.starts_at > now() THEN
    RAISE EXCEPTION 'This can only be recorded once the appointment time has come';
  END IF;
  _link := nullif(btrim(coalesce(_video_link, '')), '');
  _loc := nullif(btrim(coalesce(_location, '')), '');
  UPDATE public.pastoral_appointments SET status = _status, video_link = _link, location = _loc WHERE id = _a.id;
  IF _member_user IS NOT NULL AND _status = 'Scheduled'
     AND (_link IS DISTINCT FROM _a.video_link OR _loc IS DISTINCT FROM _a.location) THEN
    _when := to_char(_a.starts_at AT TIME ZONE public.pastoral_tz(_a.tenant_id), 'Dy DD Mon YYYY "at" HH24:MI');
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    VALUES (_member_user, _a.tenant_id, 'Your appointment details were updated',
            _when || ' - ' || coalesce(_loc, CASE WHEN _link IS NOT NULL THEN 'video link added' ELSE 'details changed' END),
            'pastoral_care', _a.id, 'pastoral_appointments');
    PERFORM public.dispatch_pastoral_appointment_notice(_a.id, _a.tenant_id, 'updated', _uid);
  END IF;
END $function$;

-- ===== 15. New church sign-up: owner role only after the email is confirmed =====
CREATE TABLE IF NOT EXISTS public.pending_tenant_owners (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pending_tenant_owners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pending_tenant_owners FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pending_tenant_owners TO service_role;
CREATE INDEX IF NOT EXISTS pending_tenant_owners_user_idx ON public.pending_tenant_owners(user_id);

CREATE OR REPLACE FUNCTION public.dispatch_new_tenant_notice(_tenant uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE _token text;
BEGIN
  SELECT token INTO _token FROM public.internal_job_tokens WHERE name = 'scheduler';
  IF _token IS NOT NULL THEN
    PERFORM net.http_post(
      url := 'https://qfordhikmtgedfybktjg.supabase.co/functions/v1/register-tenant',
      headers := jsonb_build_object('Content-Type','application/json','x-job-token',_token),
      body := jsonb_build_object('task','owner_confirmed','tenant_id',_tenant));
  END IF;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'New church notice not queued: %', SQLERRM;
END $function$;
REVOKE EXECUTE ON FUNCTION public.dispatch_new_tenant_notice(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  inv record;
  tm record;
  _signup_tenant uuid;
BEGIN
  IF NEW.email IS NULL THEN RETURN NEW; END IF;

  -- The person who registered a church becomes its owner once the email is proven.
  FOR tm IN
    SELECT p.tenant_id FROM public.pending_tenant_owners p
    JOIN public.tenants t ON t.id = p.tenant_id
    WHERE p.user_id = NEW.id
      AND NOT EXISTS (SELECT 1 FROM public.tenant_memberships m WHERE m.tenant_id = p.tenant_id AND m.role = 'owner')
  LOOP
    INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
    VALUES (tm.tenant_id, NEW.id, 'owner')
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = 'owner';
    INSERT INTO public.user_roles (user_id, role, tenant_id)
    VALUES (NEW.id, 'admin', tm.tenant_id)
    ON CONFLICT (user_id, role, tenant_id) DO NOTHING;
    PERFORM public.dispatch_new_tenant_notice(tm.tenant_id);
  END LOOP;
  DELETE FROM public.pending_tenant_owners WHERE user_id = NEW.id;

  -- Join the church they signed up for, now that the email is proven.
  IF NOT EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = NEW.id) THEN
    SELECT p.tenant_id INTO _signup_tenant
    FROM public.profiles p
    JOIN public.tenants t ON t.id = p.tenant_id AND t.is_archived IS NOT TRUE
    WHERE p.user_id = NEW.id;

    IF _signup_tenant IS NOT NULL THEN
      INSERT INTO public.tenant_memberships (user_id, tenant_id, role)
      VALUES (NEW.id, _signup_tenant, 'member'::tenant_role)
      ON CONFLICT (user_id, tenant_id) DO NOTHING;
      INSERT INTO public.user_roles (user_id, role, tenant_id)
      VALUES (NEW.id, 'member', _signup_tenant)
      ON CONFLICT (user_id, role, tenant_id) DO NOTHING;
    END IF;
  END IF;

  -- Apply pending invitations for churches this account belongs to.
  FOR inv IN
    SELECT ti.id, ti.tenant_id, ti.role
    FROM public.tenant_invitations ti
    JOIN public.tenant_memberships m ON m.tenant_id = ti.tenant_id AND m.user_id = NEW.id
    WHERE lower(ti.email) = lower(NEW.email)
      AND ti.status = 'pending'
      AND (ti.expires_at IS NULL OR ti.expires_at > now())
    ORDER BY ti.created_at DESC
  LOOP
    UPDATE public.tenant_memberships
       SET role = COALESCE(inv.role, 'member')::tenant_role
     WHERE user_id = NEW.id AND tenant_id = inv.tenant_id AND role = 'member';
    UPDATE public.tenant_invitations SET status = 'accepted', accepted_at = now() WHERE id = inv.id;
  END LOOP;

  -- Link the matching unclaimed member record in each of those churches.
  FOR tm IN SELECT tenant_id FROM public.tenant_memberships WHERE user_id = NEW.id LOOP
    UPDATE public.members SET user_id = NEW.id
    WHERE id = (
      SELECT id FROM public.members
      WHERE lower(email) = lower(NEW.email) AND tenant_id = tm.tenant_id AND user_id IS NULL
      ORDER BY created_at DESC LIMIT 1
    )
    AND NOT EXISTS (SELECT 1 FROM public.members WHERE user_id = NEW.id AND tenant_id = tm.tenant_id);
  END LOOP;

  RETURN NEW;
END;
$function$;
