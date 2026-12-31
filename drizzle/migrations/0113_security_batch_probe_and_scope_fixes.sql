-- 1. Direct permission probes: block signed-out callers too (server code with the service role is still allowed)
CREATE OR REPLACE FUNCTION public.rpc_probe_blocked(_fn text, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(current_setting('request.path', true), '') = '/rpc/' || _fn
     AND coalesce(auth.role(), 'anon') <> 'service_role'
     AND (auth.uid() IS NULL OR _user_id IS DISTINCT FROM auth.uid())
$function$;

-- 2. Testimony recipient address: admins only
DROP POLICY "Members view non-sensitive settings, admins view all" ON public.app_settings;
CREATE POLICY "Members view non-sensitive settings, admins view all" ON public.app_settings
  FOR SELECT TO authenticated
  USING (user_has_tenant_access(tenant_id) AND (is_admin(auth.uid(), tenant_id) OR (key <> ALL (ARRAY['africastalking_api_key'::text, 'africastalking_username'::text, 'africastalking_sender_id'::text, 'termii_api_key'::text, 'termii_sender_id'::text, 'custom_sms_provider_config'::text, 'custom_voice_provider_config'::text, 'testimony_recipient_email'::text]))));

-- 3. Deactivated courses: admins and reports officers only
DROP POLICY "Authenticated can view exam titles" ON public.exam_titles;
CREATE POLICY "Authenticated can view exam titles" ON public.exam_titles
  FOR SELECT TO authenticated
  USING (user_has_tenant_access(tenant_id) AND is_active IS TRUE);

-- 4. Pricing plans: own church's plan only
CREATE OR REPLACE FUNCTION public.my_pricing_plan_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(array_agg(DISTINCT x.pid), '{}'::uuid[]) FROM (
    SELECT t.pricing_plan_id AS pid FROM public.tenants t
      WHERE t.pricing_plan_id IS NOT NULL AND t.id = ANY ((SELECT public.my_tenant_ids())::uuid[])
    UNION ALL
    SELECT s.pricing_plan_id FROM public.tenant_subscriptions s
      WHERE s.pricing_plan_id IS NOT NULL AND s.tenant_id = ANY ((SELECT public.my_tenant_ids())::uuid[])
  ) x
$function$;
REVOKE ALL ON FUNCTION public.my_pricing_plan_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_pricing_plan_ids() TO authenticated, service_role;

DROP POLICY "Anyone can view active pricing plans" ON public.pricing_plans;
CREATE POLICY "People view their own church's pricing plan" ON public.pricing_plans
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role) OR id = ANY ((SELECT public.my_pricing_plan_ids())::uuid[]));
REVOKE ALL ON public.pricing_plans FROM anon;

-- 5. Transport: No-Show is final for non-admins
CREATE OR REPLACE FUNCTION public.transportation_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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

  IF TG_OP = 'UPDATE' AND OLD.status IN ('Completed','Cancelled','No-Show')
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
END $function$;

