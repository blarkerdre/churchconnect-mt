CREATE OR REPLACE FUNCTION public.admin_personal_notes_users(
  _search text DEFAULT NULL,
  _state text DEFAULT 'all',
  _limit integer DEFAULT 25,
  _offset integer DEFAULT 0
)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  email text,
  signed_up_at timestamptz,
  email_confirmed boolean,
  plan_state text,
  current_period_end timestamptz,
  cancel_at_period_end boolean,
  has_billing_account boolean,
  church_names text[],
  note_count bigint,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
        WHEN s.status = 'trialing' AND s.current_period_end > now() - interval '3 days' THEN 'trial'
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
      (SELECT count(*) FROM public.sermon_notes n WHERE n.user_id = u.id) AS notes
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id = u.id
    LEFT JOIN public.personal_note_subscriptions s ON s.user_id = u.id
    WHERE (
        u.raw_user_meta_data->>'account_type' = 'personal_notes'
        OR s.user_id IS NOT NULL
        OR (
          -- No church, and not simply waiting to confirm an email before joining one.
          NOT EXISTS (SELECT 1 FROM public.tenant_memberships m WHERE m.user_id = u.id)
          AND p.tenant_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.pending_tenant_owners o WHERE o.user_id = u.id)
        )
      )
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role = 'super_admin')
  ),
  matched AS (
    SELECT * FROM people
    WHERE (_q = '' OR position(_q IN lower(coalesce(fname, ''))) > 0 OR position(_q IN lower(coalesce(mail, ''))) > 0)
      AND (coalesce(_state, 'all') = 'all' OR pstate = _state)
  )
  SELECT m.uid, m.fname, m.mail, m.joined, m.confirmed, m.pstate, m.period_end, m.ending, m.billing,
         coalesce(m.churches, ARRAY[]::text[]), m.notes, count(*) OVER ()
  FROM matched m
  ORDER BY m.joined DESC, m.uid
  LIMIT least(greatest(coalesce(_limit, 25), 1), 100)
  OFFSET greatest(coalesce(_offset, 0), 0);
END;
$$;