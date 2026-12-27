-- 1. Exam marking change log ---------------------------------------------
CREATE TABLE public.exam_marking_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subject_id uuid,
  training_type text,
  changed_by uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exam_marking_changes_lookup_idx ON public.exam_marking_changes (tenant_id, changed_by, subject_id, training_type);
REVOKE ALL ON public.exam_marking_changes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.exam_marking_changes TO service_role;
ALTER TABLE public.exam_marking_changes ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.exam_marking_changes IS 'Who set up or changed the marking of an exam. Server-only; read by grade-exam so nobody earns a result from an exam they changed.';

CREATE OR REPLACE FUNCTION public.exam_marking_change_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tenant uuid;
  v_subject uuid;
  v_type text;
  v_qid uuid;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;

  IF TG_TABLE_NAME = 'exam_questions' THEN
    IF TG_OP = 'UPDATE'
       AND NEW.points IS NOT DISTINCT FROM OLD.points
       AND NEW.subject_id IS NOT DISTINCT FROM OLD.subject_id
       AND NEW.training_type IS NOT DISTINCT FROM OLD.training_type
       AND NEW.question_type IS NOT DISTINCT FROM OLD.question_type
       AND NEW.question_text IS NOT DISTINCT FROM OLD.question_text
       AND NEW.option_a IS NOT DISTINCT FROM OLD.option_a
       AND NEW.option_b IS NOT DISTINCT FROM OLD.option_b
       AND NEW.option_c IS NOT DISTINCT FROM OLD.option_c
       AND NEW.option_d IS NOT DISTINCT FROM OLD.option_d THEN
      RETURN NULL;
    END IF;
    IF TG_OP = 'DELETE' THEN
      v_tenant := OLD.tenant_id; v_subject := OLD.subject_id; v_type := OLD.training_type;
    ELSE
      v_tenant := NEW.tenant_id; v_subject := NEW.subject_id; v_type := NEW.training_type;
    END IF;

  ELSIF TG_TABLE_NAME = 'exam_question_answers' THEN
    IF TG_OP = 'UPDATE' AND NEW.correct_answer IS NOT DISTINCT FROM OLD.correct_answer THEN RETURN NULL; END IF;
    IF TG_OP = 'DELETE' THEN v_qid := OLD.question_id; ELSE v_qid := NEW.question_id; END IF;
    SELECT q.tenant_id, q.subject_id, q.training_type INTO v_tenant, v_subject, v_type
      FROM public.exam_questions q WHERE q.id = v_qid;

  ELSIF TG_TABLE_NAME = 'exam_subjects' THEN
    IF NEW.pass_mark_percentage IS NOT DISTINCT FROM OLD.pass_mark_percentage THEN RETURN NULL; END IF;
    v_tenant := NEW.tenant_id; v_subject := NEW.id; v_type := NULL;

  ELSIF TG_TABLE_NAME = 'exam_titles' THEN
    IF NEW.pass_mark_percentage IS NOT DISTINCT FROM OLD.pass_mark_percentage
       AND NEW.name IS NOT DISTINCT FROM OLD.name THEN RETURN NULL; END IF;
    v_tenant := NEW.tenant_id; v_subject := NULL; v_type := NEW.name;
  END IF;

  IF v_tenant IS NULL THEN RETURN NULL; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.exam_marking_changes c
    WHERE c.tenant_id = v_tenant AND c.changed_by = v_uid
      AND c.subject_id IS NOT DISTINCT FROM v_subject
      AND c.training_type IS NOT DISTINCT FROM v_type) THEN
    INSERT INTO public.exam_marking_changes (tenant_id, subject_id, training_type, changed_by)
    VALUES (v_tenant, v_subject, v_type, v_uid);
  ELSE
    UPDATE public.exam_marking_changes c SET changed_at = now()
    WHERE c.tenant_id = v_tenant AND c.changed_by = v_uid
      AND c.subject_id IS NOT DISTINCT FROM v_subject
      AND c.training_type IS NOT DISTINCT FROM v_type;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.exam_marking_change_log() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_exam_questions_marking_log AFTER INSERT OR UPDATE OR DELETE ON public.exam_questions
  FOR EACH ROW EXECUTE FUNCTION public.exam_marking_change_log();
CREATE TRIGGER trg_exam_question_answers_marking_log AFTER INSERT OR UPDATE OR DELETE ON public.exam_question_answers
  FOR EACH ROW EXECUTE FUNCTION public.exam_marking_change_log();
CREATE TRIGGER trg_exam_subjects_marking_log AFTER UPDATE ON public.exam_subjects
  FOR EACH ROW EXECUTE FUNCTION public.exam_marking_change_log();
