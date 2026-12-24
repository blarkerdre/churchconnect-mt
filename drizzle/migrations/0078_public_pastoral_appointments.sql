CREATE TABLE public.pastoral_booking_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 email text NOT NULL, phone text, name text NOT NULL, secret_hash text NOT NULL,
 email_code_hash text NOT NULL, phone_code_hash text, attempts integer NOT NULL DEFAULT 0,
 verified boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.pastoral_booking_checks TO service_role;
ALTER TABLE public.pastoral_booking_checks ENABLE ROW LEVEL SECURITY;
CREATE INDEX pastoral_booking_checks_tenant ON public.pastoral_booking_checks(tenant_id);
CREATE INDEX pastoral_booking_checks_expiry ON public.pastoral_booking_checks(expires_at);

CREATE TABLE public.pastoral_public_appointments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 pastor_user_id uuid NOT NULL, pastor_name text NOT NULL, member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
 member_name text NOT NULL, email text NOT NULL, phone text, booked_by uuid,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, mode text NOT NULL CHECK(mode IN ('physical','video')),
 reason text, location text, video_link text, status text NOT NULL DEFAULT 'Scheduled' CHECK(status IN ('Scheduled','Completed','No Show','Cancelled')),
 cancelled_by uuid, cancel_reason text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_at>starts_at)
);
GRANT SELECT ON public.pastoral_public_appointments TO authenticated;
GRANT ALL ON public.pastoral_public_appointments TO service_role;
ALTER TABLE public.pastoral_public_appointments ENABLE ROW LEVEL SECURITY;
CREATE INDEX pastoral_public_appointments_tenant_time ON public.pastoral_public_appointments(tenant_id, starts_at, id);
CREATE INDEX pastoral_public_appointments_pastor ON public.pastoral_public_appointments(pastor_user_id);
CREATE INDEX pastoral_public_appointments_member ON public.pastoral_public_appointments(member_id);
CREATE INDEX pastoral_public_appointments_email ON public.pastoral_public_appointments(tenant_id,email);
CREATE POLICY public_appointments_read ON public.pastoral_public_appointments FOR SELECT TO authenticated USING (
 public.has_role(auth.uid(),'super_admin'::public.app_role) OR (public.user_has_tenant_access(tenant_id) AND
 (pastor_user_id=auth.uid() OR public.is_admin(auth.uid(),tenant_id) OR EXISTS(SELECT 1 FROM public.members m WHERE m.id=member_id AND m.tenant_id=tenant_id AND m.user_id=auth.uid())))
);
CREATE POLICY public_appointments_mfa ON public.pastoral_public_appointments AS RESTRICTIVE FOR SELECT TO authenticated USING(public.mfa_satisfied());
CREATE POLICY public_appointments_suspension ON public.pastoral_public_appointments AS RESTRICTIVE FOR SELECT TO authenticated USING(
 NOT public.tenant_is_suspended(tenant_id) OR public.is_admin(auth.uid(),tenant_id) OR public.has_role(auth.uid(),'super_admin'::public.app_role));
CREATE FUNCTION public.pastoral_public_appointment_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.person_in_tenant(NEW.pastor_user_id,NEW.tenant_id) THEN RAISE EXCEPTION 'Pastor must belong to this church'; END IF;
 IF NEW.member_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Member must belong to this church'; END IF;
 IF NOT public.pastoral_link_ok(NEW.video_link) THEN RAISE EXCEPTION 'Invalid video link'; END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER pastoral_public_appointment_guard BEFORE INSERT OR UPDATE ON public.pastoral_public_appointments FOR EACH ROW EXECUTE FUNCTION public.pastoral_public_appointment_guard();

-- Both booking entrances use the same slot expansion and pastor lock.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='pastor_slots_internal';
 d:=replace(d,'ORDER BY t.pid, t.s_start, t.dated DESC',
 'AND NOT EXISTS (SELECT 1 FROM public.pastoral_public_appointments p WHERE p.tenant_id = _tenant_id AND p.pastor_user_id = t.pid AND p.status = ''Scheduled'' AND p.starts_at < t.s_end AND p.ends_at > t.s_start) ORDER BY t.pid, t.s_start, t.dated DESC');
 EXECUTE d;
END $$;

