-- 1. Disabled accounts lose access during their remaining session
CREATE OR REPLACE FUNCTION public.session_account_disabled()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = auth.uid() AND u.banned_until IS NOT NULL AND u.banned_until > now())
$fn$;
REVOKE ALL ON FUNCTION public.session_account_disabled() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.session_account_disabled() TO service_role;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN public.rpc_probe_blocked('is_admin', _user_id) THEN false
              WHEN _user_id = auth.uid() AND public.session_account_disabled() THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'super_admin')
      AND (tenant_id = _tenant_id OR role = 'super_admin')
  )
  OR EXISTS (
    SELECT 1 FROM public.tenant_memberships
    WHERE user_id = _user_id AND tenant_id = _tenant_id
      AND role IN ('owner', 'admin')
  )
  ) END
$fn$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN public.rpc_probe_blocked('has_role', _user_id) THEN false
              WHEN _user_id = auth.uid() AND public.session_account_disabled() THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND (
        _role <> 'super_admin'::app_role
        OR tenant_id IS NULL
      )
  )
  ) END
$fn$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN public.rpc_probe_blocked('has_role', _user_id) THEN false
              WHEN _user_id = auth.uid() AND public.session_account_disabled() THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role AND tenant_id = _tenant_id
  )
  ) END
$fn$;

CREATE OR REPLACE FUNCTION public.is_reports_officer(_user_id uuid, _tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN public.rpc_probe_blocked('is_reports_officer', _user_id) THEN false
              WHEN _user_id = auth.uid() AND public.session_account_disabled() THEN false ELSE (
SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = 'reports_officer'::app_role
      AND tenant_id = _tenant_id
      AND _tenant_id IS NOT NULL
  )
  ) END
$fn$;

