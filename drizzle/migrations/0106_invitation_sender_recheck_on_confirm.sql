-- True only while the person who sent an invitation still has the authority to give that level.
CREATE OR REPLACE FUNCTION public.invitation_sender_allowed(_invited_by uuid, _tenant_id uuid, _role text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT CASE
    WHEN _invited_by IS NULL OR _tenant_id IS NULL THEN false
    WHEN public.account_disabled(_invited_by) THEN false
    WHEN COALESCE(_role, 'member') IN ('owner', 'admin') THEN
      EXISTS (
        SELECT 1 FROM public.tenant_memberships
        WHERE user_id = _invited_by AND tenant_id = _tenant_id AND role = 'owner'
      )
      OR public.holds_super_admin_role(_invited_by)
    WHEN COALESCE(_role, 'member') = 'member' THEN
      EXISTS (
        SELECT 1 FROM public.tenant_memberships
        WHERE user_id = _invited_by AND tenant_id = _tenant_id AND role IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_id = _invited_by AND role = 'admin' AND tenant_id = _tenant_id
      )
      OR public.holds_super_admin_role(_invited_by)
    ELSE false
  END
$fn$;

REVOKE ALL ON FUNCTION public.invitation_sender_allowed(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation(_invitation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

  -- The person who sent it must still be allowed to give this level of access.
  IF NOT public.invitation_sender_allowed(inv.invited_by, inv.tenant_id, inv.role) THEN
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

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation_by_token(_token text, _allow_email_mismatch boolean DEFAULT false)
 RETURNS TABLE(tenant_slug text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

  -- The person who sent it must still be allowed to give this level of access.
  IF NOT public.invitation_sender_allowed(inv.invited_by, inv.tenant_id, inv.role) THEN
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

CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  inv record;
  tm record;
  _signup_tenant uuid;
  _plan record;
BEGIN
  IF NEW.email IS NULL THEN RETURN NEW; END IF;

  -- The person who registered a church becomes its owner once the email is proven.
  FOR tm IN
    SELECT p.tenant_id FROM public.pending_tenant_owners p
    JOIN public.tenants t ON t.id = p.tenant_id
    WHERE p.user_id = NEW.id
      AND NOT EXISTS (SELECT 1 FROM public.tenant_memberships m WHERE m.tenant_id = p.tenant_id AND m.role = 'owner')
  LOOP
    INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
    VALUES (tm.tenant_id, NEW.id, 'owner')
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = 'owner';
    INSERT INTO public.user_roles (user_id, role, tenant_id)
    VALUES (NEW.id, 'admin', tm.tenant_id)
    ON CONFLICT (user_id, role, tenant_id) DO NOTHING;
    PERFORM public.dispatch_new_tenant_notice(tm.tenant_id);
  END LOOP;
  DELETE FROM public.pending_tenant_owners WHERE user_id = NEW.id;

  -- Join the church they signed up for, now that the email is proven.
  IF NOT EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = NEW.id) THEN
    SELECT p.tenant_id INTO _signup_tenant
    FROM public.profiles p
    JOIN public.tenants t ON t.id = p.tenant_id AND t.is_archived IS NOT TRUE
    WHERE p.user_id = NEW.id;

    IF _signup_tenant IS NOT NULL THEN
      INSERT INTO public.tenant_memberships (user_id, tenant_id, role)
      VALUES (NEW.id, _signup_tenant, 'member'::tenant_role)
      ON CONFLICT (user_id, tenant_id) DO NOTHING;
      INSERT INTO public.user_roles (user_id, role, tenant_id)
      VALUES (NEW.id, 'member', _signup_tenant)
      ON CONFLICT (user_id, role, tenant_id) DO NOTHING;
    END IF;
  END IF;

  -- Start a no-card free trial for Personal Sermon Notes sign-ups with no church.
  IF NEW.raw_user_meta_data->>'account_type' = 'personal_notes'
     AND NOT EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = NEW.id)
     AND NOT EXISTS (SELECT 1 FROM public.personal_note_subscriptions WHERE user_id = NEW.id)
  THEN
    SELECT is_enabled, trial_days INTO _plan
    FROM public.personal_notes_plan
    WHERE id = true;

    IF FOUND AND _plan.is_enabled AND _plan.trial_days > 0 THEN
      INSERT INTO public.personal_note_subscriptions (user_id, status, current_period_end, cancel_at_period_end)
      VALUES (NEW.id, 'trialing', now() + make_interval(days => _plan.trial_days), false)
      ON CONFLICT (user_id) DO NOTHING;
    END IF;
  END IF;

  -- Apply pending invitations for churches this account belongs to, but only
  -- while the person who sent each one may still give that level of access.
  FOR inv IN
    SELECT ti.id, ti.tenant_id, ti.role, ti.invited_by
    FROM public.tenant_invitations ti
    JOIN public.tenant_memberships m ON m.tenant_id = ti.tenant_id AND m.user_id = NEW.id
    WHERE lower(ti.email) = lower(NEW.email)
      AND ti.status = 'pending'
      AND (ti.expires_at IS NULL OR ti.expires_at > now())
    ORDER BY ti.created_at DESC
  LOOP
    IF NOT public.invitation_sender_allowed(inv.invited_by, inv.tenant_id, inv.role) THEN
      CONTINUE;
    END IF;
    UPDATE public.tenant_memberships
       SET role = COALESCE(inv.role, 'member')::tenant_role
     WHERE user_id = NEW.id AND tenant_id = inv.tenant_id AND role = 'member';
    UPDATE public.tenant_invitations SET status = 'accepted', accepted_at = now() WHERE id = inv.id;
  END LOOP;

  -- Link the matching unclaimed member record in each of those churches.
  FOR tm IN SELECT tenant_id FROM public.tenant_memberships WHERE user_id = NEW.id LOOP
    UPDATE public.members SET user_id = NEW.id
    WHERE id = (
      SELECT id FROM public.members
      WHERE lower(email) = lower(NEW.email) AND tenant_id = tm.tenant_id AND user_id IS NULL
      ORDER BY created_at DESC LIMIT 1
    )
    AND NOT EXISTS (SELECT 1 FROM public.members WHERE user_id = NEW.id AND tenant_id = tm.tenant_id);
  END LOOP;

  RETURN NEW;
END;
$function$;