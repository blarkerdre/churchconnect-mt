-- ========== helpers ==========
CREATE OR REPLACE FUNCTION public.password_recently_confirmed()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(auth.jwt() -> 'amr') = 'array' THEN auth.jwt() -> 'amr' ELSE '[]'::jsonb END) e
    WHERE jsonb_typeof(e) = 'object' AND e ->> 'method' = 'password'
      AND (e ->> 'timestamp') ~ '^[0-9]+$'
      AND to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '10 minutes')
$$;

CREATE OR REPLACE FUNCTION public.require_recent_password_for_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') AND NOT public.password_recently_confirmed() THEN
    RAISE EXCEPTION 'Please re-enter your password to delete this.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_events_require_password_delete ON public.events;
CREATE TRIGGER trg_events_require_password_delete BEFORE DELETE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();
DROP TRIGGER IF EXISTS trg_exam_questions_require_password_delete ON public.exam_questions;
CREATE TRIGGER trg_exam_questions_require_password_delete BEFORE DELETE ON public.exam_questions
  FOR EACH ROW EXECUTE FUNCTION public.require_recent_password_for_delete();

-- ========== attendance ==========
CREATE OR REPLACE FUNCTION public.user_can_view_attendance_session(_session_id uuid, _tenant_id uuid, _session_type public.session_type, _unit text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.members m
    LEFT JOIN public.wsf_centres c ON c.id = m.wsf_centre_id
    WHERE m.user_id = auth.uid() AND m.tenant_id = _tenant_id AND (
      (_session_type = 'Unit Meeting' AND EXISTS (
         SELECT 1 FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) u
         WHERE lower(btrim(u)) = lower(btrim(_unit))))
      OR (_session_type = 'Home Cell Meeting' AND lower(btrim(c.name)) = lower(btrim(_unit)))
      OR EXISTS (SELECT 1 FROM public.attendance_records r WHERE r.session_id = _session_id AND r.member_id = m.id)
    ))
