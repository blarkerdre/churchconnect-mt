-- Personal Bible Trivia attempts (one daily quiz per UTC date per user)
CREATE TABLE public.personal_trivia_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  quiz_date date NOT NULL,
  correct_count integer NOT NULL,
  total_count integer NOT NULL,
  score integer NOT NULL,
  duration_seconds integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_trivia_attempts_user_date_unique UNIQUE (user_id, quiz_date),
  CONSTRAINT personal_trivia_attempts_counts_valid CHECK (
    total_count >= 1 AND total_count <= 20
    AND correct_count >= 0 AND correct_count <= total_count
    AND score >= 0
  )
);

CREATE INDEX personal_trivia_attempts_user_date_desc_idx
  ON public.personal_trivia_attempts (user_id, quiz_date DESC);

GRANT SELECT ON public.personal_trivia_attempts TO authenticated;
GRANT ALL ON public.personal_trivia_attempts TO service_role;

ALTER TABLE public.personal_trivia_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own personal trivia attempts"
  ON public.personal_trivia_attempts
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Personal Bible Trivia streaks and cumulative points
CREATE TABLE public.personal_trivia_streaks (
  user_id uuid PRIMARY KEY,
  current_streak integer NOT NULL DEFAULT 0,
  longest_streak integer NOT NULL DEFAULT 0,
  total_points integer NOT NULL DEFAULT 0,
  quizzes_completed integer NOT NULL DEFAULT 0,
  last_played_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.personal_trivia_streaks TO authenticated;
GRANT ALL ON public.personal_trivia_streaks TO service_role;

ALTER TABLE public.personal_trivia_streaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own personal trivia streak"
  ON public.personal_trivia_streaks
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Server-checked submission for a personal daily Bible Trivia quiz
CREATE OR REPLACE FUNCTION public.record_personal_trivia_attempt(
  _correct_count integer,
  _total_count integer,
  _duration_seconds integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_duration integer;
  v_perfect_bonus integer;
  v_score integer;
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

  IF _total_count IS NULL OR _total_count <> 5
     OR _correct_count IS NULL OR _correct_count < 0 OR _correct_count > _total_count THEN
    RAISE EXCEPTION 'INVALID_SCORE' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  v_duration := CASE
    WHEN _duration_seconds IS NULL THEN NULL
    ELSE GREATEST(0, LEAST(_duration_seconds, 3600))
  END;

  v_perfect_bonus := CASE WHEN _correct_count = _total_count THEN 10 ELSE 0 END;
  v_score := (_correct_count * 20) + v_perfect_bonus;

  BEGIN
    INSERT INTO public.personal_trivia_attempts (
      user_id, quiz_date, correct_count, total_count, score, duration_seconds
    ) VALUES (
      v_uid, v_today, _correct_count, _total_count, v_score, v_duration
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
    'correct_count', _correct_count,
    'total_count', _total_count,
    'score', v_score,
    'perfect_bonus', v_perfect_bonus,
    'current_streak', v_new_streak,
    'longest_streak', v_longest,
    'total_points', v_total_points,
    'quizzes_completed', v_completed
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_personal_trivia_attempt(integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_personal_trivia_attempt(integer, integer, integer) TO authenticated, service_role;