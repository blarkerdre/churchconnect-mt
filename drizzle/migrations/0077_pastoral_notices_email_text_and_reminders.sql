CREATE TABLE public.pastoral_appointment_reminders (
  appointment_id uuid NOT NULL REFERENCES public.pastoral_appointments(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('day','hour')),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, kind)
);
CREATE INDEX pastoral_appointment_reminders_tenant_idx ON public.pastoral_appointment_reminders (tenant_id);
GRANT ALL ON public.pastoral_appointment_reminders TO service_role;
ALTER TABLE public.pastoral_appointment_reminders ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.pastoral_appointment_reminders IS 'Reminders already sent for a pastor appointment. Written only by server code; no policies on purpose.';

CREATE OR REPLACE FUNCTION public.life_event_label(_subtype text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE _subtype
    WHEN 'childbirth' THEN 'Childbirth'
    WHEN 'naming_dedication' THEN 'Naming / Dedication'
    WHEN 'marriage' THEN 'Marriage'
    WHEN 'bereavement' THEN 'Bereavement'
    ELSE initcap(replace(coalesce(_subtype, 'life event'), '_', ' ')) END
$$;

-- Everyone in the church's Altar Ministry unit (leaders and members with an account).
CREATE OR REPLACE FUNCTION public.altar_ministry_user_ids(_tenant_id uuid)
RETURNS SETOF uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _unit text;
BEGIN
  SELECT lower(trim(both '"' from coalesce(value::text,''))) INTO _unit
    FROM public.app_settings WHERE key = 'pastoral.altar_ministry_unit' AND tenant_id = _tenant_id LIMIT 1;
  IF _unit IS NULL OR _unit = '' THEN _unit := 'altar ministry'; END IF;
  RETURN QUERY
    SELECT ula.user_id FROM public.unit_leader_assignments ula
     WHERE ula.tenant_id = _tenant_id AND lower(ula.unit_name) = _unit AND ula.user_id IS NOT NULL
    UNION
    SELECT m.user_id FROM public.members m
     WHERE m.tenant_id = _tenant_id AND m.user_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM regexp_split_to_table(lower(coalesce(m.church_unit,'')), '\s*[,;|]\s*') t(name) WHERE btrim(t.name) = _unit);
