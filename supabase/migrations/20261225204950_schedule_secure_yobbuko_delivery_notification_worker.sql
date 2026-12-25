SELECT cron.schedule(
  'yobbuko-notification-worker',
  '* * * * *',
  $job$
    SELECT net.http_post(
      url := 'https://ykzaibnvikdmmjjbcopu.supabase.co/functions/v1/yobbuko-notification-worker',
      body := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-yobbuko-worker-token',
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'yobbuko_notification_worker_token')
      ),
      timeout_milliseconds := 60000
    );
  $job$
);