CREATE OR REPLACE FUNCTION public.user_has_tenant_access(_tenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT CASE
    WHEN _tenant_id IS NULL THEN FALSE
    WHEN public.session_account_disabled() THEN FALSE
    ELSE EXISTS (
      SELECT 1 FROM public.tenant_memberships
      WHERE user_id = auth.uid() AND tenant_id = _tenant_id
    )
  END
$fn$;

-- 2. Course registrations: no reopening, no cross-church links
CREATE OR REPLACE FUNCTION public.approve_course_registration(_registration_id uuid)
 RETURNS TABLE(id uuid, student_number text, status text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
  v_tenant uuid; v_course uuid; v_member uuid; v_existing text; v_new text; v_status text;
BEGIN
  SELECT cr.tenant_id, cr.course_id, cr.member_id, cr.student_number, cr.status
    INTO v_tenant, v_course, v_member, v_existing, v_status
  FROM public.course_registrations cr
  WHERE cr.id = _registration_id
  FOR UPDATE;

  IF v_tenant IS NULL THEN RAISE EXCEPTION 'Registration not found'; END IF;
  IF NOT (public.is_admin(auth.uid(), v_tenant)) THEN RAISE EXCEPTION 'Not authorised'; END IF;

  IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = v_member AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(v_status, 'pending') NOT IN ('pending', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'This registration is already % and cannot be approved again', v_status USING ERRCODE = '42501';
  END IF;

  IF v_existing IS NULL OR v_existing = '' THEN
    v_new := public.next_student_number(v_tenant, v_course, CURRENT_DATE);
  ELSE
    v_new := v_existing;
  END IF;

  UPDATE public.course_registrations
     SET status = 'approved',
         approved_at = COALESCE(approved_at, now()),
         approved_by = COALESCE(approved_by, auth.uid()),
         student_number = v_new
   WHERE course_registrations.id = _registration_id;

  RETURN QUERY
    SELECT cr.id, cr.student_number, cr.status
    FROM public.course_registrations cr
    WHERE cr.id = _registration_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.course_registrations_same_church()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE v_member_tenant uuid; v_course_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_member_tenant FROM public.members WHERE id = NEW.member_id;
  SELECT tenant_id INTO v_course_tenant FROM public.exam_titles WHERE id = NEW.course_id;
  IF NEW.tenant_id IS NULL
     OR v_member_tenant IS DISTINCT FROM NEW.tenant_id
     OR (NEW.course_id IS NOT NULL AND v_course_tenant IS DISTINCT FROM NEW.tenant_id) THEN
    RAISE EXCEPTION 'The member and the course must belong to the same church as the registration' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'completed' AND NEW.status IS DISTINCT FROM OLD.status
     AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RAISE EXCEPTION 'A completed registration cannot be reopened' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS trg_course_registrations_same_church ON public.course_registrations;
CREATE TRIGGER trg_course_registrations_same_church
  BEFORE INSERT OR UPDATE OF tenant_id, member_id, course_id, status ON public.course_registrations
  FOR EACH ROW EXECUTE FUNCTION public.course_registrations_same_church();

-- 3. Nobody records their own exam result or certificate
CREATE OR REPLACE FUNCTION public.exam_attempts_guard_insert()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF NOT public.has_role(auth.uid(), 'super_admin'::app_role)
     AND NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN
    RAISE EXCEPTION 'Exam results can only be recorded by the marking service';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must record your own exam result' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

CREATE OR REPLACE FUNCTION public.training_completions_no_self_issue()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another church admin must record your own certificate' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;

-- 4. Leaders see only the texts they sent
DROP POLICY IF EXISTS "Admins/leaders can view sms logs" ON public.sms_log;
CREATE POLICY "Admins view all, leaders view own sent sms logs" ON public.sms_log
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid(), tenant_id)
    OR (sender_id = auth.uid() AND public.user_has_tenant_access(tenant_id)
        AND (public.has_role(auth.uid(), 'unit_leader'::app_role, tenant_id)
             OR public.has_role(auth.uid(), 'wsf_leader'::app_role, tenant_id)))
  );

-- 5. Children Church: one active check-in, one pickup
CREATE UNIQUE INDEX IF NOT EXISTS child_checkins_one_active_per_child
  ON public.child_checkins (child_id) WHERE status = 'checked_in';

CREATE OR REPLACE FUNCTION public.checkin_child(_child_id uuid, _pin text, _parent_member_id uuid)
 RETURNS child_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $fn$
DECLARE
  _tenant uuid;
  _new_id uuid := gen_random_uuid();
  _row public.child_checkins;
  _child_name text;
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

  INSERT INTO public.child_checkins(
    id, tenant_id, child_id, service_date, dropoff_at, dropoff_worker_user_id,
    dropoff_parent_member_id, pin_code_hash, status
  ) VALUES (
    _new_id, _tenant, _child_id, CURRENT_DATE, now(), auth.uid(),
    _parent_member_id,
    encode(extensions.digest(_pin || '|' || _new_id::text, 'sha256'::text), 'hex'),
    'checked_in'
  ) RETURNING * INTO _row;

  RETURN _row;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.release_child(_checkin_id uuid, _method text, _pin text DEFAULT NULL::text, _adult_member_id uuid DEFAULT NULL::uuid, _delegation_code text DEFAULT NULL::text, _override_reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS child_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $fn$
DECLARE
  _row public.child_checkins;
  _tenant uuid;
  _ok boolean := false;
  _deleg_id uuid;
  _is_leader boolean;
  _is_worker boolean;
  _is_admin boolean;
  _hash text;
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

  IF _method = 'pin' THEN
    IF _pin IS NULL OR _adult_member_id IS NULL THEN RAISE EXCEPTION 'PIN and adult required'; END IF;
    _hash := encode(extensions.digest(_pin || '|' || _checkin_id::text, 'sha256'::text), 'hex');
    IF _hash <> _row.pin_code_hash THEN RAISE EXCEPTION 'Incorrect PIN'; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.child_guardians g
      WHERE g.child_id = _row.child_id AND g.member_id = _adult_member_id AND g.can_pickup = true
    ) THEN
      RAISE EXCEPTION 'Adult is not on the authorised pickup list';
    END IF;
    _ok := true;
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
    _hash := encode(extensions.digest(upper(_delegation_code) || '|' || _row.child_id::text, 'sha256'::text), 'hex');
    SELECT id INTO _deleg_id FROM public.child_pickup_delegations
     WHERE child_id = _row.child_id
       AND tenant_id = _tenant
       AND code_hash = _hash
       AND used_at IS NULL
       AND expires_at > now()
       AND valid_on = _row.service_date
     LIMIT 1;
    IF _deleg_id IS NULL THEN RAISE EXCEPTION 'Invalid or expired delegation code'; END IF;
    UPDATE public.child_pickup_delegations SET used_at = now(), used_by_worker_user_id = auth.uid() WHERE id = _deleg_id;
    _ok := true;
  ELSIF _method = 'leader_override' THEN
    IF NOT (_is_leader OR _is_admin) THEN RAISE EXCEPTION 'Only leaders may override'; END IF;
    IF _override_reason IS NULL OR length(btrim(_override_reason)) < 5 THEN RAISE EXCEPTION 'Override reason required'; END IF;
    _ok := true;
  ELSE
    RAISE EXCEPTION 'Unknown method: %', _method;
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
      status = 'picked_up'
  WHERE id = _checkin_id AND pickup_at IS NULL
  RETURNING * INTO _row;
  PERFORM set_config('app.child_checkin_rpc', 'off', true);

  RETURN _row;
END;
$fn$;

-- 6. Suspended churches: admins can no longer write sermon notes
CREATE OR REPLACE FUNCTION public.can_write_sermon_notes()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
  SELECT auth.uid() IS NOT NULL AND NOT public.session_account_disabled() AND (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships m
      WHERE m.user_id = auth.uid()
        AND NOT public.tenant_is_suspended(m.tenant_id)
    )
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'super_admin' AND r.tenant_id IS NULL)
    OR EXISTS (
      SELECT 1 FROM public.personal_note_overrides o
      WHERE o.user_id = auth.uid() AND o.mode = 'grant'
        AND (o.expires_at IS NULL OR o.expires_at > now())
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.personal_note_subscriptions s
        WHERE s.user_id = auth.uid()
          AND (
            (s.status = 'active' AND s.current_period_end > now() - interval '3 days')
            OR (s.status = 'trialing' AND s.stripe_subscription_id IS NOT NULL AND s.current_period_end > now() - interval '3 days')
            OR (s.status = 'trialing' AND s.stripe_subscription_id IS NULL AND s.current_period_end > now())
          )
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.personal_note_overrides o
        WHERE o.user_id = auth.uid() AND o.mode = 'block'
          AND (o.expires_at IS NULL OR o.expires_at > now())
      )
    )
  )
