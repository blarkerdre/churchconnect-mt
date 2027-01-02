-- 1. A disabled owner is not an owner for any access rule.
CREATE OR REPLACE FUNCTION public.is_tenant_owner(_user_id uuid, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_tenant_owner', _user_id) THEN false
              WHEN public.account_disabled(_user_id) THEN false ELSE (
SELECT EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = _user_id AND tenant_id = _tenant_id AND role = 'owner')
  ) END
$function$;

-- 2. People join only through the accept-invitation functions, which check
--    expiry and that the sender may still give that level of access.
DROP POLICY IF EXISTS "Users can accept invitations for themselves" ON public.tenant_memberships;

-- 3. "Uploaded by" is always the real uploader.
CREATE OR REPLACE FUNCTION public.documents_pin_uploader()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.uploaded_by := auth.uid();
  ELSE
    NEW.uploaded_by := OLD.uploaded_by;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS trg_documents_pin_uploader ON public.documents;
CREATE TRIGGER trg_documents_pin_uploader BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.documents_pin_uploader();

-- 4. A disabled account cannot save its church profile.
DO $do$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'upsert_own_member_profile';
  IF position('account_disabled(_uid)' in d) > 0 THEN RETURN; END IF;
  n := replace(d,
    E'  IF p_tenant_id IS NULL THEN\n    SELECT tenant_id INTO p_tenant_id',
    E'  IF public.account_disabled(_uid) THEN\n    RAISE EXCEPTION ''This account has been disabled'' USING ERRCODE = ''42501'';\n  END IF;\n\n  IF p_tenant_id IS NULL THEN\n    SELECT tenant_id INTO p_tenant_id');
  IF n = d THEN RAISE EXCEPTION 'upsert_own_member_profile could not be updated'; END IF;
  EXECUTE n;
END $do$;

-- 5. A disabled account cannot add, replace or remove its own profile photo.
DROP POLICY IF EXISTS profile_photos_update_own ON storage.objects;
CREATE POLICY profile_photos_update_own ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = (auth.uid())::text AND NOT public.session_account_disabled())
  WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = (auth.uid())::text AND NOT public.session_account_disabled());
DROP POLICY IF EXISTS profile_photos_insert_own ON storage.objects;
CREATE POLICY profile_photos_insert_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = (auth.uid())::text AND NOT public.session_account_disabled());
DROP POLICY IF EXISTS profile_photos_delete_own ON storage.objects;
CREATE POLICY profile_photos_delete_own ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'profile-photos' AND (storage.foldername(name))[1] = (auth.uid())::text AND NOT public.session_account_disabled());

-- 6. A disabled referral leader reads no referred member records.
CREATE OR REPLACE FUNCTION public.my_referred_member_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE((SELECT array_agg(DISTINCT r.member_id)
    FROM public.followup_referrals r
    JOIN public.members m ON m.id = r.member_id AND m.tenant_id = r.tenant_id
    WHERE r.assigned_leader_id = auth.uid()
      AND NOT public.account_disabled(auth.uid())
      AND r.status <> 'closed'
      AND EXISTS (SELECT 1 FROM public.tenant_memberships tm
                  WHERE tm.user_id = auth.uid() AND tm.tenant_id = r.tenant_id)
  ), '{}'::uuid[])
$function$;

-- 7. Attendance text fields that reach exports accept plain values only.
ALTER TABLE public.teen_attendance_records ADD CONSTRAINT teen_records_source_plain
  CHECK (source IS NULL OR source ~ '^[a-z_]{1,30}$');
ALTER TABLE public.preteen_attendance_records ADD CONSTRAINT preteen_records_source_plain
  CHECK (source IS NULL OR source ~ '^[a-z_]{1,30}$');
ALTER TABLE public.teen_attendance_sessions ADD CONSTRAINT teen_sessions_type_plain
  CHECK (session_type IS NULL OR (length(session_type) <= 60 AND left(session_type, 1) NOT IN ('=', '+', '-', '@', E'\t', E'\r', E'\n', ' ')));
ALTER TABLE public.preteen_attendance_sessions ADD CONSTRAINT preteen_sessions_type_plain
  CHECK (session_type IS NULL OR (length(session_type) <= 60 AND left(session_type, 1) NOT IN ('=', '+', '-', '@', E'\t', E'\r', E'\n', ' ')));

-- 8. Members cannot choose or edit how their registration is labelled.
CREATE OR REPLACE FUNCTION public.course_registrations_pin_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;

  -- Nobody records an approval for their own enrolment.
  IF NEW.status IN ('approved','enrolled','active','completed')
     AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status)
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.id = NEW.member_id AND m.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Another administrator must approve your own course enrolment' USING ERRCODE = '42501';
  END IF;

  v_admin := public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.is_admin(auth.uid(), NEW.tenant_id);

  -- Who approved and when is stamped once, when the decision is made.
  IF TG_OP = 'INSERT' THEN
    IF v_admin AND NEW.status = 'approved' THEN
      NEW.approved_by := auth.uid(); NEW.approved_at := now();
    ELSE
      NEW.approved_by := NULL; NEW.approved_at := NULL;
    END IF;
  ELSIF v_admin AND NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    NEW.approved_by := auth.uid(); NEW.approved_at := now();
  ELSE
    NEW.approved_by := OLD.approved_by; NEW.approved_at := OLD.approved_at;
  END IF;

  IF v_admin THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.registered_at := now();
    NEW.registration_email_sent_at := NULL;
    NEW.exam_link_sent_at := NULL;
    NEW.registration_origin := 'member_self';
  ELSE
    NEW.registered_at := OLD.registered_at;
    NEW.registration_email_sent_at := OLD.registration_email_sent_at;
    NEW.exam_link_sent_at := OLD.exam_link_sent_at;
    NEW.registration_origin := OLD.registration_origin;
  END IF;
  RETURN NEW;
END $function$;