-- 1. Youth check-in: private key for the permanent check-in code
CREATE TABLE public.youth_checkin_link_keys (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('teens','preteens')),
  link_key uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, kind)
);
GRANT ALL ON public.youth_checkin_link_keys TO service_role;
ALTER TABLE public.youth_checkin_link_keys ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.youth_checkin_link_keys IS 'Server only (no policies). Read through youth_checkin_link_key() and list_open_*_sessions().';

CREATE FUNCTION public.youth_checkin_link_key(_tenant_id uuid, _kind text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE _uid uuid := auth.uid(); _key uuid;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() OR _tenant_id IS NULL OR _kind IS NULL OR _kind NOT IN ('teens','preteens') THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT (
    public.has_role(_uid, 'super_admin'::public.app_role)
    OR public.is_admin(_uid, _tenant_id)
    OR (public.user_has_tenant_access(_tenant_id) AND (
         (_kind = 'teens' AND public.is_teens_unit_member(_uid, _tenant_id))
      OR (_kind = 'preteens' AND public.is_children_church_member(_uid, _tenant_id))))
  ) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.youth_checkin_link_keys (tenant_id, kind) VALUES (_tenant_id, _kind)
  ON CONFLICT (tenant_id, kind) DO NOTHING;
  SELECT k.link_key INTO _key FROM public.youth_checkin_link_keys k WHERE k.tenant_id = _tenant_id AND k.kind = _kind;
  RETURN _key;
END $fn$;
REVOKE ALL ON FUNCTION public.youth_checkin_link_key(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.youth_checkin_link_key(uuid, text) TO authenticated, service_role;

DROP FUNCTION public.list_open_teen_sessions(text);
CREATE FUNCTION public.list_open_teen_sessions(_tenant_slug text, _link_key uuid DEFAULT NULL)
RETURNS TABLE(id uuid, title text, session_date date, start_time time without time zone, qr_token uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT s.id, s.title, s.session_date, s.start_time, s.qr_token
  FROM public.teen_attendance_sessions s
  JOIN public.tenants t ON t.id = s.tenant_id
  WHERE t.slug = _tenant_slug
    AND t.is_archived IS NOT TRUE
    AND s.status = 'open'
    AND (
      EXISTS (SELECT 1 FROM public.youth_checkin_link_keys k
              WHERE k.tenant_id = t.id AND k.kind = 'teens' AND k.link_key = _link_key)
      OR (auth.uid() IS NOT NULL AND (public.user_has_tenant_access(t.id)
           OR public.has_role(auth.uid(), 'super_admin'::public.app_role)))
    )
  ORDER BY s.session_date DESC, s.start_time NULLS LAST;
$fn$;
REVOKE ALL ON FUNCTION public.list_open_teen_sessions(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_open_teen_sessions(text, uuid) TO anon, authenticated, service_role;

DROP FUNCTION public.list_open_preteen_sessions(text);
CREATE FUNCTION public.list_open_preteen_sessions(_tenant_slug text, _link_key uuid DEFAULT NULL)
RETURNS TABLE(id uuid, title text, session_date date, start_time time without time zone, qr_token uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT s.id, s.title, s.session_date, s.start_time, s.qr_token
  FROM public.preteen_attendance_sessions s
  JOIN public.tenants t ON t.id = s.tenant_id
  WHERE t.slug = _tenant_slug
    AND t.is_archived IS NOT TRUE
    AND s.status = 'open'
    AND (
      EXISTS (SELECT 1 FROM public.youth_checkin_link_keys k
              WHERE k.tenant_id = t.id AND k.kind = 'preteens' AND k.link_key = _link_key)
      OR (auth.uid() IS NOT NULL AND (public.user_has_tenant_access(t.id)
           OR public.has_role(auth.uid(), 'super_admin'::public.app_role)))
    )
  ORDER BY s.session_date DESC, s.start_time NULLS LAST;
$fn$;
REVOKE ALL ON FUNCTION public.list_open_preteen_sessions(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_open_preteen_sessions(text, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_consented_teens_for_session(_qr_token uuid)
RETURNS TABLE(id uuid, first_name text, last_name text, has_self_pin boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_tenant uuid; v_status text; v_full boolean;
BEGIN
  SELECT s.tenant_id, s.status INTO v_tenant, v_status
    FROM public.teen_attendance_sessions s WHERE s.qr_token = _qr_token;
  IF v_tenant IS NULL OR v_status <> 'open' THEN RETURN; END IF;
  v_full := auth.uid() IS NOT NULL AND (public.user_has_tenant_access(v_tenant)
            OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
  RETURN QUERY
    SELECT t.id, t.first_name,
      CASE WHEN v_full THEN t.last_name
           WHEN btrim(coalesce(t.last_name, '')) = '' THEN ''
           ELSE upper(left(btrim(t.last_name), 1)) || '.' END,
      (t.self_pin_hash IS NOT NULL)
    FROM public.teens t
    WHERE t.tenant_id = v_tenant AND t.is_active = true
      AND COALESCE(t.attendance_consent, false) = true
    ORDER BY t.first_name, t.last_name;
END $fn$;

CREATE OR REPLACE FUNCTION public.list_consented_preteens_for_session(_qr_token uuid)
RETURNS TABLE(id uuid, first_name text, last_name text, has_self_pin boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_tenant uuid; v_status text; v_full boolean;
BEGIN
  SELECT s.tenant_id, s.status INTO v_tenant, v_status
    FROM public.preteen_attendance_sessions s WHERE s.qr_token = _qr_token;
  IF v_tenant IS NULL OR v_status <> 'open' THEN RETURN; END IF;
  v_full := auth.uid() IS NOT NULL AND (public.user_has_tenant_access(v_tenant)
            OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
  RETURN QUERY
    SELECT t.id, t.first_name,
      CASE WHEN v_full THEN t.last_name
           WHEN btrim(coalesce(t.last_name, '')) = '' THEN ''
           ELSE upper(left(btrim(t.last_name), 1)) || '.' END,
      (t.self_pin_hash IS NOT NULL)
    FROM public.preteens t
    WHERE t.tenant_id = v_tenant AND t.is_active = true
      AND COALESCE(t.attendance_consent, false) = true
    ORDER BY t.first_name, t.last_name;
END $fn$;

-- 2. Text edits to existing functions (fail loudly if the expected text is missing)
DO $do$
DECLARE r record; d text; n text;
BEGIN
  -- Bible School record removal: admin of the member's own church only
  d := pg_get_functiondef('public.cascade_delete_bible_school_records(uuid,uuid)'::regprocedure);
  n := replace(d, 'OR public.has_role(v_uid, ''admin''::public.app_role)', 'OR public.is_admin(v_uid, v_tenant_id)');
  IF n = d THEN RAISE EXCEPTION 'cascade_delete_bible_school_records: expected text not found'; END IF;
  EXECUTE n;

  -- Text credits: record who changed them
  d := pg_get_functiondef('public.admin_adjust_sms_credits(uuid,integer)'::regprocedure);
  n := replace(d, 'VALUES (_tenant_id, nxt - cur, ''admin_adjust'');',
    'VALUES (_tenant_id, nxt - cur, ''admin_adjust'');
  INSERT INTO public.audit_log (user_id, tenant_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), _tenant_id, ''sms_credits.admin_adjust'', ''tenants'', _tenant_id,
          jsonb_build_object(''requested'', _delta, ''applied'', nxt - cur, ''balance_before'', cur, ''balance_after'', nxt));');
  IF n = d THEN RAISE EXCEPTION 'admin_adjust_sms_credits: expected text not found'; END IF;
  EXECUTE n;

  -- Own profile saves stop while the church is suspended
  FOR r IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'upsert_own_member_profile' LOOP
    d := pg_get_functiondef(r.oid);
    n := replace(d, 'RAISE EXCEPTION ''You are not a member of this church'' USING ERRCODE = ''42501'';',
      'RAISE EXCEPTION ''You are not a member of this church'' USING ERRCODE = ''42501'';
  END IF;
  IF public.tenant_is_suspended(p_tenant_id) AND NOT public.is_admin(_uid, p_tenant_id)
     AND NOT public.has_role(_uid, ''super_admin''::public.app_role) THEN
    RAISE EXCEPTION ''This church''''s account is suspended'' USING ERRCODE = ''42501'';');
    IF n = d THEN RAISE EXCEPTION 'upsert_own_member_profile: expected text not found'; END IF;
    EXECUTE n;
  END LOOP;
  FOR r IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'update_own_member_profile' LOOP
    d := pg_get_functiondef(r.oid);
    n := replace(d, 'RAISE EXCEPTION ''Not authorized to update this member profile'';',
      'RAISE EXCEPTION ''Not authorized to update this member profile'';
  END IF;
  IF NOT public.has_role(auth.uid(), ''super_admin''::public.app_role) AND EXISTS (
    SELECT 1 FROM public.members sm WHERE sm.id = _member_id
      AND public.tenant_is_suspended(sm.tenant_id) AND NOT public.is_admin(auth.uid(), sm.tenant_id)) THEN
    RAISE EXCEPTION ''This church''''s account is suspended'' USING ERRCODE = ''42501'';');
    IF n = d THEN RAISE EXCEPTION 'update_own_member_profile: expected text not found'; END IF;
    EXECUTE n;
  END LOOP;
END $do$;
REVOKE ALL ON FUNCTION public.cascade_delete_bible_school_records(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cascade_delete_bible_school_records(uuid, uuid) TO authenticated, service_role;

-- 3. Nobody adds themselves to Children Church or Pastoral Care units
CREATE OR REPLACE FUNCTION public.members_guard_children_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  kids text[] := ARRAY['children church','childrens church','children''s church','children','children ministry','childrens ministry','children''s ministry'];
  old_units text[] := ARRAY[]::text[];
  cleaned text;
  had_blocked boolean;
  kids_leader boolean;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN RETURN NEW; END IF;
  IF NEW.church_unit IS NULL OR btrim(NEW.church_unit) = '' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.church_unit IS NOT DISTINCT FROM OLD.church_unit THEN RETURN NEW; END IF;
    SELECT coalesce(array_agg(lower(btrim(u))), ARRAY[]::text[]) INTO old_units
    FROM unnest(string_to_array(coalesce(OLD.church_unit, ''), ',')) AS u;
  END IF;
  IF public.is_admin(auth.uid(), NEW.tenant_id)
     OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  kids_leader := public.is_children_church_leader(auth.uid(), NEW.tenant_id);
  SELECT EXISTS (
    SELECT 1 FROM unnest(string_to_array(NEW.church_unit, ',')) AS u
    WHERE NOT (lower(btrim(u)) = ANY(old_units))
      AND ((lower(btrim(u)) = ANY(kids) AND NOT kids_leader)
           OR lower(replace(u, ' ', '')) LIKE '%pastoralcare%')
  ) INTO had_blocked;
  IF NOT had_blocked THEN RETURN NEW; END IF;
  SELECT string_agg(btrim(x.u), ', ' ORDER BY x.ord) INTO cleaned
  FROM unnest(string_to_array(NEW.church_unit, ',')) WITH ORDINALITY AS x(u, ord)
  WHERE btrim(x.u) <> ''
    AND NOT (NOT (lower(btrim(x.u)) = ANY(old_units))
             AND ((lower(btrim(x.u)) = ANY(kids) AND NOT kids_leader)
                  OR lower(replace(x.u, ' ', '')) LIKE '%pastoralcare%'));
  NEW.church_unit := cleaned;
  RETURN NEW;
END $fn$;

-- 4. Changing someone else's personal details needs a freshly typed password
CREATE FUNCTION public.members_require_password_for_edit()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF OLD.user_id IS NOT NULL AND OLD.user_id = auth.uid() THEN RETURN NEW; END IF;
  IF (NEW.first_name IS DISTINCT FROM OLD.first_name
      OR NEW.last_name IS DISTINCT FROM OLD.last_name
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.phone IS DISTINCT FROM OLD.phone
      OR NEW.address IS DISTINCT FROM OLD.address
      OR NEW.city IS DISTINCT FROM OLD.city
      OR NEW.postcode IS DISTINCT FROM OLD.postcode
      OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
      OR NEW.gender IS DISTINCT FROM OLD.gender
      OR NEW.emergency_contact_name IS DISTINCT FROM OLD.emergency_contact_name
      OR NEW.emergency_contact_phone IS DISTINCT FROM OLD.emergency_contact_phone)
     AND NOT public.password_recently_confirmed() THEN
    RAISE EXCEPTION 'Please re-enter your password to change this member''s details.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER trg_members_require_password_for_edit
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.members_require_password_for_edit();

-- 5. Reopening a completed follow-up needs a freshly typed password
CREATE FUNCTION public.followups_require_password_to_reopen()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF current_user IN ('authenticated','anon')
     AND OLD.status::text = 'Completed' AND NEW.status::text <> 'Completed'
     AND NOT public.password_recently_confirmed() THEN
    RAISE EXCEPTION 'Re-enter your password to reopen a completed follow-up (open it and choose Reopen).' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER trg_followups_require_password_to_reopen
  BEFORE UPDATE OF status ON public.followups
  FOR EACH ROW EXECUTE FUNCTION public.followups_require_password_to_reopen();

-- 6. Call history: reports officers get monthly totals only
DROP POLICY "Reports officers can view all" ON public.call_log;
CREATE FUNCTION public.call_usage_monthly(_tenant_id uuid, _since timestamptz)
RETURNS TABLE(month_key text, calls bigint, connected bigint, failed bigint, minutes bigint, seconds bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() OR _tenant_id IS NULL OR NOT (
       public.has_role(_uid, 'super_admin'::public.app_role)
       OR public.is_admin(_uid, _tenant_id)
       OR public.is_reports_officer(_uid, _tenant_id)) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM'),
         count(*),
         count(*) FILTER (WHERE NOT f.is_failed AND coalesce(c.duration_seconds, 0) > 0),
         count(*) FILTER (WHERE f.is_failed),
         coalesce(sum(c.billable_minutes), 0)::bigint,
         coalesce(sum(c.duration_seconds), 0)::bigint
  FROM public.call_log c
  CROSS JOIN LATERAL (
    SELECT lower(coalesce(nullif(c.delivery_status, ''), nullif(c.status, ''), ''))
           IN ('failed','busy','no-answer','canceled','cancelled','error') AS is_failed) f
  WHERE c.tenant_id = _tenant_id AND c.created_at >= coalesce(_since, now() - interval '6 months')
  GROUP BY 1;
END $fn$;
REVOKE ALL ON FUNCTION public.call_usage_monthly(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.call_usage_monthly(uuid, timestamptz) TO authenticated, service_role;