END $$;
REVOKE ALL ON FUNCTION public.altar_ministry_user_ids(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.altar_ministry_user_ids(uuid) TO service_role;

-- Queues the email and text for a saved case or life event. The server works out who is told.
CREATE OR REPLACE FUNCTION public.dispatch_pastoral_record_notice(_kind text, _record_id uuid, _tenant_id uuid, _event text, _actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _token text;
BEGIN
  SELECT token INTO _token FROM public.internal_job_tokens WHERE name = 'scheduler';
  IF _token IS NOT NULL THEN
    PERFORM net.http_post(url := 'https://qfordhikmtgedfybktjg.supabase.co/functions/v1/notify-pastoral-record',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-token', _token),
      body := jsonb_build_object('kind', _kind, 'record_id', _record_id, 'tenant_id', _tenant_id, 'event', _event, 'actor_user_id', _actor));
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pastoral notice not queued: %', SQLERRM;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_pastoral_record_notice(text, uuid, uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pastoral_record_notice(text, uuid, uuid, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_pastoral_care_change()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _uid uuid;
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status THEN
  IF NEW.created_by IS NOT NULL AND public.person_in_tenant(NEW.created_by,NEW.tenant_id) THEN
   INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
   VALUES(NEW.created_by,'Pastoral Care Update','Your request "' || NEW.subject || '" status changed to ' || NEW.status,'pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
  END IF;
  SELECT m.user_id INTO _uid FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id;
  IF _uid IS NOT NULL AND _uid IS DISTINCT FROM NEW.created_by AND public.person_in_tenant(_uid,NEW.tenant_id) THEN
   INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
   VALUES(_uid,'Pastoral Care Update','Your pastoral care request "' || NEW.subject || '" status changed to ' || NEW.status,'pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
  END IF;
  -- A life event's own notices cover its linked case.
  IF NEW.care_type::text IS DISTINCT FROM 'Life Event' THEN
   PERFORM public.dispatch_pastoral_record_notice('case',NEW.id,NEW.tenant_id,'status_changed',auth.uid());
  END IF;
 END IF;
 IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND public.person_in_tenant(NEW.assigned_to,NEW.tenant_id) THEN
  INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
  VALUES(NEW.assigned_to,'Pastoral Care Case Reassigned','A pastoral care case has been reassigned to you: "' || NEW.subject || '"','pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
  PERFORM public.dispatch_pastoral_assignment_notice(NEW.id,NEW.tenant_id,false);
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.notify_pastoral_care_new_request()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _leader uuid;
BEGIN
 IF NEW.assigned_to IS NOT NULL THEN
  INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
  VALUES(NEW.assigned_to,'New Pastoral Care Case Assigned','A new ' || NEW.care_type::text || ' request has been assigned to you: "' || NEW.subject || '"','pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
  PERFORM public.dispatch_pastoral_assignment_notice(NEW.id,NEW.tenant_id,true);
 END IF;
 FOR _leader IN SELECT DISTINCT ula.user_id FROM public.unit_leader_assignments ula WHERE lower(replace(ula.unit_name,' ',''))='pastoralcare' AND ula.tenant_id=NEW.tenant_id AND ula.user_id IS DISTINCT FROM NEW.assigned_to AND public.person_in_tenant(ula.user_id,NEW.tenant_id) LOOP
  INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
  VALUES(_leader,'New Pastoral Care Request','A new ' || NEW.care_type::text || ' request: "' || NEW.subject || '"','pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
 END LOOP;
 IF NEW.care_type::text IS DISTINCT FROM 'Life Event' THEN
  PERFORM public.dispatch_pastoral_record_notice('case',NEW.id,NEW.tenant_id,'new_request',auth.uid());
 END IF;
 RETURN NEW;
END $function$;

-- Bell alerts, emails and texts for life events all start here, from the saved record.
CREATE OR REPLACE FUNCTION public.notify_life_event_change()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _what text := public.life_event_label(NEW.subtype::text) || ': ' || coalesce(NEW.subject_name, '');
  _label text := public.life_event_label(NEW.subtype::text);
  _event text;
  _was boolean;
  _pastors text;
  _owner text;
BEGIN
  BEGIN
    IF TG_OP = 'INSERT' THEN
      _event := 'submitted';
      INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
      SELECT u, NEW.tenant_id, 'Life event awaiting your review', _what, 'pastoral_life_event', NEW.id, 'life_event_requests'
      FROM unnest(coalesce(NEW.route_user_ids, '{}')) u
      WHERE u IS DISTINCT FROM _uid AND public.person_in_tenant(u, NEW.tenant_id);
    ELSIF NEW.stage IS DISTINCT FROM OLD.stage AND NEW.stage = 'awaiting_altar_ministry' THEN
      _event := 'awaiting_altar';
      INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
      SELECT u, NEW.tenant_id, 'New Life Event awaiting Altar Ministry', _what, 'pastoral_life_event', NEW.id, 'life_event_requests'
      FROM public.altar_ministry_user_ids(NEW.tenant_id) u
      WHERE u IS DISTINCT FROM _uid AND public.person_in_tenant(u, NEW.tenant_id);
    ELSIF NEW.stage IS DISTINCT FROM OLD.stage AND NEW.stage = 'rejected' THEN
      _event := 'rejected';
      IF NEW.created_by IS DISTINCT FROM _uid AND public.person_in_tenant(NEW.created_by, NEW.tenant_id) THEN
        INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
        VALUES (NEW.created_by, NEW.tenant_id, 'Life Event request not approved',
          _what || '. Reason: ' || coalesce(NEW.rejection_reason, 'not given'), 'pastoral_life_event', NEW.id, 'life_event_requests');
      END IF;
    ELSIF NEW.stage IN ('approved','completed') AND (
            OLD.stage = 'awaiting_altar_ministry'
         OR NEW.assigned_owner_id IS DISTINCT FROM OLD.assigned_owner_id
         OR NEW.assigned_pastor_ids IS DISTINCT FROM OLD.assigned_pastor_ids) THEN
      _was := OLD.stage IN ('approved','completed');
      _event := CASE WHEN _was THEN 'assignment_updated' ELSE 'approved' END;
      SELECT string_agg(public.pastoral_person_name(p, NEW.tenant_id), ', ') INTO _pastors
        FROM unnest(coalesce(NEW.assigned_pastor_ids, '{}')) p;
      _owner := CASE WHEN NEW.assigned_owner_id IS NULL THEN 'the Altar Ministry'
                     ELSE public.pastoral_person_name(NEW.assigned_owner_id, NEW.tenant_id) END;
      IF NEW.created_by IS DISTINCT FROM _uid AND public.person_in_tenant(NEW.created_by, NEW.tenant_id) THEN
        INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
        VALUES (NEW.created_by, NEW.tenant_id,
          CASE WHEN _was THEN 'Life Event assignment updated' ELSE 'Life Event approved' END,
          'Your ' || _label || ' request has been ' || CASE WHEN _was THEN 'updated' ELSE 'approved' END || '. '
            || CASE WHEN _pastors IS NOT NULL THEN 'Assigned pastor(s): ' || _pastors || '.' ELSE 'The Altar Ministry will be in touch.' END,
          'pastoral_life_event', NEW.id, 'life_event_requests');
      END IF;
      INSERT INTO public.notifications (user_id, tenant_id, title, message, type, reference_id, reference_type)
      SELECT u, NEW.tenant_id,
        CASE WHEN _was THEN 'Life Event assignment updated' ELSE 'You''ve been assigned to a Life Event' END,
        _what || CASE WHEN NEW.event_date IS NOT NULL THEN ' on ' || to_char(NEW.event_date, 'DD/MM/YYYY') ELSE '' END || '. Owner: ' || _owner || '.',
        'pastoral_life_event', NEW.id, 'life_event_requests'
      FROM (SELECT DISTINCT x FROM unnest(array_append(coalesce(NEW.assigned_pastor_ids, '{}'), NEW.assigned_owner_id)) x) t(u)
      WHERE u IS NOT NULL AND u IS DISTINCT FROM _uid AND u IS DISTINCT FROM NEW.created_by AND public.person_in_tenant(u, NEW.tenant_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- A failed alert must never stop the life event itself from being saved.
    RAISE WARNING 'life event bell alert not saved: %', SQLERRM;
  END;
  IF _event IS NOT NULL THEN
    PERFORM public.dispatch_pastoral_record_notice('life_event', NEW.id, NEW.tenant_id, _event, _uid);
  END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER trg_life_event_notices AFTER INSERT OR UPDATE ON public.life_event_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_life_event_change();

-- The trigger above now tells the approvers, so the submit step no longer does it itself.
CREATE OR REPLACE FUNCTION public.submit_life_event(_tenant_id uuid, _member_id uuid, _subtype life_event_subtype, _subject_name text, _event_date date, _pastor_requested boolean, _notes text, _route text[])
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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

  _label := public.life_event_label(_subtype::text);

  INSERT INTO public.pastoral_care (tenant_id, member_id, care_type, subject, description, status, confidential, created_by)
  VALUES (_tenant_id, _member_id, 'Life Event', _label || ': ' || _name, _details, 'Open', false, _uid)
  RETURNING id INTO _case;

  INSERT INTO public.life_event_requests (tenant_id, pastoral_care_id, member_id, created_by, subtype, subject_name,
    event_date, pastor_requested, notes, approval_route, route_user_ids)
  VALUES (_tenant_id, _case, _member_id, _uid, _subtype, _name, _event_date, coalesce(_pastor_requested, false),
    _details, _kinds, _users)
  RETURNING id INTO _id;

  RETURN _id;
END $function$;