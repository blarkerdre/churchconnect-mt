-- 1) A disabled account loses unit / home cell leader powers at once.
CREATE OR REPLACE FUNCTION public.is_unit_leader_for_session(_user_id uuid, _unit text, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_unit_leader_for_session', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.unit_leader_assignments ula
    WHERE ula.user_id = _user_id
      AND ula.tenant_id = _tenant_id
      AND lower(ula.unit_name) = lower(COALESCE(_unit, ''))
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.is_wsf_leader_for_session(_user_id uuid, _unit text, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_wsf_leader_for_session', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM user_roles ur
    WHERE ur.user_id = _user_id AND ur.role = 'wsf_leader' AND ur.tenant_id = _tenant_id
  )
  AND EXISTS (
    SELECT 1
    FROM members m
    JOIN wsf_centres wc ON wc.id = m.wsf_centre_id AND wc.tenant_id = m.tenant_id
    WHERE m.user_id = _user_id
      AND m.tenant_id = _tenant_id
      AND (wc.leader_id = m.id OR wc.host_member_id = m.id)
      AND _unit IS NOT NULL
      AND wc.name = _unit
  )
  ) END
$function$;

CREATE OR REPLACE FUNCTION public.user_leads_unit(_user_id uuid, _unit_name text, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('user_leads_unit', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.unit_leader_assignments
    WHERE user_id = _user_id
      AND lower(unit_name) = lower(_unit_name)
      AND tenant_id = _tenant_id
  )
  ) END
$function$;

-- 2) Announcements: no blanket "Home Cell" audience. The app never offers it and
--    the member feed never shows it, so direct reads must not admit it either.
CREATE OR REPLACE FUNCTION public.announcement_visible_to_me(_tenant_id uuid, _audience text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN _audience IS NULL OR btrim(_audience) = '' OR _audience IN ('All', 'All Members') THEN true
    WHEN _audience = 'Leaders Only' THEN
      EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.tenant_id = _tenant_id AND r.role IN ('unit_leader','wsf_leader'))
    WHEN _audience = 'Home Cell Leaders' THEN
      EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.tenant_id = _tenant_id AND r.role = 'wsf_leader')
    ELSE
      EXISTS (SELECT 1 FROM public.members m LEFT JOIN public.wsf_centres c ON c.id = m.wsf_centre_id
               WHERE m.user_id = auth.uid() AND m.tenant_id = _tenant_id AND (
                 lower(btrim(c.name)) = lower(btrim(_audience))
                 OR EXISTS (SELECT 1 FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) u WHERE lower(btrim(u)) = lower(btrim(_audience)))
                 OR EXISTS (SELECT 1 FROM public.wsf_centres lc WHERE lc.leader_id = m.id AND lc.tenant_id = _tenant_id AND lower(btrim(lc.name)) = lower(btrim(_audience)))))
      OR EXISTS (SELECT 1 FROM public.unit_leader_assignments ula
                  WHERE ula.user_id = auth.uid() AND ula.tenant_id = _tenant_id AND lower(btrim(ula.unit_name)) = lower(btrim(_audience)))
  END
$function$;

-- 3) A Bible School subject may only point at a course, edition and lecturer of its own church.
CREATE OR REPLACE FUNCTION public.exam_subjects_guard_tenant()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.course_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.exam_titles t WHERE t.id = NEW.course_id AND t.tenant_id IS NOT DISTINCT FROM NEW.tenant_id) THEN
    RAISE EXCEPTION 'That course belongs to a different church' USING ERRCODE = '42501';
  END IF;
  IF NEW.session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.exam_sessions s WHERE s.id = NEW.session_id AND s.tenant_id IS NOT DISTINCT FROM NEW.tenant_id) THEN
    RAISE EXCEPTION 'That edition belongs to a different church' USING ERRCODE = '42501';
  END IF;
  IF NEW.lecturer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.lecturers l WHERE l.id = NEW.lecturer_id AND l.tenant_id IS NOT DISTINCT FROM NEW.tenant_id) THEN
    RAISE EXCEPTION 'That lecturer belongs to a different church' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION public.exam_subjects_guard_tenant() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS exam_subjects_guard_tenant ON public.exam_subjects;
