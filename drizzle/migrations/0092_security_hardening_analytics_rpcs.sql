REVOKE ALL ON FUNCTION public.purge_old_analytics_page_views() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_old_analytics_page_views() TO service_role;

REVOKE ALL ON FUNCTION public.traffic_live_days(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.traffic_live_days(timestamp with time zone, timestamp with time zone) TO service_role;