CREATE FUNCTION public.verify_pastoral_booking_check(_id uuid,_secret text,_email_code text,_phone_code text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.pastoral_booking_checks;
BEGIN
 SELECT * INTO c FROM public.pastoral_booking_checks WHERE id=_id AND secret_hash=_secret FOR UPDATE;
 IF NOT FOUND OR c.expires_at<=now() OR c.attempts>=5 THEN RETURN false; END IF;
 IF c.verified THEN RETURN true; END IF;
 UPDATE public.pastoral_booking_checks SET attempts=attempts+1 WHERE id=c.id;
 IF c.email_code_hash<>_email_code OR (c.phone IS NOT NULL AND c.phone_code_hash IS DISTINCT FROM _phone_code) THEN RETURN false; END IF;
 UPDATE public.pastoral_booking_checks SET verified=true,expires_at=now()+interval '1 hour' WHERE id=c.id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.verify_pastoral_booking_check(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.verify_pastoral_booking_check(uuid,text,text,text) TO service_role;

CREATE FUNCTION public.reserve_public_pastoral_appointment(_check uuid,_secret text,_pastor uuid,_start timestamptz,_mode text,_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.pastoral_booking_checks; s record; mid uuid; aid uuid; tz text;
BEGIN
 SELECT * INTO c FROM public.pastoral_booking_checks WHERE id=_check AND secret_hash=_secret AND verified AND expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Please verify your contact details again'; END IF;
 IF public.tenant_is_suspended(c.tenant_id) THEN RAISE EXCEPTION 'Bookings are unavailable for this church'; END IF;
 IF _mode NOT IN ('video','physical') OR _mode IS NULL THEN RAISE EXCEPTION 'Choose a meeting type'; END IF;
 IF _start<=now()+interval '2 hours' OR _start>now()+interval '60 days' THEN RAISE EXCEPTION 'Choose a time between two hours and 60 days ahead'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_pastor::text,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(c.tenant_id::text||c.email,1));
 SELECT m.id INTO mid FROM public.members m WHERE m.tenant_id=c.tenant_id AND lower(btrim(m.email))=c.email ORDER BY m.created_at LIMIT 1;
 IF EXISTS(SELECT 1 FROM public.members m WHERE m.id=mid AND m.user_id=_pastor) THEN RAISE EXCEPTION 'A pastor cannot book with themselves'; END IF;
 IF (SELECT count(*) FROM public.pastoral_public_appointments p WHERE p.tenant_id=c.tenant_id AND (p.email=c.email OR (c.phone IS NOT NULL AND p.phone=c.phone)) AND p.status='Scheduled' AND p.starts_at>now()) +
    (SELECT count(*) FROM public.pastoral_appointments p WHERE p.tenant_id=c.tenant_id AND p.member_id=mid AND p.status='Scheduled' AND p.starts_at>now())>=2 THEN RAISE EXCEPTION 'You already have two upcoming appointments'; END IF;
 tz:=public.pastoral_tz(c.tenant_id);
 SELECT * INTO s FROM public.pastor_slots_internal(c.tenant_id,(_start AT TIME ZONE tz)::date,(_start AT TIME ZONE tz)::date) WHERE pastor_user_id=_pastor AND starts_at=_start;
 IF NOT FOUND OR NOT (_mode=ANY(s.modes)) THEN RAISE EXCEPTION 'That time is no longer available. Choose another.'; END IF;
 INSERT INTO public.pastoral_public_appointments(tenant_id,pastor_user_id,pastor_name,member_id,member_name,email,phone,starts_at,ends_at,mode,reason,location,video_link)
 VALUES(c.tenant_id,_pastor,public.pastoral_person_name(_pastor,c.tenant_id),mid,c.name,c.email,c.phone,s.starts_at,s.ends_at,_mode,nullif(left(btrim(_reason),1000),''),CASE WHEN _mode='physical' THEN s.location END,CASE WHEN _mode='video' THEN public.pastoral_new_meeting_link() END) RETURNING id INTO aid;
 INSERT INTO public.notifications(user_id,tenant_id,title,message,type,reference_id,reference_type) VALUES(_pastor,c.tenant_id,'New appointment booked',to_char(s.starts_at AT TIME ZONE tz,'Dy DD Mon YYYY HH24:MI'),'pastoral_care',aid,'pastoral_appointments');
 PERFORM public.dispatch_pastoral_appointment_notice(aid,c.tenant_id,'booked',NULL);
 RETURN aid;
END $$;
REVOKE ALL ON FUNCTION public.reserve_public_pastoral_appointment(uuid,text,uuid,timestamptz,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_public_pastoral_appointment(uuid,text,uuid,timestamptz,text,text) TO service_role;

CREATE FUNCTION public.manage_public_pastoral_appointment(_appointment_id uuid,_status text,_reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.pastoral_public_appointments; u uuid:=auth.uid();
BEGIN
 IF u IS NULL OR NOT public.mfa_satisfied() THEN RAISE EXCEPTION 'Please sign in'; END IF;
 SELECT * INTO a FROM public.pastoral_public_appointments WHERE id=_appointment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
 IF NOT (public.has_role(u,'super_admin'::app_role) OR (public.user_has_tenant_access(a.tenant_id) AND (a.pastor_user_id=u OR public.is_admin(u,a.tenant_id)))) THEN RAISE EXCEPTION 'Only the pastor or an admin can manage this appointment'; END IF;
 IF a.status<>'Scheduled' OR _status NOT IN ('Cancelled','Completed','No Show') OR _status IS NULL THEN RAISE EXCEPTION 'This appointment cannot be changed'; END IF;
 IF _status<>'Cancelled' AND a.starts_at>now() THEN RAISE EXCEPTION 'Wait until the appointment starts'; END IF;
 IF EXISTS(SELECT 1 FROM public.members m WHERE m.id=a.member_id AND m.tenant_id=a.tenant_id AND m.user_id=u) THEN RAISE EXCEPTION 'You cannot record your own appointment outcome'; END IF;
 UPDATE public.pastoral_public_appointments SET status=_status,cancel_reason=CASE WHEN _status='Cancelled' THEN left(_reason,500) END,cancelled_by=CASE WHEN _status='Cancelled' THEN u END WHERE id=a.id;
 IF _status='Cancelled' THEN PERFORM public.dispatch_pastoral_appointment_notice(a.id,a.tenant_id,'cancelled',u); END IF;
END $$;
REVOKE ALL ON FUNCTION public.manage_public_pastoral_appointment(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_public_pastoral_appointment(uuid,text,text) TO authenticated;

CREATE FUNCTION public.cancel_verified_pastoral_appointment(_check uuid,_secret text,_appointment uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.pastoral_booking_checks; a public.pastoral_public_appointments;
BEGIN
 SELECT * INTO c FROM public.pastoral_booking_checks WHERE id=_check AND secret_hash=_secret AND verified AND expires_at>now();
 IF NOT FOUND THEN RAISE EXCEPTION 'Verify your contact details again'; END IF;
 SELECT * INTO a FROM public.pastoral_public_appointments WHERE id=_appointment AND tenant_id=c.tenant_id AND email=c.email FOR UPDATE;
 IF NOT FOUND OR a.status<>'Scheduled' THEN RAISE EXCEPTION 'Appointment not available'; END IF;
 UPDATE public.pastoral_public_appointments SET status='Cancelled' WHERE id=a.id;
 INSERT INTO public.notifications(user_id,tenant_id,title,message,type,reference_id,reference_type) VALUES(a.pastor_user_id,a.tenant_id,'Appointment cancelled','An appointment was cancelled.','pastoral_care',a.id,'pastoral_appointments');
 PERFORM public.dispatch_pastoral_appointment_notice(a.id,a.tenant_id,'cancelled',NULL);
END $$;
REVOKE ALL ON FUNCTION public.cancel_verified_pastoral_appointment(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_verified_pastoral_appointment(uuid,text,uuid) TO service_role;
CREATE FUNCTION public.public_pastoral_slots(_tenant_id uuid,_from date,_to date)
 RETURNS TABLE(pastor_user_id uuid,pastor_name text,starts_at timestamptz,ends_at timestamptz,slot_date date,slot_time text,modes text[])
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT s.pastor_user_id,public.pastoral_person_name(s.pastor_user_id,_tenant_id),s.starts_at,s.ends_at,s.slot_date,s.slot_time,s.modes
 FROM public.pastor_slots_internal(_tenant_id,greatest(_from,(now() AT TIME ZONE public.pastoral_tz(_tenant_id))::date),
 least(_to,(now() AT TIME ZONE public.pastoral_tz(_tenant_id))::date+60)) s ORDER BY s.starts_at,2
$$;
REVOKE ALL ON FUNCTION public.public_pastoral_slots(uuid,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.public_pastoral_slots(uuid,date,date) TO service_role;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='book_pastoral_appointment';
 d:=replace(d,'IF NOT _staff AND (SELECT count(*) FROM public.pastoral_appointments p',
 'IF NOT _staff AND (SELECT count(*) FROM public.pastoral_public_appointments p WHERE p.tenant_id = _tenant_id AND p.member_id = _member AND p.status = ''Scheduled'' AND p.starts_at > now()) + (SELECT count(*) FROM public.pastoral_appointments p');
 EXECUTE d;
END $$;
