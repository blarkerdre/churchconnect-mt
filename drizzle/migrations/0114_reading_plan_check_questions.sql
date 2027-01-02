CREATE TABLE public.personal_reading_check_bank (
  id integer PRIMARY KEY,
  plan_id text NOT NULL,
  day_number integer NOT NULL CHECK (day_number >= 1),
  prompt text NOT NULL,
  options jsonb NOT NULL,
  correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  reference text
);
CREATE INDEX personal_reading_check_bank_day_idx ON public.personal_reading_check_bank (plan_id, day_number);
REVOKE ALL ON public.personal_reading_check_bank FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.personal_reading_check_bank TO service_role;
ALTER TABLE public.personal_reading_check_bank ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.personal_reading_check_bank IS 'Private answers for reading plan check questions. Read only by start_/submit_personal_reading_check.';

CREATE TABLE public.personal_reading_checks (
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  day_number integer NOT NULL CHECK (day_number >= 1),
  question_ids integer[] NOT NULL,
  issued_on date NOT NULL,
  tries integer NOT NULL DEFAULT 0,
  is_open boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id, day_number)
);
REVOKE ALL ON public.personal_reading_checks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.personal_reading_checks TO service_role;
ALTER TABLE public.personal_reading_checks ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.personal_reading_checks IS 'Which check questions a person was given for a reading and how many tries they used today. Written only by the check functions.';

CREATE OR REPLACE FUNCTION public.start_personal_reading_check(_plan text, _day integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_len integer := public.personal_reading_plan_length(_plan);
  v_row public.personal_reading_checks%ROWTYPE;
  v_found boolean;
  v_tries integer := 0;
  v_prev integer[] := '{}';
  v_ids integer[];
  v_questions jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF v_len IS NULL OR _day IS NULL OR _day < 1 OR _day > v_len THEN
    RAISE EXCEPTION 'INVALID_DAY' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('personal_reading:' || v_uid::text, 0));
  IF EXISTS (SELECT 1 FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.plan_id = _plan AND d.day_number = _day) THEN
    RETURN jsonb_build_object('already_read', true, 'questions', '[]'::jsonb, 'tries_left', 0);
  END IF;
  IF (SELECT count(*) FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.completed_on = v_today) >= 10 THEN
    RAISE EXCEPTION 'DAILY_LIMIT' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_row FROM public.personal_reading_checks c
  WHERE c.user_id = v_uid AND c.plan_id = _plan AND c.day_number = _day;
  v_found := FOUND;
  IF v_found THEN
    v_prev := v_row.question_ids;
    IF v_row.issued_on = v_today THEN v_tries := v_row.tries; END IF;
  END IF;

  IF v_found AND v_row.issued_on = v_today AND v_row.is_open THEN
    -- Reopening the check shows the same questions, so nobody can shop for easier ones.
    v_ids := v_row.question_ids;
  ELSE
    IF v_tries >= 3 THEN RAISE EXCEPTION 'CHECK_TRIES_USED' USING ERRCODE = 'check_violation'; END IF;
    SELECT array_agg(q.id ORDER BY q.seen, q.k, q.id) INTO v_ids
    FROM (
      SELECT b.id, (b.id = ANY (v_prev)) AS seen,
             md5(b.id::text || ':' || v_uid::text || ':' || v_today::text || ':' || v_tries::text) AS k
      FROM public.personal_reading_check_bank b
      WHERE b.plan_id = _plan AND b.day_number = _day
      ORDER BY 2, 3, 1
      LIMIT 2
    ) q;
    IF v_ids IS NULL OR array_length(v_ids, 1) <> 2 THEN
      RAISE EXCEPTION 'CHECK_UNAVAILABLE' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    INSERT INTO public.personal_reading_checks (user_id, plan_id, day_number, question_ids, issued_on, tries, is_open, updated_at)
    VALUES (v_uid, _plan, _day, v_ids, v_today, v_tries, true, now())
    ON CONFLICT (user_id, plan_id, day_number) DO UPDATE
      SET question_ids = EXCLUDED.question_ids, issued_on = EXCLUDED.issued_on, tries = EXCLUDED.tries, is_open = true, updated_at = now();
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object('prompt', b.prompt, 'options', b.options) ORDER BY u.ord), '[]'::jsonb)
    INTO v_questions
  FROM unnest(v_ids) WITH ORDINALITY AS u(id, ord)
  JOIN public.personal_reading_check_bank b ON b.id = u.id;

  RETURN jsonb_build_object('already_read', false, 'questions', v_questions, 'tries_left', 3 - v_tries);