$fn$;

-- 7. Leaders add their own attendance only like any other member
CREATE OR REPLACE FUNCTION public.attendance_records_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $fn$
DECLARE
  _own boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    _own := EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid());
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN
      NEW.checked_in_at := now();
      IF _own THEN
        IF NOT public.session_open_for_self_checkin(NEW.session_id) THEN
          RAISE EXCEPTION 'You can only add your own attendance while the meeting is open. Ask a church admin to record it.' USING ERRCODE = '42501';
        END IF;
        NEW.check_in_method := 'self';
      END IF;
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
END $fn$;

-- 8. Only church admins reopen a finished or cancelled transport booking
CREATE OR REPLACE FUNCTION public.transportation_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $fn$
DECLARE
  _uid uuid := auth.uid();
  _skip text[] := ARRAY['passenger_acknowledged_at','updated_at'];
  _own boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon')
     OR public.has_role(_uid, 'super_admin'::app_role)
     OR public.is_admin(_uid, NEW.tenant_id) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status IN ('Completed','Cancelled')
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'This booking is already %. Only a church admin can reopen it.', lower(OLD.status::text) USING ERRCODE = '42501';
  END IF;

  _own := (NEW.user_id = _uid) OR (TG_OP = 'UPDATE' AND OLD.user_id = _uid);

  IF public.is_transport_staff(_uid, NEW.tenant_id) AND NOT _own THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'Pending';
    NEW.assigned_to := NULL; NEW.assigned_at := NULL;
    NEW.driver_user_id := NULL; NEW.assigned_driver := NULL; NEW.driver_phone := NULL;
    NEW.auto_matched := false; NEW.pickup_order := NULL;
    NEW.notified_at := NULL; NEW.checked_in_at := NULL; NEW.picked_up_at := NULL; NEW.no_show_at := NULL;
    NEW.passenger_acknowledged_at := NULL; NEW.checkin_notes := NULL;
    RETURN NEW;
  END IF;

  IF NOT _own AND (_uid = OLD.assigned_to OR _uid = OLD.driver_user_id) THEN
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to
       OR NEW.driver_user_id IS DISTINCT FROM OLD.driver_user_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.member_id IS DISTINCT FROM OLD.member_id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'Only transport leaders can change who handles or drives a booking';
    END IF;
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - _skip) IS DISTINCT FROM (to_jsonb(OLD) - _skip) THEN
    RAISE EXCEPTION 'You can only acknowledge your own booking; another transport leader must make changes';
  END IF;
  RETURN NEW;
END $fn$;