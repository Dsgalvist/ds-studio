BEGIN;
CREATE OR REPLACE FUNCTION public.ds_run_notification_automation() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_reminders integer;
v_skipped integer;
v_url text;
v_secret text;
v_request bigint;
v_dispatch_error text;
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
) THEN BEGIN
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
EXCEPTION
WHEN OTHERS THEN v_request := NULL;
v_dispatch_error := 'Worker dispatch failed (SQLSTATE ' || SQLSTATE || ')';
RAISE WARNING '%',
v_dispatch_error;
END;
END IF;
RETURN jsonb_build_object(
    'reminders',
    v_reminders,
    'skipped',
    v_skipped,
    'request_id',
    v_request
) || CASE
    WHEN v_dispatch_error IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object('dispatch_error', v_dispatch_error)
END;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_run_notification_automation()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
DO $$ BEGIN IF (
    SELECT count(*)
    FROM information_schema.tables
    WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
) <> 13 THEN RAISE EXCEPTION 'Expected exactly 13 public tables';
END IF;
IF EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'ds-send-notifications'
        AND active
) THEN RAISE EXCEPTION 'Cron must remain inactive during migration';
END IF;
END;
$$;
COMMIT;