CREATE TRIGGER trg_exam_titles_marking_log AFTER UPDATE ON public.exam_titles
  FOR EACH ROW EXECUTE FUNCTION public.exam_marking_change_log();

-- 2. Course deletes need a recently confirmed password ---------------------
CREATE TRIGGER trg_exam_titles_require_password_delete BEFORE DELETE ON public.exam_titles
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();

-- 3. Unit leaders can't move a meeting's date -------------------------------
CREATE OR REPLACE FUNCTION public.attendance_sessions_pin_author()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.created_by := auth.uid(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    NEW.created_at := OLD.created_at;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
      NEW.created_by := OLD.created_by;
      NEW.session_date := OLD.session_date;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- 4. Like counts only for announcements the caller can see ------------------
CREATE OR REPLACE FUNCTION public.announcement_like_count(_announcement_id uuid)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE WHEN EXISTS (
      SELECT 1 FROM public.announcements a
      WHERE a.id = _announcement_id
        AND public.user_has_tenant_access(a.tenant_id)
        AND (public.is_admin(auth.uid(), a.tenant_id)
             OR a.created_by = auth.uid()
             OR (a.is_published = true
                 AND NOT public.tenant_is_suspended(a.tenant_id)
                 AND (public.announcement_visible_to_me(a.tenant_id, a.target_audience)
                      OR public.is_reports_officer(auth.uid(), a.tenant_id)))))
    THEN (SELECT count(*)::int FROM public.announcement_reactions r WHERE r.announcement_id = _announcement_id)
    ELSE 0 END
$$;

-- 5. Announcement created date is set by the system -------------------------
CREATE OR REPLACE FUNCTION public.announcements_pin_created()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.tenant_id := OLD.tenant_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_announcements_pin_created BEFORE INSERT OR UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.announcements_pin_created();

-- 6. Unit helpers only see active teens / pre-teens -------------------------
CREATE POLICY "Inactive teens hidden from unit helpers" ON public.teens
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    is_active IS NOT FALSE
    OR public.is_admin(auth.uid(), tenant_id)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_teens_unit_leader(auth.uid(), tenant_id)
    OR EXISTS (SELECT 1 FROM public.members m
               WHERE m.id = teens.primary_guardian_member_id AND m.user_id = auth.uid() AND m.tenant_id = teens.tenant_id)
  );
CREATE POLICY "Inactive preteens hidden from unit helpers" ON public.preteens
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    is_active IS NOT FALSE
    OR public.is_admin(auth.uid(), tenant_id)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.is_children_church_leader(auth.uid(), tenant_id)
    OR EXISTS (SELECT 1 FROM public.members m
               WHERE m.id = preteens.primary_guardian_member_id AND m.user_id = auth.uid() AND m.tenant_id = preteens.tenant_id)
  );

-- 7. Reviewer and review date are stamped by the system ---------------------
CREATE OR REPLACE FUNCTION public.wofbi_applications_pin_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('approved','rejected') AND public.is_admin(auth.uid(), NEW.tenant_id) THEN
      NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
    ELSE
      NEW.reviewed_by := NULL; NEW.reviewed_at := NULL;
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
  ELSE
    NEW.reviewed_by := OLD.reviewed_by; NEW.reviewed_at := OLD.reviewed_at;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_wofbi_applications_pin_review BEFORE INSERT OR UPDATE ON public.wofbi_applications
  FOR EACH ROW EXECUTE FUNCTION public.wofbi_applications_pin_review();

CREATE OR REPLACE FUNCTION public.course_registrations_pin_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_admin boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;

  -- Nobody records an approval for their own enrolment.
  IF NEW.status IN ('approved','enrolled','active','completed')
     AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status)
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  v_admin := public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.is_admin(auth.uid(), NEW.tenant_id);

  -- Who approved and when is stamped once, when the decision is made.
  IF TG_OP = 'INSERT' THEN
    IF v_admin AND NEW.status = 'approved' THEN
      NEW.approved_by := auth.uid(); NEW.approved_at := now();
    ELSE
      NEW.approved_by := NULL; NEW.approved_at := NULL;
    END IF;
  ELSIF v_admin AND NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    NEW.approved_by := auth.uid(); NEW.approved_at := now();
  ELSE
    NEW.approved_by := OLD.approved_by; NEW.approved_at := OLD.approved_at;
  END IF;

  IF v_admin THEN RETURN NEW; END IF;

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
END $$;

-- 8. Picture texts: check who uploaded the picture --------------------------
CREATE OR REPLACE FUNCTION public.sms_media_uploaded_by(_path text, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'storage'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'sms-media' AND o.name = _path
      AND (o.owner_id = _user_id::text OR o.owner = _user_id))
$$;
REVOKE ALL ON FUNCTION public.sms_media_uploaded_by(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sms_media_uploaded_by(text, uuid) TO service_role;