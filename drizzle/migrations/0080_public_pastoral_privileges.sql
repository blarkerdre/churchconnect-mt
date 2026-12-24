REVOKE ALL ON public.pastoral_booking_checks,public.pastoral_public_reminders FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.pastoral_public_appointments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pastoral_public_appointments TO authenticated;
GRANT ALL ON public.pastoral_booking_checks,public.pastoral_public_reminders,public.pastoral_public_appointments TO service_role;