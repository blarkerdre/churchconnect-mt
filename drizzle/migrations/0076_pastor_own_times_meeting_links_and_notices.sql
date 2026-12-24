
-- Pastors may manage their own times -------------------------------------
CREATE OR REPLACE FUNCTION public.pastor_can_manage_own_times(_tenant_id uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR _tenant_id IS NULL OR NOT public.user_has_tenant_access(_tenant_id) THEN RETURN false; END IF;
  RETURN public.is_pastoral_staff(_uid, _tenant_id)
      OR EXISTS (SELECT 1 FROM public.pastor_availability a WHERE a.tenant_id = _tenant_id AND a.pastor_user_id = _uid);
END $$;
REVOKE ALL ON FUNCTION public.pastor_can_manage_own_times(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pastor_can_manage_own_times(uuid) TO authenticated;

CREATE POLICY pastor_availability_own_insert ON public.pastor_availability FOR INSERT TO authenticated
  WITH CHECK (pastor_user_id = (select auth.uid()) AND public.pastor_can_manage_own_times(tenant_id));
CREATE POLICY pastor_availability_own_update ON public.pastor_availability FOR UPDATE TO authenticated
  USING (pastor_user_id = (select auth.uid()) AND public.pastor_can_manage_own_times(tenant_id))
  WITH CHECK (pastor_user_id = (select auth.uid()) AND public.pastor_can_manage_own_times(tenant_id));
CREATE POLICY pastor_availability_own_delete ON public.pastor_availability FOR DELETE TO authenticated
  USING (pastor_user_id = (select auth.uid()) AND public.pastor_can_manage_own_times(tenant_id));

-- A private video room for each booking -----------------------------------
CREATE OR REPLACE FUNCTION public.pastoral_new_meeting_link() RETURNS text
LANGUAGE sql VOLATILE SET search_path TO 'public' AS $$
  SELECT 'https://meet.jit.si/Pastoral-' || replace(gen_random_uuid()::text, '-', '')
$$;
REVOKE ALL ON FUNCTION public.pastoral_new_meeting_link() FROM PUBLIC, anon, authenticated;

-- Email and text notices are sent by server code ---------------------------
CREATE OR REPLACE FUNCTION public.dispatch_pastoral_appointment_notice(_appointment_id uuid, _tenant_id uuid, _event text, _actor uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  SELECT token INTO _token FROM public.internal_job_tokens WHERE name = 'scheduler';
  IF _token IS NOT NULL THEN
    PERFORM net.http_post(url := 'https://qfordhikmtgedfybktjg.supabase.co/functions/v1/notify-pastoral-appointment',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-token', _token),
      body := jsonb_build_object('appointment_id', _appointment_id, 'tenant_id', _tenant_id, 'event', _event, 'actor_user_id', _actor));
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'appointment notice not queued: %', SQLERRM;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_pastoral_appointment_notice(uuid, uuid, text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.book_pastoral_appointment(
  _tenant_id uuid, _pastor_user_id uuid, _starts_at timestamptz, _mode text, _reason text DEFAULT NULL, _member_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _uid uuid := auth.uid(); _tz text; _member uuid; _member_user uuid; _member_name text;
  _slot record; _id uuid; _when text; _how text; _staff boolean;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() OR NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'You need to be signed in to this church to book an appointment';
  END IF;
  IF public.tenant_is_suspended(_tenant_id) AND NOT public.is_admin(_uid, _tenant_id)
     AND NOT public.has_role(_uid, 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'This church''s account is suspended';
  END IF;
  IF _mode IS NULL OR _mode NOT IN ('physical','video') THEN RAISE EXCEPTION 'Choose a video or in-person appointment'; END IF;
  IF _pastor_user_id IS NULL OR _starts_at IS NULL THEN RAISE EXCEPTION 'Choose a pastor and a time'; END IF;
  _staff := public.is_pastoral_staff(_uid, _tenant_id);

  IF _member_id IS NULL THEN
    SELECT m.id, m.user_id, btrim(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,''))
      INTO _member, _member_user, _member_name
    FROM public.members m WHERE m.user_id = _uid AND m.tenant_id = _tenant_id ORDER BY m.created_at LIMIT 1;
    IF _member IS NULL THEN RAISE EXCEPTION 'Your account is not linked to a member record in this church yet'; END IF;
  ELSE
    SELECT m.id, m.user_id, btrim(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,''))
      INTO _member, _member_user, _member_name
    FROM public.members m WHERE m.id = _member_id AND m.tenant_id = _tenant_id;
    IF _member IS NULL THEN RAISE EXCEPTION 'The member must belong to this church'; END IF;
    IF _member_user IS DISTINCT FROM _uid AND NOT _staff THEN
      RAISE EXCEPTION 'Only pastoral staff can book for another member';
    END IF;
  END IF;
  IF _member_user = _pastor_user_id THEN RAISE EXCEPTION 'A pastor cannot book an appointment with themselves'; END IF;

  IF NOT _staff AND (SELECT count(*) FROM public.pastoral_appointments p
       WHERE p.tenant_id = _tenant_id AND p.member_id = _member AND p.status = 'Scheduled' AND p.starts_at > now()) >= 2 THEN
    RAISE EXCEPTION 'You already have two upcoming appointments. Cancel one before booking another.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_pastor_user_id::text, 0));
  _tz := public.pastoral_tz(_tenant_id);
  SELECT s.* INTO _slot
  FROM public.pastor_slots_internal(_tenant_id, (_starts_at AT TIME ZONE _tz)::date, (_starts_at AT TIME ZONE _tz)::date) s
  WHERE s.pastor_user_id = _pastor_user_id AND s.starts_at = _starts_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'That time is no longer available. Please choose another.'; END IF;
  IF NOT (_mode = ANY (_slot.modes)) THEN
    RAISE EXCEPTION 'This pastor does not offer that kind of appointment at this time';
  END IF;

  INSERT INTO public.pastoral_appointments
    (tenant_id, pastor_user_id, pastor_name, member_id, booked_by, starts_at, ends_at, mode, reason, location, video_link)
  VALUES (_tenant_id, _pastor_user_id, public.pastoral_person_name(_pastor_user_id, _tenant_id), _member, _uid,
          _slot.starts_at, _slot.ends_at, _mode, _reason,
          CASE WHEN _mode = 'physical' THEN _slot.location END,
          CASE WHEN _mode = 'video' THEN coalesce(_slot.video_link, public.pastoral_new_meeting_link()) END)
  RETURNING id INTO _id;

  _when := to_char(_slot.starts_at AT TIME ZONE _tz, 'Dy DD Mon YYYY "at" HH24:MI');
  _how := CASE WHEN _mode = 'video' THEN 'video call' ELSE 'in person' END;
  INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
  VALUES (_pastor_user_id, _tenant_id, 'New appointment booked', _member_name || ' - ' || _when || ' (' || _how || ')',
          'pastoral_care', _id, 'pastoral_appointments');
  IF _member_user IS NOT NULL AND _member_user <> _uid THEN
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    VALUES (_member_user, _tenant_id, 'An appointment was booked for you', _when || ' (' || _how || ')',
            'pastoral_care', _id, 'pastoral_appointments');
  END IF;
  PERFORM public.dispatch_pastoral_appointment_notice(_id, _tenant_id, 'booked', _uid);
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_pastoral_appointment(_appointment_id uuid, _reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _a public.pastoral_appointments; _member_user uuid; _when text;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() THEN RAISE EXCEPTION 'Please sign in'; END IF;
  SELECT * INTO _a FROM public.pastoral_appointments WHERE id = _appointment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
  SELECT m.user_id INTO _member_user FROM public.members m WHERE m.id = _a.member_id;
  IF NOT (public.has_role(_uid, 'super_admin'::app_role)
          OR (public.user_has_tenant_access(_a.tenant_id)
              AND (_a.pastor_user_id = _uid OR _a.booked_by = _uid OR _member_user = _uid OR public.is_admin(_uid, _a.tenant_id)))) THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;
  IF _a.status <> 'Scheduled' THEN RAISE EXCEPTION 'Only a scheduled appointment can be cancelled'; END IF;
  UPDATE public.pastoral_appointments
     SET status = 'Cancelled', cancelled_by = _uid, cancel_reason = nullif(left(btrim(coalesce(_reason,'')), 500), '')
   WHERE id = _a.id;
  _when := to_char(_a.starts_at AT TIME ZONE public.pastoral_tz(_a.tenant_id), 'Dy DD Mon YYYY "at" HH24:MI');
  INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
  SELECT u, _a.tenant_id, 'Appointment cancelled', _when, 'pastoral_care', _a.id, 'pastoral_appointments'
  FROM (SELECT DISTINCT x FROM unnest(ARRAY[_a.pastor_user_id, _member_user]) x WHERE x IS NOT NULL AND x <> _uid) t(u);
  PERFORM public.dispatch_pastoral_appointment_notice(_a.id, _a.tenant_id, 'cancelled', _uid);
END $$;

CREATE OR REPLACE FUNCTION public.update_pastoral_appointment(_appointment_id uuid, _status text, _video_link text DEFAULT NULL, _location text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _a public.pastoral_appointments; _member_user uuid; _link text; _loc text; _when text;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() THEN RAISE EXCEPTION 'Please sign in'; END IF;
  SELECT * INTO _a FROM public.pastoral_appointments WHERE id = _appointment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
  SELECT m.user_id INTO _member_user FROM public.members m WHERE m.id = _a.member_id;
  IF NOT (public.has_role(_uid, 'super_admin'::app_role)
          OR (public.user_has_tenant_access(_a.tenant_id) AND (_a.pastor_user_id = _uid OR public.is_admin(_uid, _a.tenant_id)))) THEN
    RAISE EXCEPTION 'Only the pastor or a church admin can update this appointment';
  END IF;
  IF _member_user = _uid THEN RAISE EXCEPTION 'You cannot record the outcome of your own appointment'; END IF;
  IF _status IS NULL OR _status NOT IN ('Scheduled','Completed','No Show') THEN RAISE EXCEPTION 'Unknown status'; END IF;
  IF _a.status = 'Cancelled' THEN RAISE EXCEPTION 'A cancelled appointment cannot be changed'; END IF;
  IF _status IN ('Completed','No Show') AND _a.starts_at > now() THEN
    RAISE EXCEPTION 'This can only be recorded once the appointment time has come';
  END IF;
  _link := nullif(btrim(coalesce(_video_link, '')), '');
  _loc := nullif(btrim(coalesce(_location, '')), '');
  UPDATE public.pastoral_appointments SET status = _status, video_link = _link, location = _loc WHERE id = _a.id;
  IF _member_user IS NOT NULL AND _status = 'Scheduled'
     AND (_link IS DISTINCT FROM _a.video_link OR _loc IS DISTINCT FROM _a.location) THEN
    _when := to_char(_a.starts_at AT TIME ZONE public.pastoral_tz(_a.tenant_id), 'Dy DD Mon YYYY "at" HH24:MI');
    INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
    VALUES (_member_user, _a.tenant_id, 'Your appointment details were updated',
            _when || ' - ' || coalesce(_loc, CASE WHEN _link IS NOT NULL THEN 'video link added' ELSE 'details changed' END),
            'pastoral_care', _a.id, 'pastoral_appointments');
    PERFORM public.dispatch_pastoral_appointment_notice(_a.id, _a.tenant_id, 'updated', _uid);
  END IF;
END $$;