-- 6. Approve shortcut must not restore a rejected registration
CREATE OR REPLACE FUNCTION public.approve_course_registration(_registration_id uuid)
 RETURNS TABLE(id uuid, student_number text, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  IF COALESCE(v_status, 'pending') = 'rejected' THEN
    RAISE EXCEPTION 'This registration was rejected. Change its status in Applications before approving it.' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(v_status, 'pending') NOT IN ('pending', 'approved') THEN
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
$function$;

-- 7. Join requests stay inside one church
CREATE OR REPLACE FUNCTION public.unit_join_requests_member_same_tenant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'This person does not belong to this church' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.unit_join_requests_member_same_tenant() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_unit_join_requests_member_same_tenant ON public.unit_join_requests;
CREATE TRIGGER trg_unit_join_requests_member_same_tenant
  BEFORE INSERT OR UPDATE OF member_id, tenant_id ON public.unit_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.unit_join_requests_member_same_tenant();

CREATE OR REPLACE FUNCTION public.approve_join_request(p_request_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _req record;
  _is_admin boolean;
  _can_approve boolean;
  _member_user_id uuid;
  _target_label text;
  _existing_units text;
  _new_units text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO _req FROM public.unit_join_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;
  IF _req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is not pending';
  END IF;

  _is_admin := public.is_admin(auth.uid(), _req.tenant_id);
  _can_approve := _is_admin;

  IF NOT _can_approve AND _req.request_type = 'unit' THEN
    _can_approve := public.is_unit_leader_for_session(auth.uid(), _req.unit_name, _req.tenant_id);
  END IF;
  IF NOT _can_approve AND _req.request_type = 'home_cell' THEN
    _can_approve := public.is_home_cell_leader_for_centre(auth.uid(), _req.wsf_centre_id, _req.tenant_id);
  END IF;

  IF NOT _can_approve THEN
    RAISE EXCEPTION 'You are not authorized to approve this request';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = _req.member_id AND m.tenant_id = _req.tenant_id) THEN
    RAISE EXCEPTION 'This person does not belong to this church' USING ERRCODE = '42501';
  END IF;

  -- Apply to member
  IF _req.request_type = 'unit' THEN
    SELECT church_unit INTO _existing_units FROM public.members WHERE id = _req.member_id AND tenant_id = _req.tenant_id;
    -- Dedup case-insensitive
    IF _existing_units IS NULL OR btrim(_existing_units) = '' THEN
      _new_units := _req.unit_name;
    ELSIF EXISTS (
      SELECT 1 FROM unnest(string_to_array(_existing_units, ',')) AS t(u)
      WHERE lower(btrim(t.u)) = lower(btrim(_req.unit_name))
    ) THEN
      _new_units := _existing_units;
    ELSE
      _new_units := _existing_units || ', ' || _req.unit_name;
    END IF;
    UPDATE public.members
    SET church_unit = _new_units, updated_at = now()
    WHERE id = _req.member_id AND tenant_id = _req.tenant_id;
    _target_label := _req.unit_name;
  ELSE
    UPDATE public.members
    SET wsf_centre_id = _req.wsf_centre_id,
        winners_satellite = true,
        updated_at = now()
    WHERE id = _req.member_id AND tenant_id = _req.tenant_id;
    SELECT name INTO _target_label FROM public.wsf_centres WHERE id = _req.wsf_centre_id AND tenant_id = _req.tenant_id;
    _target_label := COALESCE(_target_label, 'Home Cell');
  END IF;

  -- Mark approved
  UPDATE public.unit_join_requests
  SET status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  WHERE id = p_request_id;

  -- Audit log
  INSERT INTO public.audit_log (user_id, tenant_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), _req.tenant_id, 'join_request_approve', 'unit_join_requests', p_request_id::text,
    jsonb_build_object(
      'member_id', _req.member_id,
      'request_type', _req.request_type,
      'target', _target_label
    )
  );

  -- Notify member
  SELECT user_id INTO _member_user_id FROM public.members WHERE id = _req.member_id AND tenant_id = _req.tenant_id;
  IF _member_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    VALUES (
      _member_user_id, _req.tenant_id,
      'Join Request Approved',
      'Your request to join ' || _target_label || ' has been approved.',
      'general', p_request_id::text, 'unit_join_request'
    );
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.approve_join_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_join_request(uuid) TO authenticated, service_role;

-- 8. Archived children's pickup links hidden from team members
DROP POLICY "Child guardians select" ON public.child_guardians;
CREATE POLICY "Child guardians select" ON public.child_guardians
  FOR SELECT TO authenticated
  USING (is_admin(auth.uid(), tenant_id) OR is_reports_officer(auth.uid(), tenant_id) OR is_children_church_leader(auth.uid(), tenant_id) OR (is_children_church_member(auth.uid(), tenant_id) AND (NOT child_is_archived(child_id)) AND (child_is_current(child_id) OR is_child_active_today(auth.uid(), child_id, tenant_id))) OR ((is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR is_child_co_parent(auth.uid(), child_id, tenant_id)) AND (NOT child_is_archived(child_id))));