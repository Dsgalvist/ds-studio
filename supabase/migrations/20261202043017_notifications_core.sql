-- ============================================================
-- D/S STUDIO
-- Migration: Notifications Core
-- Phase: 6.1
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. VALIDATE NOTIFICATION EVENT
-- ============================================================
CREATE FUNCTION public.ds_validate_notification_event(
    p_project_id UUID,
    p_event_type TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_metadata JSONB,
    p_event_key TEXT
) RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN -- Validate project identifier.
    IF p_project_id IS NULL THEN RAISE EXCEPTION 'Notification project is required' USING ERRCODE = '22023';
END IF;
-- Validate project existence.
IF NOT EXISTS (
    SELECT 1
    FROM public.projects AS p
    WHERE p.id = p_project_id
) THEN RAISE EXCEPTION 'Notification project does not exist' USING ERRCODE = '22023';
END IF;
-- Validate event type.
-- Example: task.created
IF p_event_type IS NULL
OR pg_catalog.char_length(p_event_type) > 100
OR p_event_type !~ '^[a-z][a-z0-9_]*[.][a-z][a-z0-9_]*$' THEN RAISE EXCEPTION 'Invalid notification event type' USING ERRCODE = '22023';
END IF;
-- Validate supported entity types.
IF p_entity_type IS NULL
OR p_entity_type NOT IN (
    'company',
    'project',
    'project_member',
    'task',
    'time_entry',
    'meeting',
    'meeting_change_request',
    'delivery',
    'project_service',
    'payment',
    'profile'
) THEN RAISE EXCEPTION 'Invalid notification entity type' USING ERRCODE = '22023';
END IF;
-- Validate entity identifier.
IF p_entity_id IS NULL THEN RAISE EXCEPTION 'Notification entity identifier is required' USING ERRCODE = '22023';
END IF;
-- Validate metadata structure.
IF p_metadata IS NULL
OR pg_catalog.jsonb_typeof(p_metadata) <> 'object' THEN RAISE EXCEPTION 'Notification metadata must be a JSON object' USING ERRCODE = '22023';
END IF;
-- Limit metadata size to 8 KiB.
IF pg_catalog.octet_length(p_metadata::TEXT) > 8192 THEN RAISE EXCEPTION 'Notification metadata exceeds maximum size' USING ERRCODE = '22023';
END IF;
-- Validate event key.
IF p_event_key IS NULL
OR pg_catalog.btrim(p_event_key) = ''
OR p_event_key <> pg_catalog.btrim(p_event_key)
OR pg_catalog.char_length(p_event_key) > 255 THEN RAISE EXCEPTION 'Invalid notification event key' USING ERRCODE = '22023';
END IF;
END;
$$;
-- ============================================================
-- 02. ADD NOTIFICATION RECIPIENTS
-- ============================================================
-- Recipients must:
--   - Have an active project membership.
--   - Have an existing portal profile.
--   - Have a confirmed email address.
--   - Not be deleted or currently banned.
--
-- The actor is included when eligible.
-- ============================================================
CREATE FUNCTION public.ds_add_notification_recipients(p_notification_id UUID) RETURNS BIGINT LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_inserted_count BIGINT;
BEGIN -- Resolve the notification project.
SELECT n.project_id INTO v_project_id
FROM public.notifications AS n
WHERE n.id = p_notification_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification does not exist' USING ERRCODE = '22023';
END IF;
-- Create one recipient per eligible project member.
INSERT INTO public.notification_recipients (
        notification_id,
        user_id
    )
SELECT p_notification_id,
    pm.user_id
FROM public.project_members AS pm
    INNER JOIN public.profiles AS pr ON pr.id = pm.user_id
    INNER JOIN auth.users AS au ON au.id = pm.user_id
WHERE pm.project_id = v_project_id
    AND pm.is_active = TRUE
    AND au.email_confirmed_at IS NOT NULL
    AND au.deleted_at IS NULL
    AND (
        au.banned_until IS NULL
        OR au.banned_until <= pg_catalog.now()
    ) ON CONFLICT (
        notification_id,
        user_id
    ) DO NOTHING;
GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
RETURN v_inserted_count;
END;
$$;
-- ============================================================
-- 03. CENTRAL NOTIFICATION ENGINE
-- ============================================================
-- Creates the event and its recipients atomically.
--
-- Duplicate event keys:
--   - Same payload: return the existing notification ID.
--   - Different payload: reject the conflicting event.
--
-- Existing events do not receive new recipients on replay.
-- ============================================================
CREATE FUNCTION public.ds_emit_notification(
    p_project_id UUID,
    p_event_type TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_event_key TEXT,
    p_metadata JSONB DEFAULT '{}'::JSONB
) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_notification_id UUID;
v_actor_id UUID;
v_existing_notification public.notifications %ROWTYPE;
BEGIN -- Validate the event payload.
PERFORM public.ds_validate_notification_event(
    p_project_id,
    p_event_type,
    p_entity_type,
    p_entity_id,
    p_metadata,
    p_event_key
);
-- Resolve actor from the authenticated identity.
-- System-generated events may have a NULL actor.
v_actor_id := auth.uid();
IF v_actor_id IS NOT NULL THEN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified user required for notification actor' USING ERRCODE = '42501';
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS pr
    WHERE pr.id = v_actor_id
) THEN RAISE EXCEPTION 'Notification actor profile does not exist' USING ERRCODE = '42501';
END IF;
END IF;
-- Create the centralized event.
INSERT INTO public.notifications (
        project_id,
        actor_id,
        event_type,
        entity_type,
        entity_id,
        metadata,
        event_key
    )
