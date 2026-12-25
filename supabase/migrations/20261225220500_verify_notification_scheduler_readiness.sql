-- Report notification scheduler readiness from the actual pg_cron job, not an
-- environment flag that can be true while the job is missing or disabled.
CREATE OR REPLACE FUNCTION public.yobbuko_notification_scheduler_ready()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT count(*) = 1
  FROM cron.job
  WHERE jobname = 'yobbuko-notification-worker'
    AND active = true
    AND schedule = '* * * * *'
    AND command LIKE '%/functions/v1/yobbuko-notification-worker%'
    AND command LIKE '%yobbuko_notification_worker_token%';
$function$;

REVOKE ALL ON FUNCTION public.yobbuko_notification_scheduler_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.yobbuko_notification_scheduler_ready() TO service_role;
