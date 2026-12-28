-- 1. Attendance: someone else's check-in can never be labelled "self"
CREATE OR REPLACE FUNCTION public.attendance_records_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE
  _own boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    _own := EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid());
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN
      NEW.checked_in_at := now();
      IF _own THEN NEW.check_in_method := 'self'; END IF;
    END IF;
    IF NOT _own AND NEW.check_in_method = 'self' THEN
      NEW.check_in_method := 'manual';
    END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
      NEW.member_id := OLD.member_id; NEW.session_id := OLD.session_id;
      NEW.checked_in_at := OLD.checked_in_at; NEW.check_in_method := OLD.check_in_method; NEW.created_at := OLD.created_at;
    ELSIF NEW.check_in_method = 'self' AND OLD.check_in_method IS DISTINCT FROM 'self'
       AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
      NEW.check_in_method := OLD.check_in_method;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- 2. Church units: password needed to delete
DROP TRIGGER IF EXISTS trg_church_units_require_password_delete ON public.church_units;
CREATE TRIGGER trg_church_units_require_password_delete
  BEFORE DELETE ON public.church_units
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();

-- 3. Announcements: reports officers get a text-free list instead of full rows
DROP POLICY IF EXISTS "Reports officers can view published" ON public.announcements;

CREATE OR REPLACE FUNCTION public.announcement_report_list(_tenant_id uuid)
 RETURNS TABLE(id uuid, title text, target_audience text, created_at timestamptz, publish_date timestamptz, is_published boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT a.id, a.title, a.target_audience, a.created_at, a.publish_date, a.is_published
  FROM public.announcements a
  WHERE a.tenant_id = _tenant_id
    AND auth.uid() IS NOT NULL
    AND public.mfa_satisfied()
    AND (
      public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR public.is_admin(auth.uid(), _tenant_id)
      OR (a.is_published = true
          AND NOT public.tenant_is_suspended(_tenant_id)
          AND public.user_has_tenant_access(_tenant_id)
          AND public.is_reports_officer(auth.uid(), _tenant_id))
    )
  ORDER BY a.created_at DESC
$function$;
REVOKE ALL ON FUNCTION public.announcement_report_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_report_list(uuid) TO authenticated, service_role;

-- 4. Exam subjects: switched-off subjects only for people who sat them
CREATE OR REPLACE FUNCTION public.my_attempted_subject(_subject_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_attempts ea
    JOIN public.members m ON m.id = ea.member_id
    WHERE ea.subject_id = _subject_id AND m.user_id = auth.uid())
$function$;
REVOKE ALL ON FUNCTION public.my_attempted_subject(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_attempted_subject(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view exam subjects" ON public.exam_subjects;
CREATE POLICY "Authenticated can view exam subjects" ON public.exam_subjects
  FOR SELECT TO authenticated
  USING (public.user_has_tenant_access(tenant_id) AND ((is_active IS TRUE) OR public.my_attempted_subject(id)));

-- 5. Bible School deletions: admin of that same church only
CREATE OR REPLACE FUNCTION public.delete_bible_school_registration_only(_registration_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid;
  v_member_id uuid;
  v_course_id uuid;
  v_uid uuid := auth.uid();
  v_training_types text[];
  v_subject_ids uuid[];
  v_del_answers int := 0;
  v_del_attempts int := 0;
  v_del_completions int := 0;
  v_del_ratings int := 0;
  v_del_registrations int := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT tenant_id, member_id, course_id
    INTO v_tenant_id, v_member_id, v_course_id
    FROM public.course_registrations WHERE id = _registration_id;
  IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'Registration not found'; END IF;

  -- Admin of this very church (or a platform admin); a role in another church does not count.
  IF NOT public.is_admin(v_uid, v_tenant_id) THEN RAISE EXCEPTION 'Not authorised'; END IF;

  SELECT ARRAY(SELECT name FROM public.exam_titles WHERE id = v_course_id AND tenant_id = v_tenant_id)
    INTO v_training_types;
  SELECT ARRAY(SELECT id FROM public.exam_subjects WHERE course_id = v_course_id AND tenant_id = v_tenant_id)
    INTO v_subject_ids;

  WITH del AS (
    DELETE FROM public.exam_answers ea
    WHERE ea.attempt_id IN (
      SELECT id FROM public.exam_attempts
      WHERE member_id = v_member_id AND tenant_id = v_tenant_id
        AND ((v_subject_ids IS NOT NULL AND subject_id = ANY(v_subject_ids))
          OR (v_training_types IS NOT NULL AND training_type = ANY(v_training_types)))
    )
    RETURNING 1
  ) SELECT count(*) INTO v_del_answers FROM del;

  WITH del AS (
    DELETE FROM public.exam_attempts
    WHERE member_id = v_member_id AND tenant_id = v_tenant_id
      AND ((v_subject_ids IS NOT NULL AND subject_id = ANY(v_subject_ids))
        OR (v_training_types IS NOT NULL AND training_type = ANY(v_training_types)))
    RETURNING 1
  ) SELECT count(*) INTO v_del_attempts FROM del;

  WITH del AS (
    DELETE FROM public.lecturer_ratings
    WHERE member_id = v_member_id AND tenant_id = v_tenant_id AND course_id = v_course_id
    RETURNING 1
  ) SELECT count(*) INTO v_del_ratings FROM del;

  WITH del AS (
    DELETE FROM public.training_completions
    WHERE member_id = v_member_id AND tenant_id = v_tenant_id
      AND training_type = ANY(v_training_types)
    RETURNING 1
  ) SELECT count(*) INTO v_del_completions FROM del;

  WITH del AS (
    DELETE FROM public.course_registrations
    WHERE id = _registration_id AND tenant_id = v_tenant_id
    RETURNING 1
  ) SELECT count(*) INTO v_del_registrations FROM del;

  INSERT INTO public.audit_log (user_id, tenant_id, action, entity_type, entity_id, details)
  VALUES (v_uid, v_tenant_id, 'course_registration.deleted', 'course_registrations', _registration_id,
    jsonb_build_object(
      'scope','registration_only',
      'answers', v_del_answers,
      'attempts', v_del_attempts,
      'ratings', v_del_ratings,
      'completions', v_del_completions,
      'registrations', v_del_registrations
    ));

  RETURN jsonb_build_object(
    'answers', v_del_answers,
    'attempts', v_del_attempts,
    'ratings', v_del_ratings,
    'completions', v_del_completions,
    'registrations', v_del_registrations
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_bible_school_application_only(_application_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid;
  v_uid uuid := auth.uid();
  v_deleted int := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT tenant_id INTO v_tenant_id FROM public.wofbi_applications WHERE id = _application_id;
  IF v_tenant_id IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;

  IF NOT public.is_admin(v_uid, v_tenant_id) THEN RAISE EXCEPTION 'Not authorised'; END IF;

  WITH del AS (
    DELETE FROM public.wofbi_applications
    WHERE id = _application_id AND tenant_id = v_tenant_id
    RETURNING 1
  ) SELECT count(*) INTO v_deleted FROM del;

  INSERT INTO public.audit_log (user_id, tenant_id, action, entity_type, entity_id, details)
  VALUES (v_uid, v_tenant_id, 'wofbi_application.deleted', 'wofbi_applications', _application_id,
    jsonb_build_object('scope','application_only'));

  RETURN jsonb_build_object('applications', v_deleted);
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_bible_school_registration_only(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_bible_school_application_only(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_bible_school_registration_only(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_bible_school_application_only(uuid) TO authenticated, service_role;

-- 6. Feedback: only the author changes the rating or comment
CREATE OR REPLACE FUNCTION public.app_feedback_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.acknowledged_at := NULL; NEW.acknowledged_by := NULL; NEW.admin_response := NULL;
    RETURN NEW;
  END IF;
  NEW.tenant_id := OLD.tenant_id; NEW.user_id := OLD.user_id; NEW.created_at := OLD.created_at;
  IF auth.uid() IS DISTINCT FROM OLD.user_id THEN
    NEW.rating := OLD.rating; NEW.comment := OLD.comment;
  END IF;
  IF OLD.tenant_id IS NULL OR NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
    NEW.acknowledged_at := OLD.acknowledged_at; NEW.acknowledged_by := OLD.acknowledged_by; NEW.admin_response := OLD.admin_response;
  END IF;
  RETURN NEW;
END $function$;

-- 7. Referrals: the assigned leader must still belong to the church
CREATE OR REPLACE FUNCTION public.is_assigned_referral_leader_for_member(_user_id uuid, _member_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_assigned_referral_leader_for_member', _user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1
    FROM public.followup_referrals r
    WHERE r.assigned_leader_id = _user_id
      AND r.member_id = _member_id
      AND r.tenant_id = _tenant_id
      AND r.status <> 'closed'
  )
  AND EXISTS (
    SELECT 1 FROM public.tenant_memberships tm
    WHERE tm.user_id = _user_id AND tm.tenant_id = _tenant_id
  )
  ) END
$function$;

-- 8. Meeting report notes: kept in a private store
CREATE TABLE IF NOT EXISTS public.attendance_session_reports (
  session_id uuid PRIMARY KEY REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  notes text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attendance_session_reports_tenant_idx ON public.attendance_session_reports (tenant_id);
REVOKE ALL ON public.attendance_session_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.attendance_session_reports TO service_role;
ALTER TABLE public.attendance_session_reports ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.attendance_session_reports IS 'Server-only: meeting report notes. Read through attendance_session_note().';

ALTER TABLE public.attendance_sessions DISABLE TRIGGER USER;
INSERT INTO public.attendance_session_reports (session_id, tenant_id, notes)
  SELECT id, tenant_id, notes FROM public.attendance_sessions
  WHERE notes IS NOT NULL AND btrim(notes) <> '' AND tenant_id IS NOT NULL
  ON CONFLICT (session_id) DO NOTHING;
UPDATE public.attendance_sessions SET notes = NULL WHERE notes IS NOT NULL AND tenant_id IS NOT NULL;
ALTER TABLE public.attendance_sessions ENABLE TRIGGER USER;

COMMENT ON COLUMN public.attendance_sessions.notes IS 'DEPRECATED for reading: a trigger moves saved notes to attendance_session_reports and blanks this column.';

CREATE OR REPLACE FUNCTION public.attendance_sessions_stash_notes()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.notes IS NULL OR NEW.tenant_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF btrim(NEW.notes) <> '' THEN
      INSERT INTO public.attendance_session_reports (session_id, tenant_id, notes)
      VALUES (NEW.id, NEW.tenant_id, NEW.notes)
      ON CONFLICT (session_id) DO UPDATE SET notes = EXCLUDED.notes, updated_at = now();
    END IF;
    NEW.notes := NULL;
    RETURN NEW;
  END IF;
  -- AFTER INSERT: the meeting row exists now, so the note can be filed and blanked.
  IF btrim(NEW.notes) <> '' THEN
    INSERT INTO public.attendance_session_reports (session_id, tenant_id, notes)
    VALUES (NEW.id, NEW.tenant_id, NEW.notes)
    ON CONFLICT (session_id) DO UPDATE SET notes = EXCLUDED.notes, updated_at = now();
  END IF;
  ALTER TABLE public.attendance_sessions DISABLE TRIGGER trg_audit_attendance_sessions;
  RETURN NULL;
END $function$;