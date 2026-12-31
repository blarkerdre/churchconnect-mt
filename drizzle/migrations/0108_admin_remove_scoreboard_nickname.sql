CREATE TABLE public.personal_scoreboard_removed_names (
  nickname_key text PRIMARY KEY,
  nickname text NOT NULL,
  user_id uuid,
  removed_by uuid,
  removed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX personal_scoreboard_removed_names_user_idx ON public.personal_scoreboard_removed_names (user_id) WHERE user_id IS NOT NULL;
GRANT ALL ON public.personal_scoreboard_removed_names TO service_role;
ALTER TABLE public.personal_scoreboard_removed_names ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.personal_scoreboard_removed_names IS 'Scoreboard nicknames removed by a platform admin. Read and written only through database functions.';

CREATE OR REPLACE FUNCTION public.admin_scoreboard_nicknames(_search text DEFAULT NULL, _limit integer DEFAULT 25, _offset integer DEFAULT 0)
RETURNS TABLE(user_id uuid, nickname text, email text, joined_at timestamptz, total_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _q text := lower(btrim(coalesce(_search, '')));
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'Only platform admins can see scoreboard nicknames.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT n.user_id, n.nickname, u.email::text, n.created_at, count(*) OVER ()
  FROM public.personal_scoreboard_names n
  LEFT JOIN auth.users u ON u.id = n.user_id
  WHERE _q = '' OR position(_q IN lower(n.nickname)) > 0 OR position(_q IN lower(coalesce(u.email::text, ''))) > 0
  ORDER BY n.created_at DESC, n.user_id
  LIMIT least(greatest(coalesce(_limit, 25), 1), 100)
  OFFSET greatest(coalesce(_offset, 0), 0);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_remove_scoreboard_nickname(_user_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_name text;
  v_key text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'Only platform admins can remove a nickname.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.personal_scoreboard_names n WHERE n.user_id = _user_id
  RETURNING n.nickname, n.nickname_key INTO v_name, v_key;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'NOT_ON_SCOREBOARD' USING ERRCODE = 'no_data_found';
  END IF;
  INSERT INTO public.personal_scoreboard_removed_names (nickname_key, nickname, user_id, removed_by)
  VALUES (v_key, v_name, _user_id, auth.uid())
  ON CONFLICT (nickname_key) DO UPDATE
    SET user_id = EXCLUDED.user_id, removed_by = EXCLUDED.removed_by, removed_at = now();
  RETURN v_name;
END $function$;

CREATE OR REPLACE FUNCTION public.my_removed_scoreboard_nickname()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT r.nickname FROM public.personal_scoreboard_removed_names r
  WHERE auth.uid() IS NOT NULL AND r.user_id = auth.uid()
  ORDER BY r.removed_at DESC LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.join_personal_scoreboard(_nickname text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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
  -- A nickname a platform admin removed can't be chosen again by anyone.
  IF EXISTS (SELECT 1 FROM public.personal_scoreboard_removed_names r WHERE r.nickname_key = v_key) THEN
    RAISE EXCEPTION 'NICKNAME_NOT_ALLOWED' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  BEGIN
    INSERT INTO public.personal_scoreboard_names (user_id, nickname, nickname_key) VALUES (v_uid, v_name, v_key)
    ON CONFLICT (user_id) DO UPDATE SET nickname = EXCLUDED.nickname, nickname_key = EXCLUDED.nickname_key, updated_at = now();
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'NICKNAME_TAKEN' USING ERRCODE = 'unique_violation';
  END;
  -- Back on the scoreboard with a new nickname: the removal notice is no longer needed.
  UPDATE public.personal_scoreboard_removed_names r SET user_id = NULL WHERE r.user_id = v_uid;
  RETURN v_name;
END $function$;

REVOKE ALL ON FUNCTION public.admin_scoreboard_nicknames(text, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_remove_scoreboard_nickname(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_removed_scoreboard_nickname() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_scoreboard_nicknames(text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_scoreboard_nickname(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_removed_scoreboard_nickname() TO authenticated, service_role;