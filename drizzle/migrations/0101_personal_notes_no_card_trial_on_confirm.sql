-- 1. Start a no-card free trial when a personal_notes user confirms their email.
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

  -- Apply pending invitations for churches this account belongs to.
  FOR inv IN
    SELECT ti.id, ti.tenant_id, ti.role
    FROM public.tenant_invitations ti
    JOIN public.tenant_memberships m ON m.tenant_id = ti.tenant_id AND m.user_id = NEW.id
    WHERE lower(ti.email) = lower(NEW.email)
      AND ti.status = 'pending'
      AND (ti.expires_at IS NULL OR ti.expires_at > now())
    ORDER BY ti.created_at DESC
  LOOP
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

-- 2. End no-card free trials exactly at current_period_end; keep the 3-day renewal grace for Stripe subscriptions.
CREATE OR REPLACE FUNCTION public.can_write_sermon_notes()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships m
      WHERE m.user_id = auth.uid()
        AND (NOT public.tenant_is_suspended(m.tenant_id) OR public.is_admin(auth.uid(), m.tenant_id))
    )
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.personal_note_overrides o
      WHERE o.user_id = auth.uid() AND o.mode = 'grant'
        AND (o.expires_at IS NULL OR o.expires_at > now())
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.personal_note_subscriptions s
        WHERE s.user_id = auth.uid()
          AND (
            (s.status = 'active' AND s.current_period_end > now() - interval '3 days')
            OR (s.status = 'trialing' AND s.stripe_subscription_id IS NOT NULL AND s.current_period_end > now() - interval '3 days')
            OR (s.status = 'trialing' AND s.stripe_subscription_id IS NULL AND s.current_period_end > now())
          )
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.personal_note_overrides o
        WHERE o.user_id = auth.uid() AND o.mode = 'block'
          AND (o.expires_at IS NULL OR o.expires_at > now())
      )
    )
  )
$function$;

-- 3. Match the exact same trial expiry rule in the platform admin user list.
CREATE OR REPLACE FUNCTION public.admin_personal_notes_users(_search text DEFAULT NULL::text, _state text DEFAULT 'all'::text, _limit integer DEFAULT 25, _offset integer DEFAULT 0)
 RETURNS TABLE(user_id uuid, full_name text, email text, signed_up_at timestamp with time zone, email_confirmed boolean, plan_state text, current_period_end timestamp with time zone, cancel_at_period_end boolean, has_billing_account boolean, church_names text[], note_count bigint, override_mode text, override_until timestamp with time zone, override_reason text, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _q text := lower(btrim(coalesce(_search, '')));
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Only platform admins can see Personal Sermon Notes users.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH people AS (
    SELECT
      u.id AS uid,
      p.full_name AS fname,
      u.email::text AS mail,
      u.created_at AS joined,
      (u.email_confirmed_at IS NOT NULL) AS confirmed,
      CASE
        WHEN s.user_id IS NULL OR s.status = 'none' THEN 'none'
        WHEN s.status = 'trialing' AND s.stripe_subscription_id IS NULL AND s.current_period_end > now() THEN 'trial'
        WHEN s.status = 'trialing' AND s.stripe_subscription_id IS NOT NULL AND s.current_period_end > now() - interval '3 days' THEN 'trial'
        WHEN s.status = 'active' AND s.current_period_end > now() - interval '3 days' THEN 'active'
        WHEN s.status IN ('past_due', 'unpaid', 'incomplete') THEN 'payment_problem'
        ELSE 'ended'
      END AS pstate,
      s.current_period_end AS period_end,
      coalesce(s.cancel_at_period_end, false) AS ending,
      (s.stripe_customer_id IS NOT NULL) AS billing,
      (SELECT array_agg(t.name ORDER BY t.name)
         FROM public.tenant_memberships m JOIN public.tenants t ON t.id = m.tenant_id
        WHERE m.user_id = u.id) AS churches,
      (SELECT count(*) FROM public.sermon_notes n WHERE n.user_id = u.id) AS notes,
      o.mode AS omode,
      o.expires_at AS ountil,
      o.reason AS oreason
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id = u.id
    LEFT JOIN public.personal_note_subscriptions s ON s.user_id = u.id
    LEFT JOIN public.personal_note_overrides o
      ON o.user_id = u.id AND (o.expires_at IS NULL OR o.expires_at > now())
    WHERE (
        u.raw_user_meta_data->>'account_type' = 'personal_notes'
        OR s.user_id IS NOT NULL
        OR o.user_id IS NOT NULL
        OR (
          NOT EXISTS (SELECT 1 FROM public.tenant_memberships m WHERE m.user_id = u.id)
          AND p.tenant_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.pending_tenant_owners po WHERE po.user_id = u.id)
        )
      )
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'super_admin')
  ),
  matched AS (
    SELECT * FROM people
    WHERE (_q = '' OR position(_q IN lower(coalesce(fname, ''))) > 0 OR position(_q IN lower(coalesce(mail, ''))) > 0)
      AND (
        coalesce(_state, 'all') = 'all'
        OR (_state = 'granted' AND omode = 'grant')
        OR (_state = 'blocked' AND omode = 'block')
        OR pstate = _state
      )
  )
  SELECT m.uid, m.fname, m.mail, m.joined, m.confirmed, m.pstate, m.period_end, m.ending, m.billing,
         coalesce(m.churches, ARRAY[]::text[]), m.notes, m.omode, m.ountil, m.oreason, count(*) OVER ()
  FROM matched m
  ORDER BY m.joined DESC, m.uid
  LIMIT least(greatest(coalesce(_limit, 25), 1), 100)
  OFFSET greatest(coalesce(_offset, 0), 0);
END;
$function$;