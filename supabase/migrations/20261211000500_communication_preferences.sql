BEGIN;
ALTER TABLE public.profiles
ADD COLUMN preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('es', 'en')),
    ADD COLUMN email_notifications_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN email_preferences jsonb NOT NULL DEFAULT '{"projects":true,"tasks":true,"deliveries":true,"meetings":true,"reminders":true,"services":true,"finance":true}'::jsonb;
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_email_preferences_valid CHECK (
        jsonb_typeof(email_preferences) = 'object'
        AND email_preferences ?& ARRAY ['projects','tasks','deliveries','meetings','reminders','services','finance']
        AND email_preferences - ARRAY ['projects','tasks','deliveries','meetings','reminders','services','finance'] = '{}'::jsonb
        AND jsonb_typeof(email_preferences->'projects') = 'boolean'
        AND jsonb_typeof(email_preferences->'tasks') = 'boolean'
        AND jsonb_typeof(email_preferences->'deliveries') = 'boolean'
        AND jsonb_typeof(email_preferences->'meetings') = 'boolean'
        AND jsonb_typeof(email_preferences->'reminders') = 'boolean'
        AND jsonb_typeof(email_preferences->'services') = 'boolean'
        AND jsonb_typeof(email_preferences->'finance') = 'boolean'
    );
CREATE FUNCTION public.ds_email_preference_allows(
    p_event text,
    p_enabled boolean,
    p_preferences jsonb
) RETURNS boolean LANGUAGE sql IMMUTABLE
SET search_path TO '' AS $$
SELECT coalesce(
        p_enabled
        AND (
            p_preferences->>CASE
                WHEN p_event = 'meeting.reminder' THEN 'reminders'
                WHEN p_event = 'project.progress_updated' THEN 'tasks'
                WHEN split_part(p_event, '.', 1) IN ('project', 'member', 'company') THEN 'projects'
                WHEN split_part(p_event, '.', 1) = 'task' THEN 'tasks'
                WHEN split_part(p_event, '.', 1) = 'delivery' THEN 'deliveries'
                WHEN split_part(p_event, '.', 1) = 'meeting' THEN 'meetings'
                WHEN split_part(p_event, '.', 1) = 'service' THEN 'services'
                WHEN split_part(p_event, '.', 1) IN ('payment', 'finance') THEN 'finance'
            END
        )::boolean,
        false
    );
$$;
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
INSERT INTO public.notification_recipients (notification_id, user_id, email_status)
SELECT p_notification_id,
    pm.user_id,
    CASE
        WHEN au.email IS NOT NULL
        AND public.ds_should_send_notification_email(
            v_notification.event_type,
            pr.role,
            v_notification.metadata
        )
        AND public.ds_email_preference_allows(
            v_notification.event_type,
            pr.email_notifications_enabled,
            pr.email_preferences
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
        pg_catalog.split_part(v_notification.event_type, '.', 1) <> 'time_entry'
        OR pr.role = 'admin'
    ) ON CONFLICT (notification_id, user_id) DO NOTHING;
GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
RETURN v_inserted_count;
END;
$function$;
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
            AND public.ds_should_send_notification_email(n.event_type, p.role, n.metadata)
            AND public.ds_email_preference_allows(
                n.event_type,
                p.email_notifications_enabled,
                p.email_preferences
            )
    );
$function$;
CREATE FUNCTION public.ds_skip_disabled_profile_emails() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN
UPDATE public.notification_recipients r
SET email_status = 'skipped',
    email_claimed_until = NULL,
    email_last_error = 'Communication preference disabled'
FROM public.notifications n
WHERE n.id = r.notification_id
    AND r.user_id = NEW.id
    AND (
        r.email_status = 'pending'
        OR (
            r.email_status = 'processing'
            AND r.email_claimed_until <= now()
        )
    )
    AND NOT public.ds_email_preference_allows(
        n.event_type,
        NEW.email_notifications_enabled,
        NEW.email_preferences
    );
RETURN NEW;
END;
$$;
CREATE TRIGGER profiles_skip_disabled_emails
AFTER
UPDATE OF email_notifications_enabled,
    email_preferences ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.ds_skip_disabled_profile_emails();
CREATE FUNCTION public.ds_notification_email_language(p_recipient_id uuid, p_attempt integer) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO '' AS $$
SELECT p.preferred_language
FROM public.notification_recipients r
    JOIN public.profiles p ON p.id = r.user_id
WHERE r.id = p_recipient_id
    AND r.email_status = 'processing'
    AND r.email_attempts = p_attempt
    AND r.email_claimed_until > now()
    AND public.ds_email_recipient_allowed(r.id);
$$;
REVOKE ALL ON FUNCTION public.ds_email_preference_allows(text, boolean, jsonb),
public.ds_skip_disabled_profile_emails(),
public.ds_notification_email_language(uuid, integer)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_notification_email_language(uuid, integer) TO service_role;
COMMIT;