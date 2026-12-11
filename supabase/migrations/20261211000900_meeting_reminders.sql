BEGIN;
-- Revision changes only on initial confirmation or approved rescheduling.
CREATE OR REPLACE FUNCTION public.ds_meeting_reminder_revision(p_meeting_id uuid) RETURNS TABLE(revision text, effective_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT coalesce(r.id::text, 'initial'),
    coalesce(r.reviewed_at, m.responded_at)
FROM public.meetings m
    LEFT JOIN LATERAL (
        SELECT x.id,
            x.reviewed_at
        FROM public.meeting_change_requests x
        WHERE x.meeting_id = m.id
            AND x.status = 'approved'
            AND x.proposed_changes->>'action' = 'reschedule'
        ORDER BY x.reviewed_at DESC NULLS LAST,
            x.id DESC
        LIMIT 1
    ) r ON true
WHERE m.id = p_meeting_id;
$$;
CREATE OR REPLACE FUNCTION public.ds_meeting_reminder_current(p_meeting_id uuid, p_metadata jsonb) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT EXISTS (
        SELECT 1
        FROM public.meetings m
            CROSS JOIN LATERAL public.ds_meeting_reminder_revision(m.id) v
        WHERE m.id = p_meeting_id
            AND m.status = 'confirmed'
            AND m.scheduled_at > now()
            AND p_metadata->>'revision' = v.revision
            AND p_metadata->>'scheduled_at' = to_char(
                m.scheduled_at AT TIME ZONE 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
            )
            AND CASE
                p_metadata->>'reminder_minutes'
                WHEN '1440' THEN now() >= m.scheduled_at - interval '24 hours'
                AND now() < m.scheduled_at - interval '24 hours' + interval '5 minutes'
                WHEN '60' THEN now() >= m.scheduled_at - interval '1 hour'
                AND now() < m.scheduled_at - interval '1 hour' + interval '5 minutes'
                ELSE false
            END
    );
$$;
CREATE OR REPLACE FUNCTION public.ds_generate_meeting_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_now timestamptz := clock_timestamp();
m public.meetings %ROWTYPE;
v_revision text;
v_effective timestamptz;
v_minutes integer;
v_due timestamptz;
v_id uuid;
v_key text;
v_metadata jsonb;
v_count integer := 0;
BEGIN FOR m IN
SELECT x.*
FROM public.meetings x
WHERE x.status = 'confirmed'
    AND (
        (
            x.scheduled_at > v_now + interval '24 hours' - interval '2 minutes'
            AND x.scheduled_at <= v_now + interval '24 hours'
        )
        OR (
            x.scheduled_at > v_now + interval '1 hour' - interval '2 minutes'
            AND x.scheduled_at <= v_now + interval '1 hour'
        )
    )
ORDER BY x.id FOR
UPDATE OF x SKIP LOCKED LOOP
SELECT revision,
    effective_at INTO v_revision,
    v_effective
FROM public.ds_meeting_reminder_revision(m.id);
FOREACH v_minutes IN ARRAY ARRAY [1440,60] LOOP v_due := m.scheduled_at - make_interval(mins => v_minutes);
IF v_effective IS NULL
OR v_effective > v_due
OR v_now < v_due
OR v_now >= v_due + interval '2 minutes' THEN CONTINUE;
END IF;
v_key := 'meeting.reminder:' || m.id::text || ':' || v_revision || ':' || v_minutes::text;
v_metadata := jsonb_build_object(
    'title',
    m.title,
    'scheduled_at',
    to_char(
        m.scheduled_at AT TIME ZONE 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
    ),
    'duration_minutes',
    m.duration_minutes,
    'meeting_mode',
    m.meeting_mode,
    'meeting_location',
    m.meeting_location,
    'meeting_url',
    m.meeting_url,
    'reminder_minutes',
    v_minutes,
    'revision',
    v_revision
);
PERFORM public.ds_validate_notification_event(
    m.project_id,
    'meeting.reminder',
    'meeting',
    m.id,
    v_metadata,
    v_key
);
INSERT INTO public.notifications(
        project_id,
        actor_id,
        event_type,
        entity_type,
        entity_id,
        metadata,
        event_key
    )
VALUES(
        m.project_id,
        NULL,
        'meeting.reminder',
        'meeting',
        m.id,
        v_metadata,
        v_key
    ) ON CONFLICT(event_key) DO NOTHING
RETURNING id INTO v_id;
IF v_id IS NOT NULL THEN PERFORM public.ds_add_notification_recipients(v_id);
v_count := v_count + 1;
END IF;
END LOOP;
END LOOP;
RETURN v_count;
END;
$$;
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
            AND (
                n.event_type <> 'meeting.reminder'
                OR public.ds_meeting_reminder_current(n.entity_id, n.metadata)
            )
            AND public.ds_should_send_notification_email(n.event_type, p.role, n.metadata)
            AND public.ds_email_preference_allows(
                n.event_type,
                p.email_notifications_enabled,
                p.email_preferences
            )
    );
$function$;
REVOKE ALL ON FUNCTION public.ds_meeting_reminder_revision(uuid),
public.ds_meeting_reminder_current(uuid, jsonb),
public.ds_generate_meeting_reminders()
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_generate_meeting_reminders() TO service_role;
COMMIT;