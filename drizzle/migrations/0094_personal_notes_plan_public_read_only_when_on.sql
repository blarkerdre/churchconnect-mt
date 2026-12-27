DROP POLICY IF EXISTS "Anyone can read the personal notes plan" ON public.personal_notes_plan;

CREATE POLICY "Visitors read the personal notes plan while it is on"
  ON public.personal_notes_plan FOR SELECT TO anon
  USING (is_enabled);

CREATE POLICY "Signed-in people read the plan while on, platform admins always"
  ON public.personal_notes_plan FOR SELECT TO authenticated
  USING (is_enabled OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));

REVOKE SELECT ON public.personal_notes_plan FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, is_enabled, amount_minor, currency, billing_interval, trial_days)
  ON public.personal_notes_plan TO anon, authenticated;