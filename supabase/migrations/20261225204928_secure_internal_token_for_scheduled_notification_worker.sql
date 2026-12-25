CREATE TABLE IF NOT EXISTS private.yobbuko_notification_worker_secret (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  secret_hash bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.yobbuko_notification_worker_secret ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.yobbuko_notification_worker_secret FROM PUBLIC, anon, authenticated, service_role;

DO $$
DECLARE
  v_token text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM private.yobbuko_notification_worker_secret WHERE singleton = true) THEN
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    PERFORM vault.create_secret(
      v_token,
      'yobbuko_notification_worker_token',
      'Internal token for the scheduled YOBBUKO delivery notification worker',
      NULL
    );
    INSERT INTO private.yobbuko_notification_worker_secret(singleton, secret_hash)
    VALUES (true, extensions.digest(v_token, 'sha256'));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_yobbuko_notification_worker_token(p_token text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_token IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM private.yobbuko_notification_worker_secret s
       WHERE s.singleton = true
         AND s.secret_hash = extensions.digest(p_token, 'sha256')
     );
$$;
REVOKE ALL ON FUNCTION public.verify_yobbuko_notification_worker_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_yobbuko_notification_worker_token(text) TO service_role;
