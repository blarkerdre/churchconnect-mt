CREATE OR REPLACE FUNCTION public.notify_followup_reassignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE _event text; _users uuid[]; _user uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    _event:='created';
    _users:=ARRAY[NEW.assigned_to];
  ELSIF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
    _event:='assigned'; _users:=ARRAY[NEW.assigned_to];
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    _event:='status_changed'; _users:=ARRAY[NEW.created_by,NEW.assigned_to];
  ELSE RETURN NEW;
  END IF;
  FOREACH _user IN ARRAY coalesce(_users,ARRAY[]::uuid[]) LOOP
    IF _user IS NOT NULL AND _user IS DISTINCT FROM auth.uid()
      AND public.person_in_tenant(_user,NEW.tenant_id)
      AND NOT EXISTS(SELECT 1 FROM public.notifications WHERE tenant_id=NEW.tenant_id AND user_id=_user AND reference_type='followup' AND reference_id=NEW.id::text AND title=CASE WHEN _event='status_changed' THEN 'Follow-up status updated' ELSE 'Follow-up task assigned' END AND created_at>now()-interval '24 hours') THEN
      INSERT INTO public.notifications(user_id,tenant_id,title,message,type,reference_id,reference_type)
      VALUES(_user,NEW.tenant_id,CASE WHEN _event='status_changed' THEN 'Follow-up status updated' ELSE 'Follow-up task assigned' END,'Please open Follow-ups to view the task.','general',NEW.id::text,'followup');
    END IF;
  END LOOP;
  PERFORM public.dispatch_followup_notice(NEW.id,NEW.tenant_id,_event,auth.uid(),NEW.status::text);
  IF TG_OP='UPDATE' AND _event='assigned' AND NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.dispatch_followup_notice(NEW.id,NEW.tenant_id,'status_changed',auth.uid(),NEW.status::text);
  END IF;
  RETURN NEW;
END;
$function$;