VALUES (
        p_project_id,
        v_actor_id,
        p_event_type,
        p_entity_type,
        p_entity_id,
        p_metadata,
        p_event_key
    ) ON CONFLICT (event_key) DO NOTHING
RETURNING id INTO v_notification_id;
-- Handle a previously registered event.
IF v_notification_id IS NULL THEN
SELECT n.* INTO v_existing_notification
FROM public.notifications AS n
WHERE n.event_key = p_event_key;
IF NOT FOUND THEN RAISE EXCEPTION 'Concurrent notification conflict; retry transaction' USING ERRCODE = '40001';
END IF;
-- Reject event key reuse with a different payload.
IF v_existing_notification.project_id IS DISTINCT
FROM p_project_id
    OR v_existing_notification.actor_id IS DISTINCT
FROM v_actor_id
    OR v_existing_notification.event_type IS DISTINCT
FROM p_event_type
    OR v_existing_notification.entity_type IS DISTINCT
FROM p_entity_type
    OR v_existing_notification.entity_id IS DISTINCT
FROM p_entity_id
    OR v_existing_notification.metadata IS DISTINCT
FROM p_metadata THEN RAISE EXCEPTION 'Notification event key conflicts with existing event' USING ERRCODE = '23505';
END IF;
-- Return the existing event without changing recipients.
RETURN v_existing_notification.id;
END IF;
-- Create individual recipient records.
PERFORM public.ds_add_notification_recipients(v_notification_id);
RETURN v_notification_id;
END;
$$;
-- ============================================================
-- 04. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_validate_notification_event(
    UUID,
    TEXT,
    TEXT,
    UUID,
    JSONB,
    TEXT
) OWNER TO postgres;
ALTER FUNCTION public.ds_add_notification_recipients(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_emit_notification(
    UUID,
    TEXT,
    TEXT,
    UUID,
    TEXT,
    JSONB
) OWNER TO postgres;
-- ============================================================
-- 05. FUNCTION PRIVILEGES
-- ============================================================
-- All notification core functions are internal.
-- No direct frontend or service-role execution.
-- ============================================================
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_validate_notification_event(
    UUID,
    TEXT,
    TEXT,
    UUID,
    JSONB,
    TEXT
)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_add_notification_recipients(UUID)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_emit_notification(
    UUID,
    TEXT,
    TEXT,
    UUID,
    TEXT,
    JSONB
)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 06. FUNCTION DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_validate_notification_event(
    UUID,
    TEXT,
    TEXT,
    UUID,
    JSONB,
    TEXT
) IS 'Internal helper that validates notification event structure and metadata limits.';
COMMENT ON FUNCTION public.ds_add_notification_recipients(UUID) IS 'Internal helper that creates recipient records for active and verified project members.';
COMMENT ON FUNCTION public.ds_emit_notification(
    UUID,
    TEXT,
    TEXT,
    UUID,
    TEXT,
    JSONB
) IS 'Internal transactional notification engine with event-key deduplication and recipient creation.';
-- ============================================================
-- 07. SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_processed INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.oid,
    p.proname,
    p.prosecdef,
    p.proconfig,
    pg_catalog.pg_get_userbyid(p.proowner) AS owner_name
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND p.proname IN (
        'ds_validate_notification_event',
        'ds_add_notification_recipients',
        'ds_emit_notification'
    ) LOOP IF v_function.owner_name <> 'postgres'
    OR NOT v_function.prosecdef THEN RAISE EXCEPTION 'Invalid notification function security: %',
    v_function.proname;
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(
            v_function.proconfig
        ) AS cfg(setting)
    WHERE cfg.setting IN (
            'search_path=',
            'search_path=""'
        )
) THEN RAISE EXCEPTION 'Invalid notification function search_path: %',
v_function.proname;
END IF;
IF pg_catalog.has_function_privilege(
    'anon',
    v_function.oid,
    'EXECUTE'
)
OR pg_catalog.has_function_privilege(
    'authenticated',
    v_function.oid,
    'EXECUTE'
)
OR pg_catalog.has_function_privilege(
    'service_role',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected notification function privileges: %',
v_function.proname;
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
        CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(
                p.proacl,
                pg_catalog.acldefault(
                    'f',
                    p.proowner
                )
            )
        ) AS acl
    WHERE p.oid = v_function.oid
        AND acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
) THEN RAISE EXCEPTION 'PUBLIC execution remains enabled: %',
v_function.proname;
END IF;
v_processed := v_processed + 1;
END LOOP;
IF v_processed <> 3 THEN RAISE EXCEPTION 'Expected 3 notification core functions, found %',
v_processed;
END IF;
RAISE NOTICE 'Notification core security validated. Functions: %',
v_processed;
END;
$$;
COMMIT;
-- ============================================================
-- END OF NOTIFICATIONS CORE
-- ============================================================