$$;
REVOKE EXECUTE ON FUNCTION public.user_can_view_attendance_session(uuid, uuid, public.session_type, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_can_view_attendance_session(uuid, uuid, public.session_type, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.session_open_for_self_checkin(_session_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.attendance_sessions s
    WHERE s.id = _session_id AND lower(coalesce(s.status, 'open')) = 'open'
      AND s.session_date BETWEEN CURRENT_DATE - 1 AND CURRENT_DATE + 1)
$$;
REVOKE EXECUTE ON FUNCTION public.session_open_for_self_checkin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_open_for_self_checkin(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view sessions" ON public.attendance_sessions;
CREATE POLICY "Members view their own meetings" ON public.attendance_sessions FOR SELECT TO authenticated
USING (public.user_has_tenant_access(tenant_id) AND (
  unit IS NULL OR btrim(unit) = ''
  OR (select public.is_admin((select auth.uid()), tenant_id))
  OR public.user_can_view_attendance_session(id, tenant_id, session_type, unit)));

DROP POLICY IF EXISTS "Suspended tenants restrict attendance sessions" ON public.attendance_sessions;
CREATE POLICY "Suspended tenants restrict attendance sessions" ON public.attendance_sessions AS RESTRICTIVE FOR SELECT TO authenticated
USING ((NOT public.tenant_is_suspended(tenant_id)) OR public.is_admin(auth.uid(), tenant_id) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "Require completed two-step verification" ON public.attendance_sessions;
CREATE POLICY "Require completed two-step verification" ON public.attendance_sessions AS RESTRICTIVE FOR ALL TO authenticated
USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());
DROP POLICY IF EXISTS "Require completed two-step verification" ON public.attendance_records;
CREATE POLICY "Require completed two-step verification" ON public.attendance_records AS RESTRICTIVE FOR ALL TO authenticated
USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());

DROP POLICY IF EXISTS "Members can self check-in" ON public.attendance_records;
CREATE POLICY "Members can self check-in" ON public.attendance_records FOR INSERT TO authenticated
WITH CHECK ((EXISTS (SELECT 1 FROM public.members WHERE members.id = attendance_records.member_id AND members.user_id = auth.uid()))
  AND public.user_has_tenant_access(tenant_id)
  AND public.member_eligible_for_session(member_id, session_id)
  AND public.session_open_for_self_checkin(session_id));

CREATE OR REPLACE FUNCTION public.attendance_sessions_pin_author()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.created_by := auth.uid(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_attendance_sessions_pin_author ON public.attendance_sessions;
CREATE TRIGGER trg_attendance_sessions_pin_author BEFORE INSERT OR UPDATE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.attendance_sessions_pin_author();

CREATE OR REPLACE FUNCTION public.attendance_records_pin()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.checked_in_at := now(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
      NEW.member_id := OLD.member_id; NEW.session_id := OLD.session_id;
      NEW.checked_in_at := OLD.checked_in_at; NEW.check_in_method := OLD.check_in_method; NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_attendance_records_pin ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_pin BEFORE INSERT OR UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.attendance_records_pin();

CREATE OR REPLACE FUNCTION public.church_attendance_reports_pin_recorder()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin(auth.uid(), NEW.tenant_id) THEN NEW.recorded_by := auth.uid(); END IF;
  ELSE
    NEW.tenant_id := OLD.tenant_id;
    IF NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN NEW.recorded_by := OLD.recorded_by; NEW.created_at := OLD.created_at; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_church_attendance_reports_pin_recorder ON public.church_attendance_reports;
CREATE TRIGGER trg_church_attendance_reports_pin_recorder BEFORE INSERT OR UPDATE ON public.church_attendance_reports
  FOR EACH ROW EXECUTE FUNCTION public.church_attendance_reports_pin_recorder();

-- ========== simple "system sets it" guards ==========
CREATE OR REPLACE FUNCTION public.child_pickup_delegations_pin()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.used_at := NULL; NEW.used_by_worker_user_id := NULL; NEW.created_at := now();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_child_pickup_delegations_pin ON public.child_pickup_delegations;
CREATE TRIGGER trg_child_pickup_delegations_pin BEFORE INSERT ON public.child_pickup_delegations
  FOR EACH ROW EXECUTE FUNCTION public.child_pickup_delegations_pin();

CREATE OR REPLACE FUNCTION public.consent_events_pin()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.occurred_at := now(); NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_consent_events_pin ON public.consent_events;
CREATE TRIGGER trg_consent_events_pin BEFORE INSERT ON public.consent_events
  FOR EACH ROW EXECUTE FUNCTION public.consent_events_pin();

CREATE OR REPLACE FUNCTION public.audit_log_pin_direct_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.created_at := now(); NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_log_pin_direct_insert ON public.audit_log;
CREATE TRIGGER trg_audit_log_pin_direct_insert BEFORE INSERT ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_pin_direct_insert();

CREATE OR REPLACE FUNCTION public.app_feedback_pin()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  NEW.tenant_id := OLD.tenant_id; NEW.user_id := OLD.user_id; NEW.created_at := OLD.created_at;
  IF OLD.tenant_id IS NULL OR NOT public.is_admin(auth.uid(), OLD.tenant_id) THEN
    NEW.acknowledged_at := OLD.acknowledged_at; NEW.acknowledged_by := OLD.acknowledged_by; NEW.admin_response := OLD.admin_response;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_app_feedback_pin ON public.app_feedback;
CREATE TRIGGER trg_app_feedback_pin BEFORE UPDATE ON public.app_feedback
  FOR EACH ROW EXECUTE FUNCTION public.app_feedback_pin();

CREATE OR REPLACE FUNCTION public.driver_availability_pin_driver()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN
    NEW.driver_user_id := OLD.driver_user_id; NEW.driver_member_id := OLD.driver_member_id;
    NEW.tenant_id := OLD.tenant_id; NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_driver_availability_pin_driver ON public.driver_availability;
CREATE TRIGGER trg_driver_availability_pin_driver BEFORE UPDATE ON public.driver_availability
  FOR EACH ROW EXECUTE FUNCTION public.driver_availability_pin_driver();

-- ========== join requests ==========
CREATE OR REPLACE FUNCTION public.unit_join_requests_pin_review()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _owner boolean;
BEGIN
  IF current_user NOT IN ('authenticated','anon') THEN RETURN NEW; END IF;
  NEW.tenant_id := OLD.tenant_id; NEW.created_at := OLD.created_at;
  IF public.is_admin(auth.uid(), OLD.tenant_id) THEN RETURN NEW; END IF;
  NEW.member_id := OLD.member_id; NEW.request_type := OLD.request_type; NEW.unit_name := OLD.unit_name;
  NEW.wsf_centre_id := OLD.wsf_centre_id; NEW.requested_by := OLD.requested_by;
  SELECT EXISTS (SELECT 1 FROM public.members m WHERE m.id = OLD.member_id AND m.user_id = auth.uid()) INTO _owner;
  IF _owner THEN RETURN NEW; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
  ELSE
    NEW.reviewed_by := OLD.reviewed_by; NEW.reviewed_at := OLD.reviewed_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_a_unit_join_requests_pin_review ON public.unit_join_requests;
CREATE TRIGGER trg_a_unit_join_requests_pin_review BEFORE UPDATE ON public.unit_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.unit_join_requests_pin_review();

-- ========== data export self-approval ==========
CREATE OR REPLACE FUNCTION public.data_export_requests_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (
      SELECT 1 FROM public.data_export_requests
      WHERE tenant_id = NEW.tenant_id AND user_id = NEW.user_id
        AND (status = 'pending'
          OR (status = 'approved' AND (expires_at IS NULL OR expires_at > now()) AND downloaded_at IS NULL))
    ) THEN
      RAISE EXCEPTION 'You already have an active data download request' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
    IF auth.uid() IS NOT NULL THEN
      NEW.user_id := OLD.user_id; NEW.tenant_id := OLD.tenant_id; NEW.member_id := OLD.member_id;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status = 'approved' AND OLD.user_id = auth.uid()
           AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role)
           AND EXISTS (SELECT 1 FROM public.tenant_memberships tm
                        WHERE tm.tenant_id = OLD.tenant_id AND tm.role IN ('owner','admin') AND tm.user_id <> auth.uid()) THEN
          RAISE EXCEPTION 'Another church admin must approve your own data download request.' USING ERRCODE = 'insufficient_privilege';
        END IF;
        NEW.reviewed_by := auth.uid(); NEW.reviewed_at := now();
      ELSE
        NEW.reviewed_by := OLD.reviewed_by; NEW.reviewed_at := OLD.reviewed_at;
      END IF;
    END IF;
    IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
      NEW.approved_at := now();
      NEW.expires_at := now() + interval '7 days';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$function$;

-- ========== announcements ==========
CREATE OR REPLACE FUNCTION public.announcement_visible_to_me(_tenant_id uuid, _audience text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _audience IS NULL OR btrim(_audience) = '' OR _audience IN ('All', 'All Members') THEN true
    WHEN _audience = 'Leaders Only' THEN
      EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.tenant_id = _tenant_id AND r.role IN ('unit_leader','wsf_leader'))
    WHEN _audience = 'Home Cell Leaders' THEN
      EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.tenant_id = _tenant_id AND r.role = 'wsf_leader')
    WHEN _audience = 'Home Cell' THEN
      EXISTS (SELECT 1 FROM public.members m WHERE m.user_id = auth.uid() AND m.tenant_id = _tenant_id AND m.wsf_centre_id IS NOT NULL)
    ELSE
      EXISTS (SELECT 1 FROM public.members m LEFT JOIN public.wsf_centres c ON c.id = m.wsf_centre_id
               WHERE m.user_id = auth.uid() AND m.tenant_id = _tenant_id AND (
                 lower(btrim(c.name)) = lower(btrim(_audience))
                 OR EXISTS (SELECT 1 FROM unnest(string_to_array(coalesce(m.church_unit, ''), ',')) u WHERE lower(btrim(u)) = lower(btrim(_audience)))
                 OR EXISTS (SELECT 1 FROM public.wsf_centres lc WHERE lc.leader_id = m.id AND lc.tenant_id = _tenant_id AND lower(btrim(lc.name)) = lower(btrim(_audience)))))
      OR EXISTS (SELECT 1 FROM public.unit_leader_assignments ula
                  WHERE ula.user_id = auth.uid() AND ula.tenant_id = _tenant_id AND lower(btrim(ula.unit_name)) = lower(btrim(_audience)))
  END
$$;
REVOKE EXECUTE ON FUNCTION public.announcement_visible_to_me(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_visible_to_me(uuid, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Admins/leaders can manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Authenticated can view published announcements" ON public.announcements;
CREATE POLICY "Members view announcements meant for them" ON public.announcements FOR SELECT TO authenticated
USING (public.user_has_tenant_access(tenant_id) AND (
  (select public.is_admin((select auth.uid()), tenant_id))
  OR created_by = (select auth.uid())
  OR (is_published = true AND public.announcement_visible_to_me(tenant_id, target_audience))));
CREATE POLICY "Admins and leaders create announcements" ON public.announcements FOR INSERT TO authenticated
WITH CHECK (public.is_admin(auth.uid(), tenant_id)
  OR (created_by = auth.uid() AND (public.has_role(auth.uid(), 'unit_leader'::public.app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::public.app_role, tenant_id))));
CREATE POLICY "Admins or authors update announcements" ON public.announcements FOR UPDATE TO authenticated
USING (public.is_admin(auth.uid(), tenant_id)
  OR (created_by = auth.uid() AND (public.has_role(auth.uid(), 'unit_leader'::public.app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::public.app_role, tenant_id))))
WITH CHECK (public.is_admin(auth.uid(), tenant_id)
  OR (created_by = auth.uid() AND (public.has_role(auth.uid(), 'unit_leader'::public.app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::public.app_role, tenant_id))));
CREATE POLICY "Admins or authors delete announcements" ON public.announcements FOR DELETE TO authenticated
USING (public.is_admin(auth.uid(), tenant_id)
  OR (created_by = auth.uid() AND (public.has_role(auth.uid(), 'unit_leader'::public.app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::public.app_role, tenant_id))));

-- reactions: only admins see who liked; everyone gets the total
DROP POLICY IF EXISTS "Users can manage own reactions" ON public.announcement_reactions;
DROP POLICY IF EXISTS "Tenant members can view reactions" ON public.announcement_reactions;
CREATE POLICY "Own reactions or admins view" ON public.announcement_reactions FOR SELECT TO authenticated
USING ((user_id = (select auth.uid()) AND public.user_has_tenant_access(tenant_id)) OR (select public.is_admin((select auth.uid()), tenant_id)));
CREATE POLICY "Users add own reactions" ON public.announcement_reactions FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND public.user_has_tenant_access(tenant_id));
CREATE POLICY "Users remove own reactions" ON public.announcement_reactions FOR DELETE TO authenticated
USING (auth.uid() = user_id AND public.user_has_tenant_access(tenant_id));

CREATE OR REPLACE FUNCTION public.announcement_reactions_pin()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated','anon') THEN NEW.created_at := now(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_announcement_reactions_pin ON public.announcement_reactions;
CREATE TRIGGER trg_announcement_reactions_pin BEFORE INSERT ON public.announcement_reactions
  FOR EACH ROW EXECUTE FUNCTION public.announcement_reactions_pin();

CREATE OR REPLACE FUNCTION public.announcement_like_count(_announcement_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = _announcement_id AND public.user_has_tenant_access(a.tenant_id))
    THEN (SELECT count(*)::int FROM public.announcement_reactions r WHERE r.announcement_id = _announcement_id)
    ELSE 0 END
$$;
REVOKE EXECUTE ON FUNCTION public.announcement_like_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_like_count(uuid) TO authenticated, service_role;

-- ========== units / guardians ==========
DROP POLICY IF EXISTS "Authenticated can view church units" ON public.church_units;
CREATE POLICY "Authenticated can view church units" ON public.church_units FOR SELECT TO authenticated
USING (public.user_has_tenant_access(tenant_id) AND (COALESCE(is_active, true) OR (select public.is_admin((select auth.uid()), tenant_id))));

CREATE OR REPLACE FUNCTION public.child_is_archived(_child_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.children c WHERE c.id = _child_id AND c.archived_at IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.child_is_archived(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.child_is_archived(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Child guardians select" ON public.child_guardians;
CREATE POLICY "Child guardians select" ON public.child_guardians FOR SELECT TO authenticated
USING (public.is_admin(auth.uid(), tenant_id) OR public.is_reports_officer(auth.uid(), tenant_id) OR public.is_children_church_member(auth.uid(), tenant_id)
  OR ((public.is_child_primary_guardian(auth.uid(), child_id, tenant_id) OR public.is_child_co_parent(auth.uid(), child_id, tenant_id))
      AND NOT public.child_is_archived(child_id)));

-- ========== admin downgrade & invitations ==========
CREATE OR REPLACE FUNCTION public.revoke_admin_role_on_downgrade()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.role IN ('owner','admin') AND NEW.role NOT IN ('owner','admin') THEN
    DELETE FROM public.user_roles WHERE user_id = NEW.user_id AND tenant_id = NEW.tenant_id AND role = 'admin';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.revoke_admin_role_on_downgrade() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_revoke_admin_role_on_downgrade ON public.tenant_memberships;
CREATE TRIGGER trg_revoke_admin_role_on_downgrade AFTER UPDATE OF role ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION public.revoke_admin_role_on_downgrade();

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation_by_token(_token text, _allow_email_mismatch boolean DEFAULT false)
 RETURNS TABLE(tenant_slug text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  inv record;
  user_email text;
  t_slug text;
BEGIN
  -- _allow_email_mismatch is retained only for signature compatibility and is ignored.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Only a confirmed mailbox proves the invitation is theirs.
  SELECT email INTO user_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF user_email IS NULL THEN
    RAISE EXCEPTION 'Please confirm your email address before accepting an invitation';
  END IF;

  SELECT * INTO inv FROM public.tenant_invitations
  WHERE token = _token AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found or already used';
  END IF;

  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN
    RAISE EXCEPTION 'Invitation has expired';
  END IF;

  IF lower(inv.email) <> lower(user_email) THEN
    RAISE EXCEPTION 'Invitation email does not match your account';
  END IF;

  -- The person who sent it must still be an admin of that church.
  IF inv.invited_by IS NULL OR NOT public.is_admin(inv.invited_by, inv.tenant_id) THEN
    RAISE EXCEPTION 'This invitation is no longer valid. Please ask the church for a new one.';
  END IF;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
  VALUES (inv.tenant_id, auth.uid(), COALESCE(inv.role, 'member')::tenant_role)
  ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  INSERT INTO public.user_roles (user_id, role, tenant_id)
  VALUES (auth.uid(), 'member'::app_role, inv.tenant_id)
  ON CONFLICT (user_id, role, tenant_id) DO NOTHING;

  UPDATE public.members m
  SET user_id = auth.uid()
  WHERE m.tenant_id = inv.tenant_id
    AND m.user_id IS NULL
    AND lower(m.email) = lower(user_email);

  UPDATE public.tenant_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = inv.id;

  SELECT slug INTO t_slug FROM public.tenants WHERE id = inv.tenant_id;
  tenant_slug := t_slug;
  RETURN NEXT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation(_invitation_id uuid)
 RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  inv record;
  user_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Only a confirmed mailbox proves the invitation is theirs.
  SELECT email INTO user_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF user_email IS NULL THEN
    RAISE EXCEPTION 'Please confirm your email address before accepting an invitation';
  END IF;

  SELECT * INTO inv FROM public.tenant_invitations
  WHERE id = _invitation_id AND status = 'pending' AND lower(email) = lower(user_email)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found, expired, or does not belong to this user';
  END IF;

  IF inv.expires_at IS NOT NULL AND inv.expires_at < now() THEN
    RAISE EXCEPTION 'Invitation has expired';
  END IF;

  -- The person who sent it must still be an admin of that church.
  IF inv.invited_by IS NULL OR NOT public.is_admin(inv.invited_by, inv.tenant_id) THEN
    RAISE EXCEPTION 'This invitation is no longer valid. Please ask the church for a new one.';
  END IF;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
  VALUES (inv.tenant_id, auth.uid(), COALESCE(inv.role, 'member')::tenant_role)
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role, tenant_id)
  VALUES (auth.uid(), 'member'::app_role, inv.tenant_id)
  ON CONFLICT (user_id, role, tenant_id) DO NOTHING;

  UPDATE public.tenant_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = inv.id;
END;
$function$;

-- ========== suspended dashboard totals ==========
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(_tenant_id uuid)
 RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  IF _tenant_id IS NULL
     OR (public.tenant_is_suspended(_tenant_id) AND NOT public.is_admin(auth.uid(), _tenant_id)) THEN
    IF _tenant_id IS NOT NULL AND NOT public.user_has_tenant_access(_tenant_id) THEN
      RAISE EXCEPTION 'access denied for tenant %', _tenant_id;
    END IF;
    RETURN json_build_object(
      'total', 0, 'first_timers', 0, 'new_this_month', 0,
      'water_baptism', 0, 'hs_baptism', 0, 'bfc_completed', 0, 'winners_satellite', 0
    );
  END IF;

  IF NOT public.user_has_tenant_access(_tenant_id) THEN
    RAISE EXCEPTION 'access denied for tenant %', _tenant_id;
  END IF;

  SELECT json_build_object(
    'total', COUNT(*),
    'first_timers', COUNT(*) FILTER (WHERE membership_status = 'First Timer'),
    'new_this_month', COUNT(*) FILTER (
      WHERE created_at >= date_trunc('month', now())
        AND created_at <  date_trunc('month', now()) + interval '1 month'
    ),
    'water_baptism', COUNT(*) FILTER (WHERE water_baptism IS TRUE AND membership_status = 'Active'),
    'hs_baptism', COUNT(*) FILTER (WHERE holy_spirit_baptism IS TRUE AND membership_status = 'Active'),
    'bfc_completed', COUNT(*) FILTER (WHERE bfc_completed IS TRUE AND membership_status = 'Active'),
    'winners_satellite', COUNT(*) FILTER (WHERE winners_satellite IS TRUE AND membership_status = 'Active')
  ) INTO result
  FROM public.members
  WHERE tenant_id = _tenant_id;

  RETURN result;
END;
$function$;

-- ========== internal functions not callable by the public ==========
REVOKE EXECUTE ON FUNCTION public.check_and_bump_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_bump_rate_limit(text, text, integer, integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.auto_manage_exam_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_manage_exam_sessions() TO service_role;
REVOKE EXECUTE ON FUNCTION public.auto_manage_wofbi_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_manage_wofbi_sessions() TO service_role;

-- ========== refunded / disputed card top-ups ==========
ALTER TABLE public.sms_topups ADD COLUMN IF NOT EXISTS reversed_units integer NOT NULL DEFAULT 0;
ALTER TABLE public.call_minute_topups ADD COLUMN IF NOT EXISTS reversed_units integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.reverse_topup_for_refund(_session_id text, _kind text, _fraction numeric)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _f numeric := LEAST(GREATEST(COALESCE(_fraction, 0), 0), 1);
  _id uuid; _tenant uuid; _qty integer; _done integer; _target integer; _delta integer;
BEGIN
  IF _kind = 'sms' THEN
    SELECT id, tenant_id, quantity, reversed_units INTO _id, _tenant, _qty, _done FROM public.sms_topups
     WHERE stripe_session_id = _session_id AND status IN ('paid','refunded') FOR UPDATE;
  ELSIF _kind = 'call' THEN
    SELECT id, tenant_id, minutes, reversed_units INTO _id, _tenant, _qty, _done FROM public.call_minute_topups
     WHERE stripe_session_id = _session_id AND status IN ('paid','refunded') FOR UPDATE;
  ELSE
    RETURN 0;
  END IF;
  IF _id IS NULL THEN RETURN 0; END IF;
  _target := LEAST(_qty, CEIL(_qty * _f)::integer);
  _delta := _target - _done;
  IF _delta <= 0 THEN RETURN 0; END IF;
  IF _kind = 'sms' THEN
    UPDATE public.tenants SET sms_credit_balance = GREATEST(COALESCE(sms_credit_balance, 0) - _delta, 0) WHERE id = _tenant;
    UPDATE public.sms_topups SET reversed_units = _target, status = CASE WHEN _target >= _qty THEN 'refunded' ELSE status END WHERE id = _id;
    INSERT INTO public.sms_credit_ledger(tenant_id, delta, reason) VALUES (_tenant, -_delta, 'refund');
  ELSE
    UPDATE public.tenants SET call_minutes_balance = GREATEST(COALESCE(call_minutes_balance, 0) - _delta, 0) WHERE id = _tenant;
    UPDATE public.call_minute_topups SET reversed_units = _target, status = CASE WHEN _target >= _qty THEN 'refunded' ELSE status END WHERE id = _id;
  END IF;
  RETURN _delta;
END $$;
REVOKE EXECUTE ON FUNCTION public.reverse_topup_for_refund(text, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_topup_for_refund(text, text, numeric) TO service_role;