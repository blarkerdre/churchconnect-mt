-- 1. Follow-up messages: non-admin authors only for their own follow-ups
CREATE OR REPLACE FUNCTION public.followup_message_stamp_author()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _assigned uuid;
  _creator uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;

  IF NOT (public.is_admin(auth.uid(), NEW.tenant_id) OR public.has_role(auth.uid(), 'super_admin'::app_role)) THEN
    SELECT f.assigned_to, f.created_by INTO _assigned, _creator
    FROM public.followups f
    WHERE f.id = NEW.followup_id AND f.tenant_id = NEW.tenant_id;
    IF NOT (auth.uid() IS NOT DISTINCT FROM _assigned OR auth.uid() IS NOT DISTINCT FROM _creator) THEN
      RAISE EXCEPTION 'You can only message people on follow-ups assigned to you.' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- 2. Settings lists: removing an option needs a recent password
CREATE OR REPLACE FUNCTION public.app_settings_require_password_to_remove()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated','anon')
     AND OLD.key IN ('service_types','event_categories','training_types','pastoral_care_types','children_age_groups')
     AND jsonb_typeof(OLD.value) = 'array'
     AND (TG_OP = 'DELETE'
          OR NEW.key IS DISTINCT FROM OLD.key
          OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
          OR jsonb_typeof(NEW.value) IS DISTINCT FROM 'array'
          OR jsonb_array_length(NEW.value) < jsonb_array_length(OLD.value))
     AND NOT public.password_recently_confirmed() THEN
    RAISE EXCEPTION 'Please re-enter your password to remove this option.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_app_settings_require_password_to_remove ON public.app_settings;
CREATE TRIGGER trg_app_settings_require_password_to_remove
BEFORE UPDATE OR DELETE ON public.app_settings
FOR EACH ROW EXECUTE FUNCTION public.app_settings_require_password_to_remove();

-- 3. Exam sessions: creator is pinned
CREATE OR REPLACE FUNCTION public.exam_sessions_pin_creator()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_exam_sessions_pin_creator ON public.exam_sessions;
CREATE TRIGGER trg_exam_sessions_pin_creator
BEFORE INSERT OR UPDATE ON public.exam_sessions
FOR EACH ROW EXECUTE FUNCTION public.exam_sessions_pin_creator();

-- 4. Unit access requires the unit leader role as well as the assignment
CREATE OR REPLACE FUNCTION public.is_unit_leader_for_member(_user_id uuid, _church_unit text, _tenant_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN public.rpc_probe_blocked('is_unit_leader_for_member', _user_id) THEN false ELSE (
SELECT EXISTS (
    SELECT 1
    FROM public.unit_leader_assignments ula
    JOIN unnest(string_to_array(COALESCE(_church_unit, ''), ',')) AS t(unit) ON true
    WHERE ula.user_id = _user_id
      AND ula.tenant_id = _tenant_id
      AND lower(btrim(t.unit)) = lower(btrim(ula.unit_name))
      AND btrim(t.unit) <> ''
      AND EXISTS (SELECT 1 FROM public.user_roles r
                  WHERE r.user_id = _user_id AND r.tenant_id = _tenant_id AND r.role = 'unit_leader')
  )
  ) END
$function$;

-- 5. Birthday settings need completed two-step verification
DROP POLICY IF EXISTS "Birthday settings need two-step verification" ON public.birthday_message_settings;
CREATE POLICY "Birthday settings need two-step verification"
ON public.birthday_message_settings AS RESTRICTIVE FOR ALL TO authenticated
USING (public.mfa_satisfied()) WITH CHECK (public.mfa_satisfied());

-- 6. Events: audience enforced by the database
CREATE OR REPLACE FUNCTION public.event_visible_to_me(_tenant_id uuid, _audience text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.announcement_visible_to_me(_tenant_id,
    CASE _audience WHEN 'WSF' THEN 'Home Cell' WHEN 'WSF Leaders' THEN 'Home Cell Leaders' ELSE _audience END)
$function$;
REVOKE EXECUTE ON FUNCTION public.event_visible_to_me(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.event_visible_to_me(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.events_pin_creator()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_events_pin_creator ON public.events;
CREATE TRIGGER trg_events_pin_creator
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.events_pin_creator();

DROP POLICY IF EXISTS "Anyone can view public events" ON public.events;
CREATE POLICY "Members view events meant for them"
ON public.events FOR SELECT TO authenticated
USING (
  public.user_has_tenant_access(tenant_id)
  AND (created_by = auth.uid() OR public.event_visible_to_me(tenant_id, audience))
);

DROP POLICY IF EXISTS "Admins/leaders can manage events" ON public.events;
CREATE POLICY "Admins can manage events"
ON public.events FOR ALL TO authenticated
USING (public.is_admin(auth.uid(), tenant_id))
WITH CHECK (public.is_admin(auth.uid(), tenant_id));

CREATE POLICY "Leaders manage events for their groups"
ON public.events FOR ALL TO authenticated
USING (
  (public.has_role(auth.uid(), 'unit_leader'::app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::app_role, tenant_id))
  AND (created_by = auth.uid() OR public.event_visible_to_me(tenant_id, audience))
)
WITH CHECK (
  (public.has_role(auth.uid(), 'unit_leader'::app_role, tenant_id) OR public.has_role(auth.uid(), 'wsf_leader'::app_role, tenant_id))
  AND public.event_visible_to_me(tenant_id, audience)
);