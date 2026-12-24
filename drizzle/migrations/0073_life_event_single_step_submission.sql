CREATE OR REPLACE FUNCTION public.is_life_event_approver(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.rpc_probe_blocked('is_life_event_approver', _user_id) THEN RETURN false; END IF;
  IF _user_id IS NULL OR _tenant_id IS NULL THEN RETURN false; END IF;
  RETURN public.is_admin(_user_id, _tenant_id)
    OR EXISTS (SELECT 1 FROM public.unit_leader_assignments WHERE user_id = _user_id AND tenant_id = _tenant_id)
    OR EXISTS (SELECT 1 FROM public.wsf_centres c JOIN public.members lm ON lm.id = c.leader_id AND lm.tenant_id = _tenant_id
               WHERE lm.user_id = _user_id AND c.tenant_id = _tenant_id);
END $function$;

-- Internal: the leaders who may review a life event for this member.
CREATE OR REPLACE FUNCTION public.life_event_route_for(_tenant_id uuid, _member_id uuid, _exclude uuid)
 RETURNS TABLE(kind text, user_id uuid, label text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 'home_cell_leader'::text, lm.user_id, c.name::text
  FROM public.members m
  JOIN public.wsf_centres c ON c.id = m.wsf_centre_id AND c.tenant_id = _tenant_id
  JOIN public.members lm ON lm.id = c.leader_id AND lm.tenant_id = _tenant_id
  WHERE m.id = _member_id AND m.tenant_id = _tenant_id
    AND lm.user_id IS NOT NULL
    AND lm.user_id IS DISTINCT FROM _exclude
    AND lm.user_id IS DISTINCT FROM m.user_id
  UNION
  SELECT 'unit_leader'::text, ula.user_id, ula.unit_name::text
  FROM public.members m
  CROSS JOIN LATERAL unnest(string_to_array(coalesce(m.church_unit, ''), ',')) AS u(name)
  JOIN public.unit_leader_assignments ula
    ON ula.tenant_id = _tenant_id AND lower(btrim(ula.unit_name)) = lower(btrim(u.name))
  WHERE m.id = _member_id AND m.tenant_id = _tenant_id
    AND btrim(u.name) <> ''
    AND ula.user_id IS DISTINCT FROM _exclude
    AND ula.user_id IS DISTINCT FROM m.user_id
$function$;
REVOKE ALL ON FUNCTION public.life_event_route_for(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Internal: may the signed-in person submit a life event for this member?
CREATE OR REPLACE FUNCTION public.life_event_can_submit_for(_tenant_id uuid, _member_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR _tenant_id IS NULL OR _member_id IS NULL
     OR NOT public.mfa_satisfied() OR NOT public.user_has_tenant_access(_tenant_id) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.members m WHERE m.id = _member_id AND m.tenant_id = _tenant_id
                 AND (m.user_id = _uid OR public.is_pastoral_staff(_uid, _tenant_id)));
END $function$;
REVOKE ALL ON FUNCTION public.life_event_can_submit_for(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.life_event_route_options(_tenant_id uuid, _member_id uuid)
 RETURNS TABLE(kind text, label text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.life_event_can_submit_for(_tenant_id, _member_id) THEN
    RAISE EXCEPTION 'You cannot submit a life event for this member';
  END IF;
  RETURN QUERY SELECT DISTINCT r.kind, r.label FROM public.life_event_route_for(_tenant_id, _member_id, auth.uid()) r ORDER BY 1, 2;
END $function$;
REVOKE ALL ON FUNCTION public.life_event_route_options(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.life_event_route_options(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_life_event(
  _tenant_id uuid, _member_id uuid, _subtype public.life_event_subtype, _subject_name text,
  _event_date date, _pastor_requested boolean, _notes text, _route text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _name text := btrim(coalesce(_subject_name, ''));
  _details text := nullif(btrim(coalesce(_notes, '')), '');
  _kinds text[];
  _users uuid[];
  _label text;
  _case uuid;
  _id uuid;
BEGIN
  IF NOT public.life_event_can_submit_for(_tenant_id, _member_id) THEN
    RAISE EXCEPTION 'You cannot submit a life event for this member';
  END IF;
  IF _subtype IS NULL THEN RAISE EXCEPTION 'Please choose the life event'; END IF;
  IF _name = '' OR length(_name) > 200 THEN
    RAISE EXCEPTION 'Please enter the name of the person involved (up to 200 characters)';
  END IF;
  IF length(coalesce(_details, '')) > 4000 THEN
    RAISE EXCEPTION 'Additional details are too long';
  END IF;

  SELECT array_agg(DISTINCT r.kind), array_agg(DISTINCT r.user_id) INTO _kinds, _users
  FROM public.life_event_route_for(_tenant_id, _member_id, _uid) r
  WHERE r.kind = ANY(coalesce(_route, '{}'));
  IF coalesce(array_length(_users, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Please select at least one approver (Home Cell Leader or Unit Leader) other than yourself';
  END IF;

  _label := CASE _subtype::text
    WHEN 'childbirth' THEN 'Childbirth'
    WHEN 'naming_dedication' THEN 'Naming / Dedication'
    WHEN 'marriage' THEN 'Marriage'
    WHEN 'bereavement' THEN 'Bereavement'
    ELSE initcap(replace(_subtype::text, '_', ' ')) END;

  INSERT INTO public.pastoral_care (tenant_id, member_id, care_type, subject, description, status, confidential, created_by)
  VALUES (_tenant_id, _member_id, 'Life Event', _label || ': ' || _name, _details, 'Open', false, _uid)
  RETURNING id INTO _case;

  INSERT INTO public.life_event_requests (tenant_id, pastoral_care_id, member_id, created_by, subtype, subject_name,
    event_date, pastor_requested, notes, approval_route, route_user_ids)
  VALUES (_tenant_id, _case, _member_id, _uid, _subtype, _name, _event_date, coalesce(_pastor_requested, false),
    _details, _kinds, _users)
  RETURNING id INTO _id;

  INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
  SELECT u, _tenant_id, 'Life event awaiting your review', _label || ': ' || _name,
         'pastoral_life_event', _id, 'life_event_requests'
  FROM unnest(_users) u;

  RETURN _id;
END $function$;
REVOKE ALL ON FUNCTION public.submit_life_event(uuid, uuid, public.life_event_subtype, text, date, boolean, text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_life_event(uuid, uuid, public.life_event_subtype, text, date, boolean, text, text[]) TO authenticated;