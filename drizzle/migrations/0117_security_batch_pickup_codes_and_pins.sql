-- 1. Private key used to protect stored pickup codes -----------------------
CREATE TABLE public.child_code_keys (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  key bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.child_code_keys FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.child_code_keys TO service_role;
ALTER TABLE public.child_code_keys ENABLE ROW LEVEL SECURITY;
INSERT INTO public.child_code_keys (key) VALUES (extensions.gen_random_bytes(32));

CREATE OR REPLACE FUNCTION public.child_code_seal(_hash text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
  SELECT 'h1:' || encode(extensions.hmac(convert_to(_hash, 'UTF8'), k.key, 'sha256'), 'hex')
  FROM public.child_code_keys k WHERE _hash IS NOT NULL LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.child_code_seal(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.checkins_matching_pin(_checkin_ids uuid[], _pin text)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
  SELECT c.id FROM public.child_checkins c
  WHERE c.id = ANY(_checkin_ids) AND c.pin_code_hash IS NOT NULL AND _pin IS NOT NULL
    AND c.pin_code_hash = public.child_code_seal(encode(extensions.digest(_pin || '|' || c.id::text, 'sha256'::text), 'hex'))
$$;
REVOKE ALL ON FUNCTION public.checkins_matching_pin(uuid[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.checkins_matching_pin(uuid[], text) TO service_role;

-- 2. Wrong-code counter on each check-in ------------------------------------
ALTER TABLE public.child_checkins
  ADD COLUMN failed_release_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN release_locked_until timestamptz;

CREATE OR REPLACE FUNCTION public.enforce_child_checkin_update()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public.has_role(auth.uid(), 'admin'::app_role, NEW.tenant_id)
     OR public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RETURN NEW;
  END IF;

  -- Status, PIN, pickup details and the wrong-code counter may only change
  -- through the verified release_child / reset_checkin_pin functions.
  IF COALESCE(current_setting('app.child_checkin_rpc', true), '') <> 'on' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.pin_code_hash IS DISTINCT FROM OLD.pin_code_hash
       OR NEW.pickup_adult_member_id IS DISTINCT FROM OLD.pickup_adult_member_id
       OR NEW.pickup_worker_user_id IS DISTINCT FROM OLD.pickup_worker_user_id
       OR NEW.override_reason IS DISTINCT FROM OLD.override_reason
       OR NEW.pickup_delegation_id IS DISTINCT FROM OLD.pickup_delegation_id
       OR NEW.pickup_method IS DISTINCT FROM OLD.pickup_method
       OR NEW.pickup_at IS DISTINCT FROM OLD.pickup_at
       OR NEW.failed_release_attempts IS DISTINCT FROM OLD.failed_release_attempts
       OR NEW.release_locked_until IS DISTINCT FROM OLD.release_locked_until THEN
      RAISE EXCEPTION 'Pickup must be recorded through the verified release process';
    END IF;
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.child_id IS DISTINCT FROM OLD.child_id
     OR NEW.dropoff_worker_user_id IS DISTINCT FROM OLD.dropoff_worker_user_id
     OR NEW.dropoff_parent_member_id IS DISTINCT FROM OLD.dropoff_parent_member_id
     OR NEW.dropoff_at IS DISTINCT FROM OLD.dropoff_at
     OR NEW.service_date IS DISTINCT FROM OLD.service_date THEN
    RAISE EXCEPTION 'Only admins can modify drop-off/tenant fields on a check-in';
  END IF;

  RETURN NEW;
END;
$function$;

-- Protect the codes already saved on children still in care.
SELECT set_config('app.child_checkin_rpc', 'on', true);
UPDATE public.child_checkins
   SET pin_code_hash = public.child_code_seal(pin_code_hash)
 WHERE status = 'checked_in' AND pickup_at IS NULL
   AND pin_code_hash IS NOT NULL AND pin_code_hash NOT LIKE 'h1:%';
SELECT set_config('app.child_checkin_rpc', 'off', true);

CREATE OR REPLACE FUNCTION public.checkin_child(_child_id uuid, _pin text, _parent_member_id uuid)
 RETURNS child_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  _tenant uuid;
  _new_id uuid := gen_random_uuid();
  _row public.child_checkins;
  _child_name text;
  _sealed text;
BEGIN
  SELECT tenant_id, first_name || ' ' || last_name
    INTO _tenant, _child_name
  FROM public.children WHERE id = _child_id FOR UPDATE;
  IF _tenant IS NULL THEN RAISE EXCEPTION 'Child not found'; END IF;

  IF NOT (public.is_children_church_member(auth.uid(), _tenant) OR public.is_admin(auth.uid(), _tenant)) THEN
    RAISE EXCEPTION 'Only Children Church workers can check in';
  END IF;
  IF _pin IS NULL OR length(_pin) <> 6 THEN RAISE EXCEPTION 'PIN must be 6 digits'; END IF;

  IF _parent_member_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.id = _parent_member_id AND m.tenant_id = _tenant
  ) THEN
    RAISE EXCEPTION 'The parent must be a member of this church';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.child_checkins
    WHERE child_id = _child_id AND status = 'checked_in'
  ) THEN
    RAISE EXCEPTION '% is already checked in. Please pick them up first.', COALESCE(_child_name, 'Child');
  END IF;

  _sealed := public.child_code_seal(encode(extensions.digest(_pin || '|' || _new_id::text, 'sha256'::text), 'hex'));
  IF _sealed IS NULL THEN RAISE EXCEPTION 'Pickup codes are unavailable. Please contact support.'; END IF;

  INSERT INTO public.child_checkins(
    id, tenant_id, child_id, service_date, dropoff_at, dropoff_worker_user_id,
    dropoff_parent_member_id, pin_code_hash, status
  ) VALUES (
    _new_id, _tenant, _child_id, CURRENT_DATE, now(), auth.uid(),
    _parent_member_id, _sealed, 'checked_in'
  ) RETURNING * INTO _row;

  RETURN _row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reset_checkin_pin(_checkin_id uuid, _pin text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  _tenant uuid;
  _sealed text;
BEGIN
  SELECT tenant_id INTO _tenant FROM public.child_checkins WHERE id = _checkin_id;
  IF _tenant IS NULL THEN RAISE EXCEPTION 'Check-in not found'; END IF;

  IF NOT (public.is_children_church_member(auth.uid(), _tenant) OR public.is_admin(auth.uid(), _tenant)) THEN
    RAISE EXCEPTION 'Only Children Church workers can reset PIN';
  END IF;

  IF _pin IS NULL OR length(_pin) <> 6 THEN RAISE EXCEPTION 'PIN must be 6 digits'; END IF;
  _sealed := public.child_code_seal(encode(extensions.digest(_pin || '|' || _checkin_id::text, 'sha256'::text), 'hex'));
  IF _sealed IS NULL THEN RAISE EXCEPTION 'Pickup codes are unavailable. Please contact support.'; END IF;

  PERFORM set_config('app.child_checkin_rpc', 'on', true);
  UPDATE public.child_checkins
  SET pin_code_hash = _sealed,
      updated_at = now()
  WHERE id = _checkin_id AND status = 'checked_in';
  PERFORM set_config('app.child_checkin_rpc', 'off', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_child(_checkin_id uuid, _method text, _pin text DEFAULT NULL::text, _adult_member_id uuid DEFAULT NULL::uuid, _delegation_code text DEFAULT NULL::text, _override_reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS child_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  _row public.child_checkins;
  _tenant uuid;
  _ok boolean := false;
  _wrong boolean := false;
  _deleg_id uuid;
  _is_leader boolean;
  _is_worker boolean;
  _is_admin boolean;
  _hash text;
  _n integer;
  _max_tries constant integer := 5;
BEGIN
  -- Lock the row so two releases at the same moment cannot both go through.
  SELECT * INTO _row FROM public.child_checkins WHERE id = _checkin_id FOR UPDATE;
  IF _row.id IS NULL THEN RAISE EXCEPTION 'Check-in not found'; END IF;
  IF _row.status = 'picked_up' OR _row.pickup_at IS NOT NULL THEN RAISE EXCEPTION 'Already picked up'; END IF;
  _tenant := _row.tenant_id;

  _is_worker := public.is_children_church_member(auth.uid(), _tenant);
  _is_leader := public.is_children_church_leader(auth.uid(), _tenant);
  _is_admin := public.is_admin(auth.uid(), _tenant);
  IF NOT (_is_worker OR _is_admin) THEN
    RAISE EXCEPTION 'Not authorised to release children';
  END IF;

  IF _method IN ('pin', 'delegation_code') AND _row.release_locked_until IS NOT NULL AND _row.release_locked_until > now() THEN
    RAISE EXCEPTION 'Too many wrong codes for this child. Try again in % minutes, or ask a Children Church leader to use the override.',
      GREATEST(1, ceil(extract(epoch FROM (_row.release_locked_until - now())) / 60.0)::int);
  END IF;

  IF _method = 'pin' THEN
    IF _pin IS NULL OR _adult_member_id IS NULL THEN RAISE EXCEPTION 'PIN and adult required'; END IF;
    _hash := public.child_code_seal(encode(extensions.digest(_pin || '|' || _checkin_id::text, 'sha256'::text), 'hex'));
    IF _hash IS NULL OR _row.pin_code_hash IS NULL OR _hash <> _row.pin_code_hash THEN
      _wrong := true;
    ELSE
      IF NOT EXISTS (
        SELECT 1 FROM public.child_guardians g
        WHERE g.child_id = _row.child_id AND g.member_id = _adult_member_id AND g.can_pickup = true
      ) THEN
        RAISE EXCEPTION 'Adult is not on the authorised pickup list';
      END IF;
      _ok := true;
    END IF;
  ELSIF _method = 'qr' THEN
    IF _adult_member_id IS NULL THEN RAISE EXCEPTION 'Adult required'; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.child_guardians g
      WHERE g.child_id = _row.child_id AND g.member_id = _adult_member_id AND g.can_pickup = true
    ) THEN
      RAISE EXCEPTION 'Adult is not on the authorised pickup list';
    END IF;
    _ok := true;
  ELSIF _method = 'delegation_code' THEN
    IF _delegation_code IS NULL THEN RAISE EXCEPTION 'Delegation code required'; END IF;
    _hash := public.child_code_seal(encode(extensions.digest(upper(_delegation_code) || '|' || _row.child_id::text, 'sha256'::text), 'hex'));
    IF _hash IS NOT NULL THEN
      SELECT id INTO _deleg_id FROM public.child_pickup_delegations
       WHERE child_id = _row.child_id
         AND tenant_id = _tenant
         AND code_hash = _hash
         AND used_at IS NULL
         AND expires_at > now()
         AND valid_on = _row.service_date
       LIMIT 1;
    END IF;
    IF _deleg_id IS NULL THEN
      _wrong := true;
    ELSE
      UPDATE public.child_pickup_delegations SET used_at = now(), used_by_worker_user_id = auth.uid() WHERE id = _deleg_id;
      _ok := true;
    END IF;
  ELSIF _method = 'leader_override' THEN
    IF NOT (_is_leader OR _is_admin) THEN RAISE EXCEPTION 'Only leaders may override'; END IF;
    IF _override_reason IS NULL OR length(btrim(_override_reason)) < 5 THEN RAISE EXCEPTION 'Override reason required'; END IF;
    _ok := true;
  ELSE
    RAISE EXCEPTION 'Unknown method: %', _method;
  END IF;

  IF _wrong THEN
    -- A wrong code is counted and kept: the child stays in care, and the
    -- caller gets a refusal (HTTP 400) carrying the unchanged check-in.
    _n := _row.failed_release_attempts + 1;
    PERFORM set_config('app.child_checkin_rpc', 'on', true);
    UPDATE public.child_checkins
       SET failed_release_attempts = CASE WHEN _n >= _max_tries THEN 0 ELSE _n END,
           release_locked_until = CASE WHEN _n >= _max_tries THEN now() + interval '15 minutes' ELSE release_locked_until END
     WHERE id = _checkin_id
    RETURNING * INTO _row;
    PERFORM set_config('app.child_checkin_rpc', 'off', true);
    PERFORM set_config('response.status', '400', true);
    RETURN _row;
  END IF;

  IF NOT _ok THEN RAISE EXCEPTION 'Release denied'; END IF;

  PERFORM set_config('app.child_checkin_rpc', 'on', true);
  UPDATE public.child_checkins
  SET pickup_at = now(),
      pickup_worker_user_id = auth.uid(),
      pickup_adult_member_id = _adult_member_id,
      pickup_method = _method,
      override_reason = _override_reason,
      notes = COALESCE(notes, '') || CASE WHEN _notes IS NOT NULL THEN E'\n' || _notes ELSE '' END,
      status = 'picked_up',
      failed_release_attempts = 0,
      release_locked_until = NULL
  WHERE id = _checkin_id AND pickup_at IS NULL
  RETURNING * INTO _row;
  PERFORM set_config('app.child_checkin_rpc', 'off', true);

  RETURN _row;
END;
$function$;

-- One-time codes issued by parents are protected as they are saved.
CREATE OR REPLACE FUNCTION public.child_pickup_delegations_seal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.code_hash IS NULL OR NEW.code_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid pickup code';
  END IF;
  NEW.code_hash := public.child_code_seal(NEW.code_hash);
  IF NEW.code_hash IS NULL THEN RAISE EXCEPTION 'Pickup codes are unavailable. Please contact support.'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.child_pickup_delegations_seal() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_child_pickup_delegations_seal BEFORE INSERT ON public.child_pickup_delegations
  FOR EACH ROW EXECUTE FUNCTION public.child_pickup_delegations_seal();

-- 3. Archived children stay hidden -------------------------------------------
CREATE OR REPLACE FUNCTION public.is_child_active_today(_user_id uuid, _child_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_child_active_today', _user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1
    FROM public.child_checkins cc
    JOIN public.children c ON c.id = cc.child_id AND c.archived_at IS NULL
    WHERE cc.child_id = _child_id
      AND cc.tenant_id = _tenant_id
      AND cc.service_date = CURRENT_DATE
      AND public.is_children_church_member(_user_id, _tenant_id)
  )
  ) END
$function$;

DROP POLICY "Read delegations for own children or workers" ON public.child_pickup_delegations;
CREATE POLICY "Read delegations for own children or workers" ON public.child_pickup_delegations
FOR SELECT TO authenticated USING (
  public.is_admin(auth.uid(), tenant_id)
  OR (NOT public.child_is_archived(child_id) AND (
    EXISTS (SELECT 1 FROM public.members m
            WHERE m.id = child_pickup_delegations.issued_by_member_id AND m.user_id = auth.uid())
    OR (public.is_children_church_member(auth.uid(), tenant_id)
        AND valid_on = CURRENT_DATE AND used_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
        AND EXISTS (SELECT 1 FROM public.child_checkins ck
                    WHERE ck.child_id = child_pickup_delegations.child_id
                      AND ck.tenant_id = child_pickup_delegations.tenant_id
                      AND ck.service_date = CURRENT_DATE AND ck.pickup_at IS NULL))
  ))
);

-- 4. "Changed by" on settings is always the person making the change ----------
CREATE OR REPLACE FUNCTION public.app_settings_pin_updated_by()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.updated_by := auth.uid();
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_app_settings_pin_updated_by BEFORE INSERT OR UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.app_settings_pin_updated_by();

-- 5. "Last edited" on church attendance reports is always the real time -------
CREATE OR REPLACE FUNCTION public.church_attendance_reports_pin_recorder()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  NEW.updated_at := now();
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

-- 6. Units that unlock extra access cannot be self-assigned -------------------
CREATE OR REPLACE FUNCTION public.members_guard_children_unit()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  kids text[] := ARRAY['children church','childrens church','children''s church','children','children ministry','childrens ministry','children''s ministry'];
  power text[] := ARRAY['training rep','altar ministry','follow-up','follow up','followup',
                        'teens','teen','teenagers','youth','teens ministry','teen ministry','teens church','teen church'];
  altar text;
  old_units text[] := ARRAY[]::text[];
  cleaned text;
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
  SELECT lower(btrim(trim(both '"' from coalesce(value::text, '')))) INTO altar
    FROM public.app_settings WHERE key = 'pastoral.altar_ministry_unit' AND tenant_id = NEW.tenant_id LIMIT 1;
  IF altar IS NOT NULL AND altar <> '' THEN power := power || altar; END IF;

  -- Keep units the person already had; drop newly added ones that unlock access.
  SELECT string_agg(btrim(x.u), ', ' ORDER BY x.ord) INTO cleaned
  FROM unnest(string_to_array(NEW.church_unit, ',')) WITH ORDINALITY AS x(u, ord)
  WHERE btrim(x.u) <> ''
    AND (lower(btrim(x.u)) = ANY(old_units)
         OR NOT (
           (lower(btrim(x.u)) = ANY(kids) AND NOT kids_leader)
           OR lower(replace(x.u, ' ', '')) LIKE '%pastoralcare%'
           OR EXISTS (SELECT 1 FROM regexp_split_to_table(lower(x.u), '[;|]') AS t(part)
                      WHERE btrim(t.part) = ANY(power))
         ));
  NEW.church_unit := cleaned;
  RETURN NEW;
END $function$;

-- 7. Billing notices are for church admins only -------------------------------
DROP POLICY "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications" ON public.notifications
FOR SELECT TO authenticated USING (
  auth.uid() = user_id AND public.user_has_tenant_access(tenant_id)
  AND (type IS NULL OR type NOT IN ('billing', 'subscription_renewal', 'sms_low')
       OR public.is_admin(auth.uid(), tenant_id))
);