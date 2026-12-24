CREATE TABLE public.pastor_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pastor_user_id uuid NOT NULL,
  weekday smallint,
  specific_date date,
  unavailable boolean NOT NULL DEFAULT false,
  start_time time NOT NULL DEFAULT '09:00',
  end_time time NOT NULL DEFAULT '17:00',
  slot_minutes integer NOT NULL DEFAULT 30,
  modes text[] NOT NULL DEFAULT ARRAY['physical','video'],
  location text,
  video_link text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pastor_availability_day_kind CHECK ((weekday IS NULL) <> (specific_date IS NULL)),
  CONSTRAINT pastor_availability_weekday CHECK (weekday IS NULL OR weekday BETWEEN 0 AND 6),
  CONSTRAINT pastor_availability_times CHECK (end_time > start_time),
  CONSTRAINT pastor_availability_slot CHECK (slot_minutes BETWEEN 10 AND 240),
  CONSTRAINT pastor_availability_modes CHECK (modes <@ ARRAY['physical','video'] AND cardinality(modes) >= 1),
  CONSTRAINT pastor_availability_day_off CHECK (NOT unavailable OR specific_date IS NOT NULL)
);
CREATE INDEX pastor_availability_tenant_pastor_idx ON public.pastor_availability (tenant_id, pastor_user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pastor_availability TO authenticated;
GRANT ALL ON public.pastor_availability TO service_role;
ALTER TABLE public.pastor_availability ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.pastoral_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pastor_user_id uuid NOT NULL,
  pastor_name text NOT NULL DEFAULT '',
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  booked_by uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  mode text NOT NULL,
  reason text,
  location text,
  video_link text,
  status text NOT NULL DEFAULT 'Scheduled',
  cancelled_by uuid,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pastoral_appointments_mode CHECK (mode IN ('physical','video')),
  CONSTRAINT pastoral_appointments_status CHECK (status IN ('Scheduled','Completed','Cancelled','No Show')),
  CONSTRAINT pastoral_appointments_times CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX pastoral_appointments_one_per_slot ON public.pastoral_appointments (pastor_user_id, starts_at) WHERE status = 'Scheduled';
CREATE INDEX pastoral_appointments_tenant_start_idx ON public.pastoral_appointments (tenant_id, starts_at);
CREATE INDEX pastoral_appointments_member_idx ON public.pastoral_appointments (member_id);
GRANT SELECT ON public.pastoral_appointments TO authenticated;
GRANT ALL ON public.pastoral_appointments TO service_role;
ALTER TABLE public.pastoral_appointments ENABLE ROW LEVEL SECURITY;

-- Policies -------------------------------------------------------------
CREATE POLICY "Require completed two-step verification" ON public.pastor_availability
  AS RESTRICTIVE FOR ALL TO authenticated USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());
CREATE POLICY pastor_availability_select ON public.pastor_availability FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id)
          AND (pastor_user_id = (select auth.uid()) OR public.is_admin((select auth.uid()), tenant_id))));
CREATE POLICY pastor_availability_insert ON public.pastor_availability FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id) AND public.is_admin((select auth.uid()), tenant_id)));
CREATE POLICY pastor_availability_update ON public.pastor_availability FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id) AND public.is_admin((select auth.uid()), tenant_id)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id) AND public.is_admin((select auth.uid()), tenant_id)));
CREATE POLICY pastor_availability_delete ON public.pastor_availability FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id) AND public.is_admin((select auth.uid()), tenant_id)));

CREATE POLICY "Require completed two-step verification" ON public.pastoral_appointments
  AS RESTRICTIVE FOR ALL TO authenticated USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());
CREATE POLICY pastoral_appointments_not_suspended ON public.pastoral_appointments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT public.tenant_is_suspended(tenant_id)
      OR public.is_admin((select auth.uid()), tenant_id)
      OR (select public.has_role((select auth.uid()), 'super_admin'::app_role)));
CREATE POLICY pastoral_appointments_select ON public.pastoral_appointments FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin'::app_role))
      OR (public.user_has_tenant_access(tenant_id)
          AND (pastor_user_id = (select auth.uid())
               OR booked_by = (select auth.uid())
               OR public.is_admin((select auth.uid()), tenant_id)
               OR member_id IN (SELECT m.id FROM public.members m WHERE m.user_id = (select auth.uid())))));

