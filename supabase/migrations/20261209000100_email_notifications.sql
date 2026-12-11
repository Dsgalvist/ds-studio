BEGIN;
ALTER TABLE public.notification_recipients
ADD COLUMN email_sent_at timestamptz,
    ADD COLUMN email_attempts integer NOT NULL DEFAULT 0 CHECK (email_attempts >= 0),
    ADD COLUMN email_next_attempt_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN email_claimed_until timestamptz,
    ADD COLUMN email_last_error text,
    ADD COLUMN email_provider_id text,
    ADD COLUMN email_status text NOT NULL DEFAULT 'pending' CHECK (
        email_status IN (
            'pending',
            'processing',
            'sent',
            'failed',
            'skipped'
        )
    );
UPDATE public.notification_recipients
SET email_status = 'skipped';
CREATE INDEX ds_email_pending_idx ON public.notification_recipients(email_next_attempt_at, id)
WHERE email_status IN ('pending', 'processing');
CREATE FUNCTION public.ds_claim_notification_emails(p_limit integer DEFAULT 10) RETURNS TABLE(
    recipient_id uuid,
    attempt integer,
    email text,
    event_type text,
    project_id uuid
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN
UPDATE public.notification_recipients r
SET email_status = 'failed',
    email_last_error = 'Retry limit reached',
    email_claimed_until = NULL
WHERE r.email_status = 'processing'
    AND r.email_claimed_until <= now()
    AND r.email_attempts >= 5;
RETURN QUERY WITH candidates AS (
    SELECT r.id
    FROM public.notification_recipients r
        JOIN public.notifications n ON n.id = r.notification_id
        JOIN auth.users u ON u.id = r.user_id
        JOIN public.profiles p ON p.id = r.user_id
        JOIN public.project_members m ON m.project_id = n.project_id
        AND m.user_id = r.user_id
        AND m.is_active
    WHERE r.email_status IN ('pending', 'processing')
        AND r.email_next_attempt_at <= now()
        AND (
            r.email_claimed_until IS NULL
            OR r.email_claimed_until <= now()
        )
        AND r.email_attempts < 5
        AND u.email_confirmed_at IS NOT NULL
        AND u.email IS NOT NULL
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= now()
        )
        AND (
            n.event_type NOT LIKE 'time_entry.%'
            OR p.role = 'admin'
        )
    ORDER BY r.email_next_attempt_at,
        r.id
    LIMIT greatest(1, least(coalesce(p_limit, 10), 10)) FOR
    UPDATE OF r SKIP LOCKED
),
claimed AS (
    UPDATE public.notification_recipients r
    SET email_status = 'processing',
        email_attempts = r.email_attempts + 1,
        email_claimed_until = now() + interval '10 minutes'
    FROM candidates c
    WHERE r.id = c.id
    RETURNING r.*
)
SELECT c.id,
    c.email_attempts,
    u.email::text,
    n.event_type,
    n.project_id
FROM claimed c
    JOIN auth.users u ON u.id = c.user_id
    JOIN public.notifications n ON n.id = c.notification_id;
END;
$$;
CREATE FUNCTION public.ds_finish_notification_email(
    p_recipient_id uuid,
    p_attempt integer,
    p_provider_id text DEFAULT NULL,
    p_error text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN
UPDATE public.notification_recipients r
SET email_status =CASE
        WHEN p_provider_id IS NOT NULL THEN 'sent'
        WHEN r.email_attempts >= 5 THEN 'failed'
        ELSE 'pending'
    END,
    email_sent_at =CASE
        WHEN p_provider_id IS NOT NULL THEN now()
        ELSE NULL
    END,
    email_provider_id = p_provider_id,
    email_last_error = left(p_error, 200),
    email_claimed_until = NULL,
    email_next_attempt_at = now() + interval '1 minute' * power(2, r.email_attempts)
WHERE r.id = p_recipient_id
    AND r.email_attempts = p_attempt
    AND r.email_status = 'processing';
RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_claim_notification_emails(integer),
public.ds_finish_notification_email(uuid, integer, text, text)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_claim_notification_emails(integer),
    public.ds_finish_notification_email(uuid, integer, text, text) TO service_role;
COMMIT;