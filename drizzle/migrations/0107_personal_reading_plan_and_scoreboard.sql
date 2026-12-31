CREATE TABLE public.personal_reading_days (
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  day_number integer NOT NULL CHECK (day_number >= 1),
  completed_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id, day_number)
);
CREATE INDEX personal_reading_days_user_date_idx ON public.personal_reading_days (user_id, completed_on);
GRANT SELECT ON public.personal_reading_days TO authenticated;
GRANT ALL ON public.personal_reading_days TO service_role;
ALTER TABLE public.personal_reading_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People see their own reading days" ON public.personal_reading_days
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.personal_reading_choices (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  chosen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.personal_reading_choices TO authenticated;
GRANT ALL ON public.personal_reading_choices TO service_role;
ALTER TABLE public.personal_reading_choices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People see their own reading plan choice" ON public.personal_reading_choices
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Nicknames are read only through personal_scoreboard() and my_scoreboard_nickname().
CREATE TABLE public.personal_scoreboard_names (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  nickname text NOT NULL,
  nickname_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.personal_scoreboard_names TO service_role;
ALTER TABLE public.personal_scoreboard_names ENABLE ROW LEVEL SECURITY;

-- Keep in step with READING_PLANS in src/lib/reading-plans.js.
CREATE FUNCTION public.personal_reading_plan_length(_plan text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _plan
    WHEN 'proverbs-31' THEN 31
    WHEN 'gospels-30' THEN 30
    WHEN 'psalms-50' THEN 50
    WHEN 'new-testament-90' THEN 90
    ELSE NULL END
$$;

CREATE FUNCTION public.choose_personal_reading_plan(_plan text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF public.personal_reading_plan_length(_plan) IS NULL THEN RAISE EXCEPTION 'INVALID_PLAN' USING ERRCODE = 'invalid_parameter_value'; END IF;
  INSERT INTO public.personal_reading_choices (user_id, plan_id, chosen_at) VALUES (v_uid, _plan, now())
  ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, chosen_at = now();
END $$;

CREATE FUNCTION public.mark_personal_reading_day(_plan text, _day integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_len integer := public.personal_reading_plan_length(_plan);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF v_len IS NULL OR _day IS NULL OR _day < 1 OR _day > v_len THEN
    RAISE EXCEPTION 'INVALID_DAY' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  -- One person at a time, so two taps cannot slip past the daily limit.
  PERFORM pg_advisory_xact_lock(hashtextextended('personal_reading:' || v_uid::text, 0));
  IF EXISTS (SELECT 1 FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.plan_id = _plan AND d.day_number = _day) THEN
    RETURN;
  END IF;
  IF (SELECT count(*) FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.completed_on = v_today) >= 10 THEN
    RAISE EXCEPTION 'DAILY_LIMIT' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO public.personal_reading_days (user_id, plan_id, day_number, completed_on) VALUES (v_uid, _plan, _day, v_today);
  INSERT INTO public.personal_reading_choices (user_id, plan_id, chosen_at) VALUES (v_uid, _plan, now())
  ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, chosen_at = now();
END $$;

CREATE FUNCTION public.unmark_personal_reading_day(_plan text, _day integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_done date;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT d.completed_on INTO v_done FROM public.personal_reading_days d
  WHERE d.user_id = v_uid AND d.plan_id = _plan AND d.day_number = _day;
  IF NOT FOUND THEN RETURN; END IF;
  IF v_done <> v_today THEN RAISE EXCEPTION 'UNDO_TODAY_ONLY' USING ERRCODE = 'check_violation'; END IF;
  DELETE FROM public.personal_reading_days d WHERE d.user_id = v_uid AND d.plan_id = _plan AND d.day_number = _day;
END $$;

-- Runs with the caller's own rights: row rules limit it to the caller's days.
CREATE FUNCTION public.personal_reading_summary()
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  WITH d AS (
    SELECT DISTINCT completed_on FROM public.personal_reading_days WHERE user_id = auth.uid()
  ), g AS (
    SELECT completed_on, completed_on - (row_number() OVER (ORDER BY completed_on))::integer AS grp FROM d
  ), i AS (
    SELECT count(*)::integer AS n, max(completed_on) AS last_day FROM g GROUP BY grp
  )
  SELECT jsonb_build_object(
    'days_read', (SELECT count(*) FROM d),
    'longest_streak', coalesce((SELECT max(n) FROM i), 0),
    'current_streak', coalesce((SELECT n FROM i WHERE last_day >= (now() AT TIME ZONE 'UTC')::date - 1 ORDER BY last_day DESC LIMIT 1), 0),
    'last_read_date', (SELECT max(completed_on) FROM d)
  )
$$;

CREATE FUNCTION public.my_scoreboard_nickname()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT n.nickname FROM public.personal_scoreboard_names n WHERE n.user_id = auth.uid()
$$;

CREATE FUNCTION public.join_personal_scoreboard(_nickname text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := regexp_replace(btrim(coalesce(_nickname, '')), '\s+', ' ', 'g');
  v_key text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT public.can_write_sermon_notes() THEN RAISE EXCEPTION 'PLAN_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  v_key := lower(regexp_replace(v_name, '[ _-]', '', 'g'));
  IF length(v_name) < 3 OR length(v_name) > 20
     OR v_name !~ '^[A-Za-z0-9][A-Za-z0-9 _-]*$'
     OR length(v_key) < 3
     OR v_key ~ '(admin|support|moderator|official|churchconnect|domifort)' THEN
    RAISE EXCEPTION 'NICKNAME_INVALID' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  BEGIN
    INSERT INTO public.personal_scoreboard_names (user_id, nickname, nickname_key) VALUES (v_uid, v_name, v_key)
    ON CONFLICT (user_id) DO UPDATE SET nickname = EXCLUDED.nickname, nickname_key = EXCLUDED.nickname_key, updated_at = now();
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'NICKNAME_TAKEN' USING ERRCODE = 'unique_violation';
  END;
  RETURN v_name;
END $$;

CREATE FUNCTION public.leave_personal_scoreboard()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM public.personal_scoreboard_names n WHERE n.user_id = auth.uid();
END $$;

CREATE FUNCTION public.personal_scoreboard(_period text DEFAULT 'week')
RETURNS TABLE (place bigint, nickname text, points bigint, is_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_from date;
BEGIN
  IF v_uid IS NULL OR public.session_account_disabled() THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF _period IS NULL OR _period NOT IN ('week', 'all') THEN
    RAISE EXCEPTION 'INVALID_PERIOD' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.personal_scoreboard_names n WHERE n.user_id = v_uid) THEN
    RAISE EXCEPTION 'NOT_JOINED' USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_from := CASE WHEN _period = 'week' THEN date_trunc('week', now() AT TIME ZONE 'UTC')::date ELSE NULL END;
  RETURN QUERY
  WITH pts AS (
    SELECT n.user_id AS uid, n.nickname AS nick,
      (coalesce((SELECT sum(a.score) FROM public.personal_trivia_attempts a
                 WHERE a.user_id = n.user_id AND (v_from IS NULL OR a.quiz_date >= v_from)), 0)
       + 10 * coalesce((SELECT count(DISTINCT r.completed_on) FROM public.personal_reading_days r
                 WHERE r.user_id = n.user_id AND (v_from IS NULL OR r.completed_on >= v_from)), 0))::bigint AS pt
    FROM public.personal_scoreboard_names n
    WHERE NOT public.account_disabled(n.user_id)
  ), ranked AS (
    SELECT p.uid, p.nick, p.pt, rank() OVER (ORDER BY p.pt DESC) AS pl FROM pts p
  )
  SELECT r.pl, r.nick, r.pt, (r.uid = v_uid)
  FROM ranked r
  WHERE (r.pl <= 50 AND r.pt > 0) OR r.uid = v_uid
  ORDER BY r.pl, r.nick;
END $$;

REVOKE ALL ON FUNCTION public.personal_reading_plan_length(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.choose_personal_reading_plan(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_personal_reading_day(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unmark_personal_reading_day(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_reading_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_scoreboard_nickname() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_personal_scoreboard(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_personal_scoreboard() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_scoreboard(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.personal_reading_plan_length(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.choose_personal_reading_plan(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_personal_reading_day(text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unmark_personal_reading_day(text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.personal_reading_summary() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_scoreboard_nickname() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_personal_scoreboard(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.leave_personal_scoreboard() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.personal_scoreboard(text) TO authenticated, service_role;