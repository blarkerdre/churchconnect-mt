DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'send-event-reminders-hourly') THEN
    PERFORM cron.unschedule('send-event-reminders-hourly');
  END IF;
END $$;

SELECT cron.schedule('send-event-reminders-hourly', '0 * * * *', $job$ select net.http_post(url := 'https://qfordhikmtgedfybktjg.supabase.co/functions/v1/send-event-reminders', headers := jsonb_build_object('Content-Type','application/json','x-job-token',(select token from public.internal_job_tokens where name = 'scheduler')), body := '{}'::jsonb); $job$);