END $function$;

CREATE OR REPLACE FUNCTION public.submit_personal_reading_check(_plan text, _day integer, _answers jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_row public.personal_reading_checks%ROWTYPE;
  v_q record;
  v_selected numeric;
  v_ok boolean;
  v_all boolean := true;
  v_total integer := 0;
  v_marks jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF _answers IS NULL OR jsonb_typeof(_answers) <> 'array' OR jsonb_array_length(_answers) > 2 THEN
    RAISE EXCEPTION 'INVALID_ANSWERS' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('personal_reading:' || v_uid::text, 0));
  IF EXISTS (SELECT 1 FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.plan_id = _plan AND d.day_number = _day) THEN
    RETURN jsonb_build_object('passed', true, 'results', '[]'::jsonb, 'tries_left', 0);
  END IF;

  SELECT * INTO v_row FROM public.personal_reading_checks c
  WHERE c.user_id = v_uid AND c.plan_id = _plan AND c.day_number = _day;
  -- Only the questions given today, and only once: a marked set cannot be handed in again.
  IF NOT FOUND OR NOT v_row.is_open OR v_row.issued_on <> v_today THEN
    RAISE EXCEPTION 'CHECK_EXPIRED' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  FOR v_q IN
    SELECT (u.ord - 1)::int AS pos, b.correct_index
    FROM unnest(v_row.question_ids) WITH ORDINALITY AS u(id, ord)
    JOIN public.personal_reading_check_bank b ON b.id = u.id
    ORDER BY u.ord
  LOOP
    v_total := v_total + 1;
    v_selected := CASE WHEN jsonb_typeof(_answers -> v_q.pos) = 'number' THEN (_answers ->> v_q.pos)::numeric ELSE NULL END;
    v_ok := v_selected IS NOT NULL AND v_selected = v_q.correct_index;
    v_all := v_all AND v_ok;
    v_marks := v_marks || to_jsonb(v_ok);
  END LOOP;
  IF v_total <> 2 THEN RAISE EXCEPTION 'CHECK_UNAVAILABLE' USING ERRCODE = 'invalid_parameter_value'; END IF;

  IF v_all THEN
    PERFORM public.mark_personal_reading_day(_plan, _day);
    DELETE FROM public.personal_reading_checks c WHERE c.user_id = v_uid AND c.plan_id = _plan AND c.day_number = _day;
    RETURN jsonb_build_object('passed', true, 'results', v_marks, 'tries_left', 3 - v_row.tries);
  END IF;

  UPDATE public.personal_reading_checks c
  SET tries = v_row.tries + 1, is_open = false, updated_at = now()
  WHERE c.user_id = v_uid AND c.plan_id = _plan AND c.day_number = _day;
  -- The right answers are never sent back: the next try asks different questions.
  RETURN jsonb_build_object('passed', false, 'results', v_marks, 'tries_left', GREATEST(0, 3 - (v_row.tries + 1)));
END $function$;

REVOKE ALL ON FUNCTION public.start_personal_reading_check(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_personal_reading_check(text, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_personal_reading_check(text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_personal_reading_check(text, integer, jsonb) TO authenticated, service_role;

-- A reading is ticked only by passing the check.
REVOKE ALL ON FUNCTION public.mark_personal_reading_day(text, integer) FROM PUBLIC, anon, authenticated;