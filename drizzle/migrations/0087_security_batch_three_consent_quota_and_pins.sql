-- 1. Teens / pre-teens consent: only main parent or admin; stamps pinned.
CREATE OR REPLACE FUNCTION public.youth_pin_consent()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
DECLARE _allowed boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE'
     AND (COALESCE(NEW.attendance_consent,false) IS DISTINCT FROM COALESCE(OLD.attendance_consent,false)
       OR COALESCE(NEW.data_processing_consent,false) IS DISTINCT FROM COALESCE(OLD.data_processing_consent,false)) THEN
    _allowed := public.is_admin(auth.uid(), OLD.tenant_id)
      OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR EXISTS (SELECT 1 FROM public.members m
                 WHERE m.id = OLD.primary_guardian_member_id AND m.user_id = auth.uid() AND m.tenant_id = OLD.tenant_id);
    IF NOT _allowed THEN
      RAISE EXCEPTION 'Only the main parent or a church admin can change consent' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND COALESCE(NEW.attendance_consent,false) = COALESCE(OLD.attendance_consent,false) THEN
    NEW.attendance_consent_at := OLD.attendance_consent_at;
    NEW.attendance_consent_by := OLD.attendance_consent_by;
  ELSIF COALESCE(NEW.attendance_consent,false) THEN
    NEW.attendance_consent_at := now(); NEW.attendance_consent_by := auth.uid();
  ELSE
    NEW.attendance_consent_at := NULL; NEW.attendance_consent_by := NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND COALESCE(NEW.data_processing_consent,false) = COALESCE(OLD.data_processing_consent,false) THEN
    NEW.data_processing_consent_at := OLD.data_processing_consent_at;
    NEW.data_processing_consent_by := OLD.data_processing_consent_by;
  ELSIF COALESCE(NEW.data_processing_consent,false) THEN
    NEW.data_processing_consent_at := now(); NEW.data_processing_consent_by := auth.uid();
  ELSE
    NEW.data_processing_consent_at := NULL; NEW.data_processing_consent_by := NULL;
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS trg_preteens_pin_consent ON public.preteens;
CREATE TRIGGER trg_preteens_pin_consent BEFORE INSERT OR UPDATE ON public.preteens
  FOR EACH ROW EXECUTE FUNCTION public.youth_pin_consent();
DROP TRIGGER IF EXISTS trg_teens_pin_consent ON public.teens;
CREATE TRIGGER trg_teens_pin_consent BEFORE INSERT OR UPDATE ON public.teens
  FOR EACH ROW EXECUTE FUNCTION public.youth_pin_consent();

-- 2. Nobody but an admin records a certificate for themselves.
CREATE OR REPLACE FUNCTION public.training_completions_no_self_issue()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF public.is_admin(auth.uid(), NEW.tenant_id) OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'A church admin must record your own certificate' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS trg_training_completions_no_self_issue ON public.training_completions;
CREATE TRIGGER trg_training_completions_no_self_issue BEFORE INSERT OR UPDATE ON public.training_completions
  FOR EACH ROW EXECUTE FUNCTION public.training_completions_no_self_issue();

-- 3. Dashboard totals: nothing for a suspended church.
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(_tenant_id uuid)
 RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE result json;
BEGIN
  IF _tenant_id IS NOT NULL AND NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'access denied for tenant %', _tenant_id;
  END IF;
  IF _tenant_id IS NULL OR NOT public.is_admin(auth.uid(), _tenant_id) OR NOT public.mfa_satisfied()
     OR (public.tenant_is_suspended(_tenant_id) AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role)) THEN
    RETURN json_build_object(
      'total', 0, 'first_timers', 0, 'new_this_month', 0,
      'water_baptism', 0, 'hs_baptism', 0, 'bfc_completed', 0, 'winners_satellite', 0);
  END IF;
  SELECT json_build_object(
    'total', COUNT(*),
    'first_timers', COUNT(*) FILTER (WHERE membership_status = 'First Timer'),
    'new_this_month', COUNT(*) FILTER (
      WHERE created_at >= date_trunc('month', now())
        AND created_at <  date_trunc('month', now()) + interval '1 month'),
    'water_baptism', COUNT(*) FILTER (WHERE water_baptism IS TRUE AND membership_status = 'Active'),
    'hs_baptism', COUNT(*) FILTER (WHERE holy_spirit_baptism IS TRUE AND membership_status = 'Active'),
    'bfc_completed', COUNT(*) FILTER (WHERE bfc_completed IS TRUE AND membership_status = 'Active'),
    'winners_satellite', COUNT(*) FILTER (WHERE winners_satellite IS TRUE AND membership_status = 'Active')
  ) INTO result
  FROM public.members WHERE tenant_id = _tenant_id;
  RETURN result;