-- Guards ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pastoral_link_ok(_value text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT _value IS NULL OR (_value ~* '^https://[^\s<>"'']+$' AND length(_value) <= 500)
$$;

CREATE OR REPLACE FUNCTION public.pastor_availability_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  NEW.location := nullif(left(btrim(coalesce(NEW.location, '')), 200), '');
  NEW.video_link := nullif(btrim(coalesce(NEW.video_link, '')), '');
  IF NOT public.pastoral_link_ok(NEW.video_link) THEN
    RAISE EXCEPTION 'The video link must be a full https:// address';
  END IF;
  IF TG_OP = 'INSERT' OR NEW.pastor_user_id IS DISTINCT FROM OLD.pastor_user_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    IF NOT EXISTS (SELECT 1 FROM public.tenant_memberships tm WHERE tm.user_id = NEW.pastor_user_id AND tm.tenant_id = NEW.tenant_id)
       AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.user_id = NEW.pastor_user_id AND m.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'The pastor must belong to this church';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN NEW.created_by := coalesce(auth.uid(), NEW.created_by); END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_pastor_availability_guard BEFORE INSERT OR UPDATE ON public.pastor_availability
  FOR EACH ROW EXECUTE FUNCTION public.pastor_availability_guard();

CREATE OR REPLACE FUNCTION public.pastoral_appointment_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.member_id IS DISTINCT FROM OLD.member_id OR NEW.pastor_user_id IS DISTINCT FROM OLD.pastor_user_id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'The member must belong to this church';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenant_memberships tm WHERE tm.user_id = NEW.pastor_user_id AND tm.tenant_id = NEW.tenant_id)
       AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.user_id = NEW.pastor_user_id AND m.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'The pastor must belong to this church';
    END IF;
  END IF;
  IF NOT public.pastoral_link_ok(NEW.video_link) THEN
    RAISE EXCEPTION 'The video link must be a full https:// address';
  END IF;
  NEW.reason := nullif(left(btrim(coalesce(NEW.reason, '')), 1000), '');
  NEW.location := nullif(left(btrim(coalesce(NEW.location, '')), 200), '');
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_pastoral_appointment_guard BEFORE INSERT OR UPDATE ON public.pastoral_appointments
  FOR EACH ROW EXECUTE FUNCTION public.pastoral_appointment_guard();

-- Internal helpers -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.pastoral_tz(_tenant_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce((SELECT n.name FROM public.tenants t JOIN pg_timezone_names n ON n.name = t.timezone WHERE t.id = _tenant_id), 'Europe/London')
$$;
REVOKE ALL ON FUNCTION public.pastoral_tz(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pastoral_person_name(_user_id uuid, _tenant_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT nullif(btrim(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,'')), '') FROM public.members m
      WHERE m.user_id = _user_id AND m.tenant_id = _tenant_id ORDER BY m.created_at LIMIT 1),
    (SELECT nullif(btrim(p.full_name), '') FROM public.profiles p WHERE p.user_id = _user_id LIMIT 1),
    'Pastor')
