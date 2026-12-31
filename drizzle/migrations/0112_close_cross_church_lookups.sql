-- 1. Home Cell names: one church at a time, never every church.
DROP FUNCTION IF EXISTS public.get_active_wsf_centre_names();
CREATE FUNCTION public.get_active_wsf_centre_names(_tenant_slug text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.name
  FROM public.wsf_centres c
  JOIN public.tenants t ON t.id = c.tenant_id
  WHERE c.is_active = true
    AND t.slug = _tenant_slug
    AND t.is_archived IS NOT TRUE
  ORDER BY c.name;
$function$;
REVOKE ALL ON FUNCTION public.get_active_wsf_centre_names(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_active_wsf_centre_names(text) TO anon, authenticated, service_role;

-- 2. Unit names: a missing church name returns nothing instead of every church.
CREATE OR REPLACE FUNCTION public.get_active_church_unit_names(_tenant_slug text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT cu.id, cu.name
  FROM public.church_units cu
  JOIN public.tenants t ON t.id = cu.tenant_id
  WHERE cu.is_active = true
    AND t.slug = _tenant_slug
    AND t.is_archived IS NOT TRUE
  ORDER BY cu.name;
$function$;

-- 3. Meeting eligibility: signed-in people only, and only for their own church.
CREATE OR REPLACE FUNCTION public.member_eligible_for_session(_member_id uuid, _session_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.attendance_sessions s
    JOIN public.members m
      ON m.id = _member_id
     AND m.tenant_id = s.tenant_id
    LEFT JOIN public.wsf_centres c
      ON c.id = m.wsf_centre_id
    WHERE s.id = _session_id
      AND (
        auth.uid() IS NULL
        OR public.user_has_tenant_access(s.tenant_id)
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
      )
      AND (
        s.unit IS NULL
        OR (
          s.session_type = 'Unit Meeting'
          AND s.unit IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) AS u
            WHERE lower(btrim(u)) = lower(btrim(s.unit))
          )
        )
        OR (
          s.session_type = 'Home Cell Meeting'
          AND s.unit IS NOT NULL
          AND lower(btrim(c.name)) = lower(btrim(s.unit))
        )
      )
  );
$function$;
REVOKE ALL ON FUNCTION public.member_eligible_for_session(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_eligible_for_session(uuid, uuid) TO authenticated, service_role;

-- 4. Claim links need a confirmed email address.
CREATE OR REPLACE FUNCTION public.claim_member(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_invite public.member_claim_invites;
  v_uid UUID := auth.uid();
  v_existing UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Must be signed in to claim';
  END IF;

  -- Only a confirmed mailbox may be attached to a member record.
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid AND u.email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Please confirm your email address before linking your profile';
  END IF;

  SELECT * INTO v_invite
  FROM public.member_claim_invites
  WHERE token = _token
  LIMIT 1;

  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Invalid claim token';
  END IF;
  IF v_invite.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;
  IF v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'This invite has expired';
  END IF;

  -- If the auth user already has a member in this tenant, do not duplicate.
  SELECT id INTO v_existing
  FROM public.members
  WHERE user_id = v_uid AND tenant_id = v_invite.tenant_id
  LIMIT 1;

  IF v_existing IS NOT NULL AND v_existing <> v_invite.member_id THEN
    RAISE EXCEPTION 'You already have a profile in this church';
  END IF;

  UPDATE public.members
     SET user_id = v_uid,
         source = 'claimed',
         updated_at = now()
   WHERE id = v_invite.member_id
     AND tenant_id = v_invite.tenant_id
     AND (user_id IS NULL OR user_id = v_uid);

  UPDATE public.member_claim_invites
     SET claimed_at = now()
   WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'member_id', v_invite.member_id,
    'tenant_id', v_invite.tenant_id
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.claim_member(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_member(text) TO authenticated, service_role;

-- 5. Picture text uploads: removed only by the uploader or a church admin.
DROP POLICY IF EXISTS "sms media delete own tenant" ON storage.objects;
CREATE POLICY "sms media delete own upload or admin" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'sms-media'
  AND CASE
    WHEN (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      public.user_has_tenant_access(((storage.foldername(name))[1])::uuid)
      AND (
        owner = (SELECT auth.uid())
        OR owner_id = ((SELECT auth.uid()))::text
        OR public.is_admin((SELECT auth.uid()), ((storage.foldername(name))[1])::uuid)
      )
    ELSE false
  END
);

-- 6. A follow-up always carries the church of the member it is about.
CREATE OR REPLACE FUNCTION public.followups_member_tenant_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_tenant uuid;
BEGIN
  IF NEW.member_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.member_id IS NOT DISTINCT FROM OLD.member_id
     AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id THEN
    RETURN NEW;
  END IF;
  SELECT m.tenant_id INTO v_tenant FROM public.members m WHERE m.id = NEW.member_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.tenant_id IS NULL THEN
    NEW.tenant_id := v_tenant;
  ELSIF v_tenant IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'The member must belong to this church';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.followups_member_tenant_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_a_followups_member_tenant ON public.followups;
CREATE TRIGGER trg_a_followups_member_tenant
  BEFORE INSERT OR UPDATE ON public.followups
  FOR EACH ROW EXECUTE FUNCTION public.followups_member_tenant_guard();

-- 7. A member record or join request can only name a Home Cell in the same church.
CREATE OR REPLACE FUNCTION public.guard_wsf_centre_same_tenant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.wsf_centre_id IS NOT NULL
     AND (TG_OP = 'INSERT'
          OR NEW.wsf_centre_id IS DISTINCT FROM OLD.wsf_centre_id
          OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id)
     AND EXISTS (SELECT 1 FROM public.wsf_centres c
                 WHERE c.id = NEW.wsf_centre_id AND c.tenant_id IS DISTINCT FROM NEW.tenant_id) THEN
    RAISE EXCEPTION 'That Home Cell belongs to another church';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_wsf_centre_same_tenant() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_z_members_wsf_centre_same_tenant ON public.members;
CREATE TRIGGER trg_z_members_wsf_centre_same_tenant
  BEFORE INSERT OR UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.guard_wsf_centre_same_tenant();
DROP TRIGGER IF EXISTS trg_z_unit_join_requests_wsf_centre_same_tenant ON public.unit_join_requests;
CREATE TRIGGER trg_z_unit_join_requests_wsf_centre_same_tenant
  BEFORE INSERT OR UPDATE ON public.unit_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_wsf_centre_same_tenant();