CREATE TRIGGER exam_subjects_guard_tenant
  BEFORE INSERT OR UPDATE OF course_id, session_id, lecturer_id, tenant_id ON public.exam_subjects
  FOR EACH ROW EXECUTE FUNCTION public.exam_subjects_guard_tenant();

-- 4) Church web addresses may only hold characters that are safe inside links and emails.
ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_slug_safe CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{0,62}$');

-- 5) Unit task text has a sensible size, whichever way the task is saved.
ALTER TABLE public.unit_tasks
  ADD CONSTRAINT unit_tasks_text_size CHECK (
    char_length(title) <= 150 AND char_length(coalesce(description, '')) <= 2000 AND char_length(unit_name) <= 120);

-- 6) Walk-in families: only the Children Church team or a church admin records a parent's permission.
DROP FUNCTION IF EXISTS public.register_walkin_family(uuid, jsonb, jsonb);
CREATE OR REPLACE FUNCTION public.register_walkin_family(_tenant_id uuid, _parent jsonb, _children jsonb, _consent jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_member_id UUID;
  v_child JSONB;
  v_child_id UUID;
  v_children_out JSONB := '[]'::jsonb;
  v_parent_first TEXT := NULLIF(trim(_parent->>'first_name'), '');
  v_parent_last  TEXT := NULLIF(trim(_parent->>'last_name'), '');
  v_parent_email TEXT := NULLIF(trim(_parent->>'email'), '');
  v_parent_phone TEXT := NULLIF(trim(_parent->>'phone'), '');
  v_parent_notes TEXT := NULLIF(trim(_parent->>'notes'), '');
  v_email_norm TEXT := lower(v_parent_email);
  v_phone_digits TEXT := regexp_replace(coalesce(v_parent_phone,''), '\D', '', 'g');
  v_phone_suffix TEXT := CASE WHEN length(v_phone_digits) >= 10 THEN right(v_phone_digits, 10) ELSE NULL END;
  v_c_given BOOLEAN := COALESCE((_consent->>'given')::boolean, false);
  v_c_photos BOOLEAN := COALESCE((_consent->>'photos')::boolean, false);
  v_c_pastoral BOOLEAN := COALESCE((_consent->>'pastoral')::boolean, true);
  v_c_emergency BOOLEAN := COALESCE((_consent->>'emergency')::boolean, false);
  v_c_notes TEXT := NULLIF(trim(_consent->>'notes'), '');
BEGIN
  IF NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'Not authorised for this tenant';
  END IF;
  -- Only the Children Church team or a church admin may record a parent's
  -- permission; an ordinary member must not be able to claim it.
  IF NOT (public.is_children_church_member(auth.uid(), _tenant_id) OR public.is_admin(auth.uid(), _tenant_id)) THEN
    RAISE EXCEPTION 'Only Children Church workers can register a walk-in family' USING ERRCODE = '42501';
  END IF;
  IF v_parent_first IS NULL OR v_parent_last IS NULL THEN
    RAISE EXCEPTION 'Parent first and last name are required';
  END IF;
  IF jsonb_typeof(_children) <> 'array' OR jsonb_array_length(_children) = 0 THEN
    RAISE EXCEPTION 'At least one child is required';
  END IF;
  IF NOT v_c_given THEN
    RAISE EXCEPTION 'Parental consent is required to register children';
  END IF;

  IF v_email_norm IS NOT NULL THEN
    SELECT id INTO v_member_id
    FROM public.members
    WHERE tenant_id = _tenant_id AND lower(email) = v_email_norm
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_member_id IS NULL AND v_phone_suffix IS NOT NULL THEN
    SELECT id INTO v_member_id
    FROM public.members
    WHERE tenant_id = _tenant_id
      AND phone IS NOT NULL
      AND right(regexp_replace(phone, '\D', '', 'g'), 10) = v_phone_suffix
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_member_id IS NOT NULL THEN
    UPDATE public.members
    SET email = COALESCE(email, v_parent_email),
        phone = COALESCE(phone, v_parent_phone)
    WHERE id = v_member_id;
  ELSE
    INSERT INTO public.members (
      tenant_id, first_name, last_name, phone, email,
      membership_status, source, notes
    ) VALUES (
      _tenant_id, v_parent_first, v_parent_last, v_parent_phone, v_parent_email,
      'Visitor'::membership_status, 'children_church_walkin', v_parent_notes
    ) RETURNING id INTO v_member_id;
  END IF;

  FOR v_child IN SELECT * FROM jsonb_array_elements(_children) LOOP
    INSERT INTO public.children (
      tenant_id, primary_guardian_member_id,
      first_name, last_name,
      date_of_birth, gender, age_group,
      allergies, medical_notes, notes,
      parental_consent_given, parental_consent_at, parental_consent_by,
      consent_photos, consent_pastoral_contact, consent_medical_emergency, consent_notes
    ) VALUES (
      _tenant_id, v_member_id,
      NULLIF(trim(v_child->>'first_name'), ''),
      NULLIF(trim(v_child->>'last_name'), ''),
      NULLIF(v_child->>'date_of_birth','')::date,
      NULLIF(v_child->>'gender',''),
      NULLIF(v_child->>'age_group',''),
      NULLIF(trim(v_child->>'allergies'), ''),
      NULLIF(trim(v_child->>'medical_notes'), ''),
      NULLIF(trim(v_child->>'notes'), ''),
      true, now(), v_member_id,
      v_c_photos, v_c_pastoral, v_c_emergency, v_c_notes
    ) RETURNING id INTO v_child_id;

    INSERT INTO public.child_guardians (tenant_id, child_id, member_id, relationship, can_pickup)
    VALUES (_tenant_id, v_child_id, v_member_id, 'Parent', true)
    ON CONFLICT (child_id, member_id) DO NOTHING;

    INSERT INTO public.consent_events (tenant_id, member_id, consent_type, granted, source)
    VALUES
      (_tenant_id, v_member_id, 'child_parental_master', true, 'children_church_walkin'),
      (_tenant_id, v_member_id, 'child_photos', v_c_photos, 'children_church_walkin'),
      (_tenant_id, v_member_id, 'child_pastoral_contact', v_c_pastoral, 'children_church_walkin'),
      (_tenant_id, v_member_id, 'child_medical_emergency', v_c_emergency, 'children_church_walkin');

    v_children_out := v_children_out || jsonb_build_object(
      'id', v_child_id,
      'first_name', v_child->>'first_name',
      'last_name', v_child->>'last_name',
      'age_group', v_child->>'age_group',
      'allergies', v_child->>'allergies'
    );
  END LOOP;

  RETURN jsonb_build_object('member_id', v_member_id, 'children', v_children_out);
END;
$function$;
REVOKE ALL ON FUNCTION public.register_walkin_family(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_walkin_family(uuid, jsonb, jsonb, jsonb) TO authenticated, service_role;

-- 7) Personal Bible Trivia: the daily quiz is set and marked by the database.
CREATE TABLE public.personal_trivia_bank (
  id integer PRIMARY KEY,
  prompt text NOT NULL,
  options jsonb NOT NULL,
  correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  reference text,
  explanation text
);
REVOKE ALL ON public.personal_trivia_bank FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.personal_trivia_bank TO service_role;
ALTER TABLE public.personal_trivia_bank ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.personal_trivia_bank IS 'Private question bank for the personal daily Bible Trivia. Read only by start_personal_trivia / submit_personal_trivia; answers never reach the browser before marking.';

CREATE OR REPLACE FUNCTION public.start_personal_trivia()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_questions jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.can_write_sermon_notes() THEN
    RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (SELECT 1 FROM public.personal_trivia_attempts a WHERE a.user_id = v_uid AND a.quiz_date = v_today) THEN
    RAISE EXCEPTION 'ALREADY_PLAYED' USING ERRCODE = 'unique_violation';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('prompt', q.prompt, 'options', q.options) ORDER BY q.k, q.id), '[]'::jsonb)
    INTO v_questions
  FROM (
    SELECT b.id, b.prompt, b.options, md5(b.id::text || ':' || v_uid::text || ':' || v_today::text) AS k
    FROM public.personal_trivia_bank b
    ORDER BY k, b.id
    LIMIT 5
  ) q;

  RETURN jsonb_build_object('quiz_date', v_today, 'questions', v_questions);
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_personal_trivia(_quiz_date date, _answers jsonb, _duration_seconds integer DEFAULT NULL::integer)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_duration integer;
  v_perfect_bonus integer;
  v_score integer;
  v_correct integer := 0;
  v_total integer := 0;
  v_selected numeric;
  v_results jsonb := '[]'::jsonb;
  v_q record;
  v_existing public.personal_trivia_streaks%ROWTYPE;
  v_new_streak integer;
  v_longest integer;
  v_total_points integer;
  v_completed integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.can_write_sermon_notes() THEN
    RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF _quiz_date IS DISTINCT FROM v_today THEN
    RAISE EXCEPTION 'QUIZ_EXPIRED' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'array' OR jsonb_array_length(_answers) > 5 THEN
    RAISE EXCEPTION 'INVALID_ANSWERS' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- The same five questions start_personal_trivia gave this person today,
  -- marked here against the private answers.
  FOR v_q IN
    SELECT (row_number() OVER (ORDER BY q.k, q.id) - 1)::int AS pos, q.correct_index, q.reference, q.explanation
    FROM (
      SELECT b.id, b.correct_index, b.reference, b.explanation,
             md5(b.id::text || ':' || v_uid::text || ':' || v_today::text) AS k
      FROM public.personal_trivia_bank b
      ORDER BY k, b.id
      LIMIT 5
    ) q
    ORDER BY 1
  LOOP
    v_total := v_total + 1;
    v_selected := CASE WHEN jsonb_typeof(_answers -> v_q.pos) = 'number' THEN (_answers ->> v_q.pos)::numeric ELSE NULL END;
    IF v_selected IS NOT NULL AND v_selected = v_q.correct_index THEN
      v_correct := v_correct + 1;
    END IF;
    v_results := v_results || jsonb_build_object(
      'index', v_q.pos,
      'selected_index', v_selected,
      'correct_index', v_q.correct_index,
      'is_correct', (v_selected IS NOT NULL AND v_selected = v_q.correct_index),
      'reference', v_q.reference,
      'explanation', v_q.explanation);
  END LOOP;

  IF v_total <> 5 THEN
    RAISE EXCEPTION 'QUIZ_UNAVAILABLE' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  v_duration := CASE
    WHEN _duration_seconds IS NULL THEN NULL
    ELSE GREATEST(0, LEAST(_duration_seconds, 3600))
  END;
  v_perfect_bonus := CASE WHEN v_correct = v_total THEN 10 ELSE 0 END;
  v_score := (v_correct * 20) + v_perfect_bonus;

  BEGIN
    INSERT INTO public.personal_trivia_attempts (
      user_id, quiz_date, correct_count, total_count, score, duration_seconds
    ) VALUES (
      v_uid, v_today, v_correct, v_total, v_score, v_duration
    );
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'ALREADY_PLAYED' USING ERRCODE = 'unique_violation';
  END;

  SELECT * INTO v_existing
  FROM public.personal_trivia_streaks
  WHERE user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    v_new_streak := 1;
    v_longest := 1;
    v_total_points := v_score;
    v_completed := 1;
    INSERT INTO public.personal_trivia_streaks (
      user_id, current_streak, longest_streak, total_points, quizzes_completed, last_played_date, updated_at
    ) VALUES (
      v_uid, v_new_streak, v_longest, v_total_points, v_completed, v_today, now()
    );
  ELSE
    IF v_existing.last_played_date = (v_today - 1) THEN
      v_new_streak := v_existing.current_streak + 1;
    ELSE
      v_new_streak := 1;
    END IF;
    v_longest := GREATEST(v_existing.longest_streak, v_new_streak);
    v_total_points := v_existing.total_points + v_score;
    v_completed := v_existing.quizzes_completed + 1;
    UPDATE public.personal_trivia_streaks
    SET current_streak = v_new_streak,
        longest_streak = v_longest,
        total_points = v_total_points,
        quizzes_completed = v_completed,
        last_played_date = v_today,
        updated_at = now()
    WHERE user_id = v_uid;
  END IF;

  RETURN jsonb_build_object(
    'quiz_date', v_today,
    'correct_count', v_correct,
    'total_count', v_total,
    'score', v_score,
    'perfect_bonus', v_perfect_bonus,
    'current_streak', v_new_streak,
    'longest_streak', v_longest,
    'total_points', v_total_points,
    'quizzes_completed', v_completed,
    'results', v_results
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.start_personal_trivia() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_personal_trivia(date, jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_personal_trivia() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_personal_trivia(date, jsonb, integer) TO authenticated;

-- The old function trusted a score sent by the browser.
DROP FUNCTION IF EXISTS public.record_personal_trivia_attempt(integer, integer, integer);