$$;
REVOKE ALL ON FUNCTION public.pastoral_person_name(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pastor_slots_internal(_tenant_id uuid, _from date, _to date)
RETURNS TABLE(pastor_user_id uuid, starts_at timestamptz, ends_at timestamptz, slot_date date, slot_time text, modes text[], location text, video_link text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH z AS (SELECT public.pastoral_tz(_tenant_id) AS tz),
  days AS (SELECT g::date AS d FROM generate_series(_from::timestamp, _to::timestamp, interval '1 day') g),
  rules AS (
    SELECT a.pastor_user_id AS pid, a.start_time, a.end_time, a.slot_minutes, a.modes AS r_modes,
           a.location AS r_location, a.video_link AS r_link, d.d, (a.specific_date IS NOT NULL) AS dated
    FROM public.pastor_availability a
    JOIN days d ON (a.specific_date = d.d OR (a.specific_date IS NULL AND a.weekday = extract(dow FROM d.d)::int))
    WHERE a.tenant_id = _tenant_id AND NOT a.unavailable
      AND (EXISTS (SELECT 1 FROM public.tenant_memberships tm WHERE tm.user_id = a.pastor_user_id AND tm.tenant_id = _tenant_id)
           OR EXISTS (SELECT 1 FROM public.members m WHERE m.user_id = a.pastor_user_id AND m.tenant_id = _tenant_id))
      AND NOT EXISTS (SELECT 1 FROM public.pastor_availability o
                      WHERE o.tenant_id = _tenant_id AND o.pastor_user_id = a.pastor_user_id
                        AND o.specific_date = d.d AND o.unavailable)
  ),
  slots AS (
    SELECT r.*, (r.d + r.start_time + make_interval(mins => n * r.slot_minutes)) AS local_start
    FROM rules r
    CROSS JOIN LATERAL generate_series(0, floor(extract(epoch FROM (r.end_time - r.start_time)) / 60 / r.slot_minutes)::int - 1) n
  ),
  timed AS (
    SELECT s.*, (s.local_start AT TIME ZONE z.tz) AS s_start,
           ((s.local_start + make_interval(mins => s.slot_minutes)) AT TIME ZONE z.tz) AS s_end
    FROM slots s, z
  )
  SELECT DISTINCT ON (t.pid, t.s_start) t.pid, t.s_start, t.s_end, t.d, to_char(t.local_start, 'HH24:MI'), t.r_modes, t.r_location, t.r_link
  FROM timed t
  WHERE t.s_start > now() + interval '2 hours'
    AND NOT EXISTS (SELECT 1 FROM public.pastoral_appointments p
                    WHERE p.tenant_id = _tenant_id AND p.pastor_user_id = t.pid AND p.status = 'Scheduled'
                      AND p.starts_at < t.s_end AND p.ends_at > t.s_start)
  ORDER BY t.pid, t.s_start, t.dated DESC
$$;
REVOKE ALL ON FUNCTION public.pastor_slots_internal(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- What a signed-in church member may call ---------------------------------
CREATE OR REPLACE FUNCTION public.pastor_open_slots(_tenant_id uuid, _from date, _to date)
RETURNS TABLE(pastor_user_id uuid, pastor_name text, starts_at timestamptz, ends_at timestamptz, slot_date date, slot_time text, modes text[], location text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
#variable_conflict use_column
DECLARE _uid uuid := auth.uid(); _today date; _f date; _t date;
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied() OR NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'You need to be signed in to this church to see appointment times';
  END IF;
  IF public.tenant_is_suspended(_tenant_id) AND NOT public.is_admin(_uid, _tenant_id)
     AND NOT public.has_role(_uid, 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'This church''s account is suspended';
  END IF;
  _today := (now() AT TIME ZONE public.pastoral_tz(_tenant_id))::date;
  _f := greatest(coalesce(_from, _today), _today);
  _t := least(coalesce(_to, _f + 30), _today + 60);
  IF _t < _f THEN RETURN; END IF;
  RETURN QUERY
    SELECT s.pastor_user_id, public.pastoral_person_name(s.pastor_user_id, _tenant_id),
           s.starts_at, s.ends_at, s.slot_date, s.slot_time, s.modes, s.location
    FROM public.pastor_slots_internal(_tenant_id, _f, _t) s
    ORDER BY s.starts_at, 2;
END $$;
REVOKE ALL ON FUNCTION public.pastor_open_slots(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pastor_open_slots(uuid, date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.pastor_candidate_options(_tenant_id uuid, _search text DEFAULT '')
RETURNS TABLE(user_id uuid, full_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT public.mfa_satisfied()
     OR NOT ((public.user_has_tenant_access(_tenant_id) AND public.is_admin(_uid, _tenant_id))
             OR public.has_role(_uid, 'super_admin'::app_role)) THEN
    RAISE EXCEPTION 'Only church admins can choose pastors';
  END IF;
  RETURN QUERY
    SELECT DISTINCT ON (m.user_id) m.user_id, btrim(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,''))
    FROM public.members m
    WHERE m.tenant_id = _tenant_id AND m.user_id IS NOT NULL
      AND (coalesce(_search,'') = '' OR strpos(lower(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,'')), lower(left(_search,100))) > 0)
    ORDER BY m.user_id
    LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.pastor_candidate_options(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pastor_candidate_options(uuid, text) TO authenticated;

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
          CASE WHEN _mode = 'video' THEN _slot.video_link END)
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
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.book_pastoral_appointment(uuid, uuid, timestamptz, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_pastoral_appointment(uuid, uuid, timestamptz, text, text, uuid) TO authenticated;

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
END $$;
REVOKE ALL ON FUNCTION public.cancel_pastoral_appointment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_pastoral_appointment(uuid, text) TO authenticated;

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
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.update_pastoral_appointment(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_pastoral_appointment(uuid, text, text, text) TO authenticated;