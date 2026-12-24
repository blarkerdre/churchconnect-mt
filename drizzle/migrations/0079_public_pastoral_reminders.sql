CREATE TABLE public.pastoral_public_reminders (
 appointment_id uuid NOT NULL REFERENCES public.pastoral_public_appointments(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('day','hour')), sent_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(appointment_id,kind)
);
GRANT ALL ON public.pastoral_public_reminders TO service_role;
ALTER TABLE public.pastoral_public_reminders ENABLE ROW LEVEL SECURITY;
CREATE INDEX pastoral_public_reminders_tenant ON public.pastoral_public_reminders(tenant_id);
-- A linked member may cancel their own QR booking, never mark an outcome.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='manage_public_pastoral_appointment';
 d:=replace(d,'a.pastor_user_id=u OR public.is_admin(u,a.tenant_id)',
 'a.pastor_user_id=u OR public.is_admin(u,a.tenant_id) OR (_status=''Cancelled'' AND EXISTS(SELECT 1 FROM public.members m WHERE m.id=a.member_id AND m.tenant_id=a.tenant_id AND m.user_id=u))');
 d:=replace(d,'IF EXISTS(SELECT 1 FROM public.members m WHERE m.id=a.member_id', 'IF _status<>''Cancelled'' AND EXISTS(SELECT 1 FROM public.members m WHERE m.id=a.member_id');
 EXECUTE d;
END $$;
