CREATE OR REPLACE FUNCTION public.pastoral_member_options(_tenant_id uuid, _search text DEFAULT '')
RETURNS TABLE(id uuid, first_name text, last_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.mfa_satisfied() OR NOT public.user_has_tenant_access(_tenant_id) OR NOT public.is_pastoral_staff(auth.uid(), _tenant_id) THEN
  RAISE EXCEPTION 'Only pastoral staff can search church members';
 END IF;
 RETURN QUERY SELECT m.id, m.first_name::text, m.last_name::text FROM public.members m
 WHERE m.tenant_id = _tenant_id AND (coalesce(_search,'') = '' OR strpos(lower(m.first_name || ' ' || m.last_name), lower(left(_search,100))) > 0)
 ORDER BY m.first_name, m.last_name, m.id LIMIT 30;
END $$;
REVOKE ALL ON FUNCTION public.pastoral_member_options(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pastoral_member_options(uuid,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pastoral_member_link_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.member_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.member_id IS DISTINCT FROM OLD.member_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
  IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id) THEN
   RAISE EXCEPTION 'The member must belong to this church';
  END IF;
  IF current_user IN ('authenticated','anon') AND NOT public.is_pastoral_staff(auth.uid(),NEW.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid()) THEN
   RAISE EXCEPTION 'Only pastoral staff can log care for another member';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_pastoral_member_link BEFORE INSERT OR UPDATE ON public.pastoral_care FOR EACH ROW EXECUTE FUNCTION public.pastoral_member_link_guard();

CREATE OR REPLACE FUNCTION public.life_event_care_status(_stage public.life_event_stage)
RETURNS public.pastoral_care_status LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE _stage WHEN 'awaiting_leader' THEN 'Open' WHEN 'awaiting_altar_ministry' THEN 'In Progress' WHEN 'approved' THEN 'In Progress' WHEN 'completed' THEN 'Resolved' WHEN 'rejected' THEN 'Closed' END::public.pastoral_care_status
$$;
REVOKE ALL ON FUNCTION public.life_event_care_status(public.life_event_stage) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.life_event_care_status(public.life_event_stage) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.life_event_care_link_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.pastoral_care_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pastoral_care pc WHERE pc.id=NEW.pastoral_care_id AND pc.tenant_id=NEW.tenant_id AND pc.member_id IS NOT DISTINCT FROM NEW.member_id AND pc.created_by=NEW.created_by AND pc.care_type='Life Event') THEN
  RAISE EXCEPTION 'The pastoral case must be this request''s life event in the same church';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_life_event_care_link BEFORE INSERT OR UPDATE ON public.life_event_requests FOR EACH ROW EXECUTE FUNCTION public.life_event_care_link_guard();
CREATE OR REPLACE FUNCTION public.sync_life_event_care_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.pastoral_care_id IS NOT NULL THEN
  UPDATE public.pastoral_care SET status=public.life_event_care_status(NEW.stage)
  WHERE id=NEW.pastoral_care_id AND tenant_id=NEW.tenant_id AND status IS DISTINCT FROM public.life_event_care_status(NEW.stage);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_sync_life_event_care_status AFTER INSERT OR UPDATE OF stage ON public.life_event_requests FOR EACH ROW EXECUTE FUNCTION public.sync_life_event_care_status();

CREATE OR REPLACE FUNCTION public.dispatch_pastoral_assignment_notice(_case_id uuid, _tenant_id uuid, _new boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _token text;
BEGIN
 SELECT token INTO _token FROM public.internal_job_tokens WHERE name='scheduler';
 IF _token IS NOT NULL THEN
  PERFORM net.http_post(url := 'https://qfordhikmtgedfybktjg.supabase.co/functions/v1/notify-pastoral-assignment',
   headers := jsonb_build_object('Content-Type','application/json','x-job-token',_token),
   body := jsonb_build_object('case_id',_case_id,'tenant_id',_tenant_id,'is_new_request',_new));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_pastoral_assignment_notice(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pastoral_assignment_notice(uuid,uuid,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_pastoral_care_new_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.notify_pastoral_care_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
 END IF;
 IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND public.person_in_tenant(NEW.assigned_to,NEW.tenant_id) THEN
  INSERT INTO public.notifications(user_id,title,message,type,reference_id,reference_type,tenant_id)
  VALUES(NEW.assigned_to,'Pastoral Care Case Reassigned','A pastoral care case has been reassigned to you: "' || NEW.subject || '"','pastoral_care',NEW.id::text,'pastoral_care',NEW.tenant_id);
  PERFORM public.dispatch_pastoral_assignment_notice(NEW.id,NEW.tenant_id,false);
 END IF;
 RETURN NEW;
END $$;