ALTER TABLE public.pastoral_appointments ADD COLUMN member_name text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.pastoral_appointment_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.member_id IS DISTINCT FROM OLD.member_id OR NEW.pastor_user_id IS DISTINCT FROM OLD.pastor_user_id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    SELECT btrim(coalesce(m.first_name,'') || ' ' || coalesce(m.last_name,'')) INTO NEW.member_name
    FROM public.members m WHERE m.id = NEW.member_id AND m.tenant_id = NEW.tenant_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The member must belong to this church';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.tenant_memberships tm WHERE tm.user_id = NEW.pastor_user_id AND tm.tenant_id = NEW.tenant_id)
       AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.user_id = NEW.pastor_user_id AND m.tenant_id = NEW.tenant_id) THEN
      RAISE EXCEPTION 'The pastor must belong to this church';
    END IF;
  ELSE
    NEW.member_name := OLD.member_name;
  END IF;
  IF NOT public.pastoral_link_ok(NEW.video_link) THEN
    RAISE EXCEPTION 'The video link must be a full https:// address';
  END IF;
  NEW.reason := nullif(left(btrim(coalesce(NEW.reason, '')), 1000), '');
  NEW.location := nullif(left(btrim(coalesce(NEW.location, '')), 200), '');
  NEW.updated_at := now();
  RETURN NEW;
END $$;