CREATE OR REPLACE FUNCTION public.attendance_sessions_stash_notes()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.notes IS NULL OR NEW.tenant_id IS NULL THEN RETURN NEW; END IF;
  IF btrim(NEW.notes) <> '' THEN
    INSERT INTO public.attendance_session_reports (session_id, tenant_id, notes)
    VALUES (NEW.id, NEW.tenant_id, NEW.notes)
    ON CONFLICT (session_id) DO UPDATE SET notes = EXCLUDED.notes, updated_at = now();
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.notes := NULL;
    RETURN NEW;
  END IF;
  -- AFTER INSERT: the meeting row exists now, so blank the copy left on it.
  UPDATE public.attendance_sessions SET notes = NULL WHERE id = NEW.id;
  RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION public.attendance_sessions_stash_notes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_attendance_sessions_stash_notes_upd ON public.attendance_sessions;
CREATE TRIGGER trg_attendance_sessions_stash_notes_upd
  BEFORE UPDATE ON public.attendance_sessions
  FOR EACH ROW WHEN (NEW.notes IS NOT NULL)
  EXECUTE FUNCTION public.attendance_sessions_stash_notes();

DROP TRIGGER IF EXISTS trg_attendance_sessions_stash_notes_ins ON public.attendance_sessions;
CREATE TRIGGER trg_attendance_sessions_stash_notes_ins
  AFTER INSERT ON public.attendance_sessions
  FOR EACH ROW WHEN (NEW.notes IS NOT NULL)
  EXECUTE FUNCTION public.attendance_sessions_stash_notes();

CREATE OR REPLACE FUNCTION public.attendance_session_note(_session_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT r.notes
  FROM public.attendance_session_reports r
  JOIN public.attendance_sessions s ON s.id = r.session_id
  WHERE r.session_id = _session_id
    AND auth.uid() IS NOT NULL
    AND public.mfa_satisfied()
    AND (
      public.is_admin(auth.uid(), s.tenant_id)
      OR (NOT public.tenant_is_suspended(s.tenant_id)
          AND public.user_has_tenant_access(s.tenant_id)
          AND (public.is_reports_officer(auth.uid(), s.tenant_id)
               OR (s.session_type = 'Unit Meeting'::public.session_type
                   AND public.is_unit_leader_for_session(auth.uid(), s.unit, s.tenant_id))
               OR (s.session_type = 'Home Cell Meeting'::public.session_type
                   AND public.is_wsf_leader_for_session(auth.uid(), s.unit, s.tenant_id))))
    )
$function$;
REVOKE ALL ON FUNCTION public.attendance_session_note(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attendance_session_note(uuid) TO authenticated, service_role;