CREATE OR REPLACE FUNCTION public.pastoral_member_link_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.member_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.member_id IS DISTINCT FROM OLD.member_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
  IF NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'The member must belong to this church'; END IF;
  IF auth.uid() IS NOT NULL AND NOT public.is_pastoral_staff(auth.uid(),NEW.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.id=NEW.member_id AND m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid()) THEN RAISE EXCEPTION 'Only pastoral staff can log care for another member'; END IF;
 END IF;
 RETURN NEW;
END $$;