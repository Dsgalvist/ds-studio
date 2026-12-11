BEGIN;
CREATE OR REPLACE FUNCTION public.ds_run_notification_automation() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_reminders integer;
v_skipped integer;
v_url text;
v_secret text;
v_request bigint;
BEGIN IF NOT pg_catalog.pg_try_advisory_xact_lock(20261211, 1000) THEN RETURN jsonb_build_object('busy', true);
END IF;
v_reminders := public.ds_generate_meeting_reminders();
v_skipped := public.ds_skip_ineligible_notification_emails();
IF EXISTS (
    SELECT 1
    FROM public.notification_recipients r
    WHERE r.email_status IN ('pending', 'processing')
        AND r.email_next_attempt_at <= now()
        AND (
            r.email_claimed_until IS NULL
            OR r.email_claimed_until <= now()
        )
) THEN
SELECT decrypted_secret INTO STRICT v_url
FROM vault.decrypted_secrets
WHERE name = 'ds_email_worker_url';
SELECT decrypted_secret INTO STRICT v_secret
FROM vault.decrypted_secrets
WHERE name = 'ds_email_worker_secret';
IF nullif(btrim(v_url), '') IS NULL
OR nullif(btrim(v_secret), '') IS NULL THEN RAISE EXCEPTION 'Notification worker configuration missing';
END IF;
v_request := net.http_post(
    url := v_url,
    headers := jsonb_build_object(
        'Content-Type',
        'application/json',
        'Authorization',
        'Bearer ' || v_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
);
END IF;
RETURN jsonb_build_object(
    'reminders',
    v_reminders,
    'skipped',
    v_skipped,
    'request_id',
    v_request
);
END;
$$;
REVOKE ALL ON FUNCTION public.ds_run_notification_automation()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
DO $$
DECLARE v_job bigint;
BEGIN
SELECT jobid INTO STRICT v_job
FROM cron.job
WHERE jobname = 'ds-send-notifications'
    AND username = current_user;
PERFORM cron.alter_job(
    job_id := v_job,
    schedule := '* * * * *',
    command := 'SELECT public.ds_run_notification_automation();',
    active := false
);
IF (
    SELECT count(*)
    FROM information_schema.tables
    WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
) <> 13 THEN RAISE EXCEPTION 'Expected exactly 13 public tables';
END IF;
END;
$$;
COMMIT;