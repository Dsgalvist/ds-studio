BEGIN;
CREATE FUNCTION public.ds_email_recipient_allowed(p_recipient_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT EXISTS (
        SELECT 1
        FROM public.notification_recipients r
            JOIN public.notifications n ON n.id = r.notification_id
            JOIN auth.users u ON u.id = r.user_id
            JOIN public.profiles p ON p.id = r.user_id
            JOIN public.project_members m ON m.project_id = n.project_id
            AND m.user_id = r.user_id
            AND m.is_active
        WHERE r.id = p_recipient_id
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
    );
$$;
CREATE FUNCTION public.ds_skip_ineligible_notification_emails() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE affected integer;
BEGIN
UPDATE public.notification_recipients r
SET email_status = 'skipped',
    email_claimed_until = NULL,
    email_last_error = 'Recipient no longer eligible'
WHERE (
        r.email_status = 'pending'
        OR (
            r.email_status = 'processing'
            AND r.email_claimed_until <= now()
        )
    )
    AND NOT public.ds_email_recipient_allowed(r.id);
GET DIAGNOSTICS affected = ROW_COUNT;
RETURN affected;
END;
$$;
CREATE FUNCTION public.ds_validate_notification_email(
    p_recipient_id uuid,
    p_attempt integer,
    p_email text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN PERFORM 1
FROM public.notification_recipients r
WHERE r.id = p_recipient_id
    AND r.email_status = 'processing'
    AND r.email_attempts = p_attempt
    AND r.email_claimed_until > now() FOR
UPDATE;
IF NOT FOUND THEN RETURN false;
END IF;
IF NOT public.ds_email_recipient_allowed(p_recipient_id)
OR NOT EXISTS (
    SELECT 1
    FROM public.notification_recipients r
        JOIN auth.users u ON u.id = r.user_id
    WHERE r.id = p_recipient_id
        AND u.email = p_email
) THEN
UPDATE public.notification_recipients
SET email_status = 'skipped',
    email_claimed_until = NULL,
    email_last_error = 'Recipient access or email changed'
WHERE id = p_recipient_id;
RETURN false;
END IF;
RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION public.ds_finish_notification_email(
        p_recipient_id uuid,
        p_attempt integer,
        p_provider_id text DEFAULT NULL,
        p_error text DEFAULT NULL
    ) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN
UPDATE public.notification_recipients r
SET email_status = CASE
        WHEN p_provider_id IS NOT NULL THEN 'sent'
        WHEN r.email_attempts >= 5
        OR p_error LIKE 'Permanent:%' THEN 'failed'
        ELSE 'pending'
    END,
    email_sent_at = CASE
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
REVOKE ALL ON FUNCTION public.ds_email_recipient_allowed(uuid),
public.ds_skip_ineligible_notification_emails(),
public.ds_validate_notification_email(uuid, integer, text)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
GRANT EXECUTE ON FUNCTION public.ds_skip_ineligible_notification_emails(),
    public.ds_validate_notification_email(uuid, integer, text) TO service_role;
COMMIT;