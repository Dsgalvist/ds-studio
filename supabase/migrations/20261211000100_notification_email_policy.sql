BEGIN;
-- ============================================================
-- D/S STUDIO
-- Notification and email policy
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_should_send_notification_email(
        p_event_type text,
        p_role public.studio_role,
        p_metadata jsonb
    ) RETURNS boolean LANGUAGE sql IMMUTABLE
SET search_path TO '' AS $function$
SELECT COALESCE(
        CASE
            WHEN p_role NOT IN ('admin', 'client') THEN false -- Events enabled for both roles.
            WHEN p_event_type IN (
                'project.created',
                'project.completed',
                'member.invited',
                'member.assigned',
                'delivery.created',
                'meeting.created',
                'meeting.confirmed',
                'meeting.rejected',
                'meeting.rescheduled',
                'meeting.cancelled',
                'meeting.change_rejected',
                'meeting.reminder',
                'meeting.completed',
                'payment.recorded',
                'finance.fully_paid',
                'finance.credit_generated'
            ) THEN true -- Project status changes.
            WHEN p_event_type = 'project.status_changed' THEN CASE
                WHEN p_metadata->>'new_status' = 'completed' THEN true
                ELSE p_role = 'client'
            END -- Client-only emails.
            WHEN p_event_type IN (
                'project.progress_updated',
                'delivery.updated',
                'delivery.rescheduled'
            ) THEN p_role = 'client' -- Administrator-only emails.
            WHEN p_event_type IN (
                'task.assigned',
                'task.reassigned',
                'delivery.approved',
                'delivery.rejected',
                'meeting.reschedule_requested'
            ) THEN p_role = 'admin' -- Additional services only.
            WHEN p_event_type = 'service.created' THEN p_metadata->>'type' = 'additional' -- Everything else is portal-only.
            ELSE false
        END,
        false
    );
$function$;
REVOKE ALL ON FUNCTION public.ds_should_send_notification_email(text, public.studio_role, jsonb)
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- RECIPIENT GENERATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_add_notification_recipients(p_notification_id uuid) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_notification public.notifications %ROWTYPE;
v_inserted_count bigint;
BEGIN
SELECT n.* INTO v_notification
FROM public.notifications AS n
WHERE n.id = p_notification_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification does not exist' USING ERRCODE = '22023';
END IF;
INSERT INTO public.notification_recipients (
        notification_id,
        user_id,
        email_status
    )
SELECT p_notification_id,
    pm.user_id,
    CASE
        WHEN au.email IS NOT NULL
        AND public.ds_should_send_notification_email(
            v_notification.event_type,
            pr.role,
            v_notification.metadata
        ) THEN 'pending'
        ELSE 'skipped'
    END
FROM public.project_members AS pm
    INNER JOIN public.profiles AS pr ON pr.id = pm.user_id
    INNER JOIN auth.users AS au ON au.id = pm.user_id
WHERE pm.project_id = v_notification.project_id
    AND pm.is_active = true -- Exclude the actor.
    AND pm.user_id IS DISTINCT
FROM v_notification.actor_id -- Account eligibility.
    AND au.email_confirmed_at IS NOT NULL
    AND au.deleted_at IS NULL
    AND (
        au.banned_until IS NULL
        OR au.banned_until <= pg_catalog.now()
    ) -- Preserve existing time-entry privacy.
    AND (
        pg_catalog.split_part(
            v_notification.event_type,
            '.',
            1
        ) <> 'time_entry'
        OR pr.role = 'admin'
    ) ON CONFLICT (
        notification_id,
        user_id
    ) DO NOTHING;
GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
RETURN v_inserted_count;
END;
$function$;
-- ============================================================
-- REVALIDATE EMAIL ELIGIBILITY BEFORE SENDING
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_email_recipient_allowed(p_recipient_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO '' AS $function$
SELECT EXISTS (
        SELECT 1
        FROM public.notification_recipients AS r
            INNER JOIN public.notifications AS n ON n.id = r.notification_id
            INNER JOIN auth.users AS u ON u.id = r.user_id
            INNER JOIN public.profiles AS p ON p.id = r.user_id
            INNER JOIN public.project_members AS m ON m.project_id = n.project_id
            AND m.user_id = r.user_id
            AND m.is_active = true
        WHERE r.id = p_recipient_id
            AND r.user_id IS DISTINCT
        FROM n.actor_id
            AND u.email_confirmed_at IS NOT NULL
            AND u.email IS NOT NULL
            AND u.deleted_at IS NULL
            AND (
                u.banned_until IS NULL
                OR u.banned_until <= pg_catalog.now()
            )
            AND public.ds_should_send_notification_email(
                n.event_type,
                p.role,
                n.metadata
            )
    );
$function$;
-- ============================================================
-- CLAIM ONLY ELIGIBLE EMAILS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_claim_notification_emails(p_limit integer DEFAULT 10) RETURNS TABLE (
        recipient_id uuid,
        attempt integer,
        email text,
        event_type text,
        project_id uuid
    ) LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN
UPDATE public.notification_recipients AS r
SET email_status = 'failed',
    email_last_error = 'Retry limit reached',
    email_claimed_until = NULL
WHERE r.email_status = 'processing'
    AND r.email_claimed_until <= pg_catalog.now()
    AND r.email_attempts >= 5;
RETURN QUERY WITH candidates AS (
    SELECT r.id
    FROM public.notification_recipients AS r
    WHERE r.email_status IN (
            'pending',
            'processing'
        )
        AND r.email_next_attempt_at <= pg_catalog.now()
        AND (
            r.email_claimed_until IS NULL
            OR r.email_claimed_until <= pg_catalog.now()
        )
        AND r.email_attempts < 5
        AND public.ds_email_recipient_allowed(r.id)
    ORDER BY r.email_next_attempt_at,
        r.id
    LIMIT greatest(
            1, least(coalesce(p_limit, 10), 10)
        ) FOR
    UPDATE OF r SKIP LOCKED
),
claimed AS (
    UPDATE public.notification_recipients AS r
    SET email_status = 'processing',
        email_attempts = r.email_attempts + 1,
        email_claimed_until = pg_catalog.now() + interval '10 minutes'
    FROM candidates AS c
    WHERE r.id = c.id
    RETURNING r.*
)
SELECT c.id,
    c.email_attempts,
    u.email::text,
    n.event_type,
    n.project_id
FROM claimed AS c
    INNER JOIN auth.users AS u ON u.id = c.user_id
    INNER JOIN public.notifications AS n ON n.id = c.notification_id;
END;
$function$;
-- ============================================================
-- INTERNAL FUNCTION PERMISSIONS
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_add_notification_recipients(uuid)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_email_recipient_allowed(uuid)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_claim_notification_emails(integer)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_email_recipient_allowed(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ds_claim_notification_emails(integer) TO service_role;
-- ============================================================
-- HISTORICAL DEVELOPMENT EMAILS
-- Preserve notifications and read/unread history.
-- ============================================================
UPDATE public.notification_recipients
SET email_status = 'skipped',
    email_claimed_until = NULL,
    email_last_error = 'Historical development notification'
WHERE email_status IN ('pending', 'processing');
COMMIT;