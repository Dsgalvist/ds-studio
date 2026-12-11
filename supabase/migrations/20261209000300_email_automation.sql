BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
SELECT cron.schedule(
        'ds-send-notifications',
        '* * * * *',
        $job$
        SELECT net.http_post(
                url := (
                    SELECT decrypted_secret
                    FROM vault.decrypted_secrets
                    WHERE name = 'ds_email_worker_url'
                ),
                headers := jsonb_build_object(
                    'Content-Type',
                    'application/json',
                    'Authorization',
                    'Bearer ' || (
                        SELECT decrypted_secret
                        FROM vault.decrypted_secrets
                        WHERE name = 'ds_email_worker_secret'
                    )
                ),
                body := '{}'::jsonb,
                timeout_milliseconds := 120000
            )
        WHERE EXISTS (
                SELECT 1
                FROM public.notification_recipients
                WHERE email_status IN ('pending', 'processing')
                    AND email_next_attempt_at <= now()
                    AND (
                        email_claimed_until IS NULL
                        OR email_claimed_until <= now()
                    )
            )
            AND EXISTS (
                SELECT 1
                FROM vault.secrets
                WHERE name = 'ds_email_worker_url'
            )
            AND EXISTS (
                SELECT 1
                FROM vault.secrets
                WHERE name = 'ds_email_worker_secret'
            );
$job$
);
COMMIT;