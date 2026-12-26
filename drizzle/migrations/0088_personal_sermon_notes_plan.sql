CREATE TABLE public.personal_notes_plan (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  is_enabled boolean NOT NULL DEFAULT false,
  amount_minor integer NOT NULL DEFAULT 299 CHECK (amount_minor BETWEEN 100 AND 100000),
  currency text NOT NULL DEFAULT 'gbp' CHECK (currency IN ('gbp','usd','eur')),
  billing_interval text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month','year')),
  trial_days integer NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 60),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT ON public.personal_notes_plan TO anon, authenticated;
GRANT UPDATE ON public.personal_notes_plan TO authenticated;
GRANT ALL ON public.personal_notes_plan TO service_role;
ALTER TABLE public.personal_notes_plan ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read the personal notes plan" ON public.personal_notes_plan
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Platform admins change the personal notes plan" ON public.personal_notes_plan
  FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'super_admin'::app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'super_admin'::app_role)));

CREATE OR REPLACE FUNCTION public.personal_notes_plan_stamp() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.id := true;
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END $$;
CREATE TRIGGER personal_notes_plan_stamp BEFORE UPDATE ON public.personal_notes_plan
  FOR EACH ROW EXECUTE FUNCTION public.personal_notes_plan_stamp();

INSERT INTO public.personal_notes_plan (id) VALUES (true);

CREATE TABLE public.personal_note_subscriptions (
  user_id uuid PRIMARY KEY,
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text,
  status text NOT NULL DEFAULT 'none',
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.personal_note_subscriptions TO authenticated;
GRANT ALL ON public.personal_note_subscriptions TO service_role;
ALTER TABLE public.personal_note_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People see their own personal notes plan" ON public.personal_note_subscriptions
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.can_write_sermon_notes() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.tenant_memberships m WHERE m.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.personal_note_subscriptions s
      WHERE s.user_id = auth.uid()
        AND s.status IN ('active','trialing')
        AND s.current_period_end > now() - interval '3 days'
    )
  )
$$;
REVOKE ALL ON FUNCTION public.can_write_sermon_notes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_write_sermon_notes() TO authenticated, service_role;

CREATE POLICY "Writing notes needs a church or a personal plan (new)" ON public.sermon_notes
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((select public.can_write_sermon_notes()));
CREATE POLICY "Writing notes needs a church or a personal plan (edit)" ON public.sermon_notes
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((select public.can_write_sermon_notes())) WITH CHECK ((select public.can_write_sermon_notes()));
CREATE POLICY "Folders need a church or a personal plan (new)" ON public.sermon_note_folders
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((select public.can_write_sermon_notes()));
CREATE POLICY "Folders need a church or a personal plan (edit)" ON public.sermon_note_folders
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((select public.can_write_sermon_notes())) WITH CHECK ((select public.can_write_sermon_notes()));

ALTER TABLE public.sermon_note_folders ALTER COLUMN tenant_id DROP NOT NULL;
CREATE UNIQUE INDEX sermon_note_folders_personal_name_key
  ON public.sermon_note_folders (user_id, name) WHERE tenant_id IS NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _tenant_id uuid; _inv_tenant_id uuid; _inv_id uuid; _inv_role text; _slug text; _prov text;
  _confirmed boolean := NEW.email_confirmed_at IS NOT NULL;
BEGIN
  DELETE FROM public.tenant_owner_provisioning
   WHERE lower(email) = lower(NEW.email) AND expires_at > now()
   RETURNING email INTO _prov;
  IF _prov IS NOT NULL THEN
    INSERT INTO public.profiles (user_id, full_name, email, tenant_id)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email, NULL)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
  END IF;

  _slug := NEW.raw_user_meta_data->>'tenant_slug';
  IF _slug IS NOT NULL AND _slug != '' THEN
    SELECT id INTO _tenant_id FROM public.tenants WHERE slug = _slug AND is_archived IS NOT TRUE LIMIT 1;
  END IF;

  SELECT ti.tenant_id, ti.id, ti.role INTO _inv_tenant_id, _inv_id, _inv_role
  FROM public.tenant_invitations ti
  WHERE lower(ti.email) = lower(NEW.email) AND ti.status = 'pending'
    AND (ti.expires_at IS NULL OR ti.expires_at > now())
    AND (_tenant_id IS NULL OR ti.tenant_id = _tenant_id)
  ORDER BY ti.created_at DESC LIMIT 1;
  IF _inv_tenant_id IS NOT NULL THEN _tenant_id := _inv_tenant_id; END IF;

  IF _tenant_id IS NULL THEN
    -- Personal Sermon Notes: an account with no church, only while the plan is on sale.
    IF NEW.raw_user_meta_data->>'account_type' = 'personal_notes'
       AND EXISTS (SELECT 1 FROM public.personal_notes_plan WHERE is_enabled) THEN
      INSERT INTO public.profiles (user_id, full_name, email, tenant_id)
      VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email, NULL)
      ON CONFLICT (user_id) DO NOTHING;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'No tenant could be resolved for this signup. Please use your church-specific registration link.';
  END IF;

  -- Remember which church they signed up for.
  INSERT INTO public.profiles (user_id, full_name, email, tenant_id)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email, _tenant_id)
  ON CONFLICT (user_id) DO UPDATE
    SET email = EXCLUDED.email, full_name = EXCLUDED.full_name,
        tenant_id = COALESCE(profiles.tenant_id, EXCLUDED.tenant_id);

  -- Until the mailbox is proven, the account joins no church at all.
  -- handle_user_email_confirmed() adds the membership on confirmation.
  IF NOT _confirmed THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.tenant_memberships (user_id, tenant_id, role)
  VALUES (NEW.id, _tenant_id, COALESCE(_inv_role, 'member')::tenant_role)
  ON CONFLICT (user_id, tenant_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role, tenant_id)
  VALUES (NEW.id, 'member', _tenant_id)
  ON CONFLICT (user_id, role, tenant_id) DO NOTHING;

  IF _inv_id IS NOT NULL THEN
    UPDATE public.tenant_invitations SET status = 'accepted', accepted_at = now() WHERE id = _inv_id;
  END IF;

  UPDATE public.members SET user_id = NEW.id
  WHERE id = (
    SELECT id FROM public.members
    WHERE lower(email) = lower(NEW.email) AND tenant_id = _tenant_id AND user_id IS NULL
    ORDER BY created_at DESC LIMIT 1
  )
  AND NOT EXISTS (SELECT 1 FROM public.members WHERE user_id = NEW.id AND tenant_id = _tenant_id);

  RETURN NEW;
END;
$function$;