END;
$function$;

-- 4. Church settings: writes need completed two-step verification.
DROP POLICY IF EXISTS "Settings insert needs two-step verification" ON public.app_settings;
CREATE POLICY "Settings insert needs two-step verification" ON public.app_settings
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.mfa_satisfied());
DROP POLICY IF EXISTS "Settings update needs two-step verification" ON public.app_settings;
CREATE POLICY "Settings update needs two-step verification" ON public.app_settings
  AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());
DROP POLICY IF EXISTS "Settings delete needs two-step verification" ON public.app_settings;
CREATE POLICY "Settings delete needs two-step verification" ON public.app_settings
  AS RESTRICTIVE FOR DELETE TO authenticated USING (public.mfa_satisfied());

-- 5. Reports officers: reactions on published announcements only.
DROP POLICY IF EXISTS "Reports officers can view all" ON public.announcement_reactions;
CREATE POLICY "Reports officers view reactions on published" ON public.announcement_reactions
  FOR SELECT TO authenticated
  USING (public.is_reports_officer(auth.uid(), tenant_id)
    AND EXISTS (SELECT 1 FROM public.announcements a
                WHERE a.id = announcement_reactions.announcement_id AND a.is_published IS TRUE));

-- 6. Church documents: uploads stop at the storage allowance.
DROP POLICY IF EXISTS "Church documents within storage allowance" ON storage.objects;
CREATE POLICY "Church documents within storage allowance" ON storage.objects
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id <> 'church-documents'
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR ((storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.check_tenant_storage_quota(((storage.foldername(name))[1])::uuid,
              CASE WHEN (metadata->>'size') ~ '^[0-9]+$' THEN (metadata->>'size')::bigint ELSE 0 END))
  );

-- 7. Visitor traffic: church admins use the summaries only.
DROP POLICY IF EXISTS apv_tenant_admin_read ON public.analytics_page_views;

-- 8. Data download requests: own church and own member record only.
DROP POLICY IF EXISTS "Members create own export requests" ON public.data_export_requests;
CREATE POLICY "Members create own export requests" ON public.data_export_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND public.user_has_tenant_access(tenant_id)
    AND (member_id IS NULL OR EXISTS (SELECT 1 FROM public.members m
          WHERE m.id = data_export_requests.member_id AND m.user_id = auth.uid() AND m.tenant_id = data_export_requests.tenant_id))
    AND status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL
    AND approved_at IS NULL AND expires_at IS NULL AND downloaded_at IS NULL);

-- 9. Course registrations: the date is set by the system for non-admins.
CREATE OR REPLACE FUNCTION public.course_registrations_pin_date()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF public.is_admin(auth.uid(), NEW.tenant_id) OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN NEW.registered_at := now(); ELSE NEW.registered_at := OLD.registered_at; END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS trg_course_registrations_pin_date ON public.course_registrations;
CREATE TRIGGER trg_course_registrations_pin_date BEFORE INSERT OR UPDATE ON public.course_registrations
  FOR EACH ROW EXECUTE FUNCTION public.course_registrations_pin_date();

-- 10. Own-profile edits need current membership of that church.
DO $do$
DECLARE r record; _def text;
BEGIN
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname = 'update_own_member_profile' LOOP
    _def := pg_get_functiondef(r.oid);
    IF position('user_has_tenant_access' in _def) = 0 THEN
      _def := replace(_def, 'id = _member_id AND user_id = auth.uid()',
                            'id = _member_id AND user_id = auth.uid() AND public.user_has_tenant_access(tenant_id)');
      IF position('user_has_tenant_access' in _def) = 0 THEN
        RAISE EXCEPTION 'update_own_member_profile: expected text not found';
      END IF;
      EXECUTE _def;
    END IF;
  END LOOP;
END $do$;