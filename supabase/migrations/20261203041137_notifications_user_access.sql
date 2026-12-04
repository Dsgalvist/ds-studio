-- ============================================================
-- D/S STUDIO
-- Migration: Notifications User Access
-- Phase: 6.5
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL NOTIFICATION QUERY
-- ============================================================
-- Shared implementation for global and project notifications.
--
-- Security:
--   - Verified authenticated user.
--   - Active project membership.
--   - Recipient ownership.
--   - No internal event_key exposure.
--
-- Pagination:
--   - created_at DESC, id DESC
--   - Composite cursor.
--   - Maximum page size: 100.
-- ============================================================
CREATE FUNCTION public.ds_query_user_notifications(
    p_project_id UUID,
    p_unread_only BOOLEAN,
    p_limit INTEGER,
    p_before_created_at TIMESTAMPTZ,
    p_before_id UUID
) RETURNS TABLE (
    notification_id UUID,
    recipient_id UUID,
    project_id UUID,
    project_name TEXT,
    company_name TEXT,
    actor_id UUID,
    actor_name TEXT,
    event_type TEXT,
    entity_type TEXT,
    entity_id UUID,
    metadata JSONB,
    created_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    is_read BOOLEAN
) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
BEGIN -- ========================================================
-- AUTHENTICATION
-- ========================================================
IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
-- ========================================================
-- PROJECT ACCESS
-- ========================================================
IF p_project_id IS NOT NULL
AND NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Project access required' USING ERRCODE = '42501';
END IF;
-- ========================================================
-- FILTER VALIDATION
-- ========================================================
IF p_unread_only IS NULL THEN RAISE EXCEPTION 'Unread filter cannot be null' USING ERRCODE = '22023';
END IF;
IF p_limit IS NULL
OR p_limit < 1
OR p_limit > 100 THEN RAISE EXCEPTION 'Notification limit must be between 1 and 100' USING ERRCODE = '22023';
END IF;
-- ========================================================
-- CURSOR VALIDATION
-- ========================================================
IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN RAISE EXCEPTION 'Both notification cursor values are required' USING ERRCODE = '22023';
END IF;
IF p_before_created_at IS NOT NULL
AND NOT pg_catalog.isfinite(p_before_created_at) THEN RAISE EXCEPTION 'Invalid notification cursor timestamp' USING ERRCODE = '22023';
END IF;
-- ========================================================
-- AUTHORIZED NOTIFICATIONS
-- ========================================================
RETURN QUERY
SELECT n.id,
    nr.id,
    n.project_id,
    p.name,
    c.name,
    CASE
        WHEN actor_membership.user_id IS NOT NULL THEN n.actor_id
        ELSE NULL
    END,
    CASE
        WHEN actor_membership.user_id IS NOT NULL THEN actor.full_name
        ELSE NULL
    END,
    n.event_type,
    n.entity_type,
    n.entity_id,
    n.metadata,
    n.created_at,
    nr.read_at,
    nr.read_at IS NOT NULL
FROM public.notification_recipients AS nr
    INNER JOIN public.notifications AS n ON n.id = nr.notification_id
    INNER JOIN public.projects AS p ON p.id = n.project_id
    INNER JOIN public.companies AS c ON c.id = p.company_id
    INNER JOIN public.project_members AS membership ON membership.project_id = n.project_id
    AND membership.user_id = v_user_id
    AND membership.is_active = TRUE
    LEFT JOIN public.profiles AS actor ON actor.id = n.actor_id
    LEFT JOIN public.project_members AS actor_membership ON actor_membership.project_id = n.project_id
    AND actor_membership.user_id = n.actor_id
    AND actor_membership.is_active = TRUE
WHERE nr.user_id = v_user_id
    AND (
        p_project_id IS NULL
        OR n.project_id = p_project_id
    )
    AND (
        NOT p_unread_only
        OR nr.read_at IS NULL
    )
    AND (
        p_before_created_at IS NULL
        OR (
            n.created_at,
            n.id
        ) < (
            p_before_created_at,
            p_before_id
        )
    )
ORDER BY n.created_at DESC,
    n.id DESC
LIMIT p_limit;
END;
$$;
-- ============================================================
-- 02. GET MY NOTIFICATIONS
-- ============================================================
CREATE FUNCTION public.ds_get_my_notifications(
    p_unread_only BOOLEAN DEFAULT FALSE,
    p_limit INTEGER DEFAULT 25,
    p_before_created_at TIMESTAMPTZ DEFAULT NULL,
    p_before_id UUID DEFAULT NULL
) RETURNS TABLE (
    notification_id UUID,
    recipient_id UUID,
    project_id UUID,
    project_name TEXT,
    company_name TEXT,
    actor_id UUID,
    actor_name TEXT,
    event_type TEXT,
    entity_type TEXT,
    entity_id UUID,
    metadata JSONB,
    created_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    is_read BOOLEAN
) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT *
FROM public.ds_query_user_notifications(
        NULL::UUID,
        p_unread_only,
        p_limit,
        p_before_created_at,
        p_before_id
    );
$$;
-- ============================================================
-- 03. GET PROJECT NOTIFICATIONS
-- ============================================================
CREATE FUNCTION public.ds_get_project_notifications(
    p_project_id UUID,
    p_unread_only BOOLEAN DEFAULT FALSE,
    p_limit INTEGER DEFAULT 25,
    p_before_created_at TIMESTAMPTZ DEFAULT NULL,
    p_before_id UUID DEFAULT NULL
) RETURNS TABLE (
    notification_id UUID,
    recipient_id UUID,
    project_id UUID,
    project_name TEXT,
    company_name TEXT,
    actor_id UUID,
    actor_name TEXT,
    event_type TEXT,
    entity_type TEXT,
    entity_id UUID,
    metadata JSONB,
    created_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    is_read BOOLEAN
) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF p_project_id IS NULL THEN RAISE EXCEPTION 'Project ID is required' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT *
FROM public.ds_query_user_notifications(
        p_project_id,
        p_unread_only,
        p_limit,
        p_before_created_at,
        p_before_id
    );
END;
$$;
-- ============================================================
-- 04. GET UNREAD NOTIFICATION COUNT
-- ============================================================
-- NULL project ID: global unread count.
-- Project ID: unread count for one authorized project.
-- ============================================================
CREATE FUNCTION public.ds_get_unread_notification_count(p_project_id UUID DEFAULT NULL) RETURNS BIGINT LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
v_total BIGINT;
BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
IF p_project_id IS NOT NULL
AND NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Project access required' USING ERRCODE = '42501';
END IF;
SELECT COUNT(*) INTO v_total
FROM public.notification_recipients AS nr
    INNER JOIN public.notifications AS n ON n.id = nr.notification_id
    INNER JOIN public.project_members AS pm ON pm.project_id = n.project_id
    AND pm.user_id = v_user_id
    AND pm.is_active = TRUE
WHERE nr.user_id = v_user_id
    AND nr.read_at IS NULL
    AND (
        p_project_id IS NULL
        OR n.project_id = p_project_id
    );
RETURN v_total;
END;
$$;
-- ============================================================
-- 05. MARK NOTIFICATION AS READ
-- ============================================================
-- Uses notification ID, not another user's recipient ID.
-- Repeated calls preserve the original read timestamp.
-- ============================================================
CREATE FUNCTION public.ds_mark_notification_read(p_notification_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
v_project_id UUID;
v_recipient_id UUID;
BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
-- ========================================================
-- RECIPIENT OWNERSHIP
-- ========================================================
SELECT n.project_id INTO v_project_id
FROM public.notifications AS n
    INNER JOIN public.notification_recipients AS nr ON nr.notification_id = n.id
WHERE n.id = p_notification_id
    AND nr.user_id = v_user_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
-- Serialize with project membership operations.
PERFORM public.ds_lock_project_for_member(v_project_id);
UPDATE public.notification_recipients AS nr
SET read_at = COALESCE(
        nr.read_at,
        pg_catalog.clock_timestamp()
    )
WHERE nr.notification_id = p_notification_id
    AND nr.user_id = v_user_id
RETURNING nr.id INTO v_recipient_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN p_notification_id;
END;
$$;
-- ============================================================
-- 06. MARK NOTIFICATION AS UNREAD
-- ============================================================
CREATE FUNCTION public.ds_mark_notification_unread(p_notification_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
v_project_id UUID;
v_recipient_id UUID;
BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
SELECT n.project_id INTO v_project_id
FROM public.notifications AS n
    INNER JOIN public.notification_recipients AS nr ON nr.notification_id = n.id
WHERE n.id = p_notification_id
    AND nr.user_id = v_user_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_project_for_member(v_project_id);
UPDATE public.notification_recipients AS nr
SET read_at = NULL
WHERE nr.notification_id = p_notification_id
    AND nr.user_id = v_user_id
RETURNING nr.id INTO v_recipient_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN p_notification_id;
END;
$$;
-- ============================================================
-- 07. MARK ALL NOTIFICATIONS AS READ
-- ============================================================
-- NULL project ID: all authorized projects.
-- Project ID: one authorized project.
--
-- Returns the number of unread recipient rows updated.
-- ============================================================
CREATE FUNCTION public.ds_mark_all_notifications_read(p_project_id UUID DEFAULT NULL) RETURNS BIGINT LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
v_current_project_id UUID;
v_updated BIGINT := 0;
v_project_ids UUID [] := ARRAY []::UUID [];
BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
-- ========================================================
-- PROJECT-SPECIFIC ACCESS
-- ========================================================
IF p_project_id IS NOT NULL THEN PERFORM public.ds_lock_project_for_member(p_project_id);
v_project_ids := ARRAY [p_project_id];
ELSE -- ====================================================
-- GLOBAL ACCESS
-- ====================================================
-- Lock relevant projects in deterministic order.
-- Recheck membership after acquiring each lock.
-- ====================================================
FOR v_current_project_id IN
SELECT p.id
FROM public.projects AS p
    INNER JOIN public.project_members AS pm ON pm.project_id = p.id
    AND pm.user_id = v_user_id
    AND pm.is_active = TRUE
WHERE EXISTS (
        SELECT 1
        FROM public.notifications AS n
            INNER JOIN public.notification_recipients AS nr ON nr.notification_id = n.id
        WHERE n.project_id = p.id
            AND nr.user_id = v_user_id
            AND nr.read_at IS NULL
    )
ORDER BY p.id FOR
UPDATE OF p LOOP IF public.ds_is_project_member(
        v_current_project_id
    ) THEN v_project_ids := pg_catalog.array_append(
        v_project_ids,
        v_current_project_id
    );
END IF;
END LOOP;
END IF;
-- ========================================================
-- UPDATE PERSONAL UNREAD NOTIFICATIONS
-- ========================================================
UPDATE public.notification_recipients AS nr
SET read_at = pg_catalog.clock_timestamp()
FROM public.notifications AS n
WHERE n.id = nr.notification_id
    AND nr.user_id = v_user_id
    AND nr.read_at IS NULL
    AND n.project_id = ANY(v_project_ids)
    AND public.ds_is_project_member(n.project_id);
GET DIAGNOSTICS v_updated = ROW_COUNT;
RETURN v_updated;
END;
$$;
-- ============================================================
-- 08. FUNCTION OWNERSHIP AND PRIVILEGES
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_count INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.oid,
    p.proname,
    pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND p.proname IN (
        'ds_query_user_notifications',
        'ds_get_my_notifications',
        'ds_get_project_notifications',
        'ds_get_unread_notification_count',
        'ds_mark_notification_read',
        'ds_mark_notification_unread',
        'ds_mark_all_notifications_read'
    ) LOOP EXECUTE pg_catalog.format(
        'ALTER FUNCTION public.%I(%s) OWNER TO postgres',
        v_function.proname,
        v_function.arguments
    );
EXECUTE pg_catalog.format(
    'REVOKE ALL PRIVILEGES ON FUNCTION public.%I(%s)
             FROM PUBLIC, anon, authenticated, service_role',
    v_function.proname,
    v_function.arguments
);
IF v_function.proname <> 'ds_query_user_notifications' THEN EXECUTE pg_catalog.format(
    'GRANT EXECUTE ON FUNCTION public.%I(%s)
                 TO authenticated',
    v_function.proname,
    v_function.arguments
);
END IF;
v_count := v_count + 1;
END LOOP;
IF v_count <> 7 THEN RAISE EXCEPTION 'Expected 7 notification access functions, found %',
v_count;
END IF;
END;
$$;
-- ============================================================
-- 09. FUNCTION DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_query_user_notifications(
    UUID,
    BOOLEAN,
    INTEGER,
    TIMESTAMPTZ,
    UUID
) IS 'Internal recipient-scoped notification query with active membership validation and composite cursor pagination.';
COMMENT ON FUNCTION public.ds_get_my_notifications(BOOLEAN, INTEGER, TIMESTAMPTZ, UUID) IS 'Returns personal notifications across currently authorized projects.';
COMMENT ON FUNCTION public.ds_get_project_notifications(
    UUID,
    BOOLEAN,
    INTEGER,
    TIMESTAMPTZ,
    UUID
) IS 'Returns personal notifications for one currently authorized project.';
COMMENT ON FUNCTION public.ds_get_unread_notification_count(UUID) IS 'Counts personal unread notifications globally or within one authorized project.';
COMMENT ON FUNCTION public.ds_mark_notification_read(UUID) IS 'Marks the current user recipient record as read while preserving an existing read timestamp.';
COMMENT ON FUNCTION public.ds_mark_notification_unread(UUID) IS 'Marks the current user recipient record as unread.';
COMMENT ON FUNCTION public.ds_mark_all_notifications_read(UUID) IS 'Marks authorized personal unread notifications as read and returns the number of updated recipient records.';
-- ============================================================
-- 10. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_unsafe_functions INTEGER;
v_access_functions INTEGER;
v_authenticated_functions INTEGER;
v_total_ds_functions INTEGER;
BEGIN -- ========================================================
-- GLOBAL SECURITY AUDIT
-- ========================================================
SELECT COUNT(*) INTO v_unsafe_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND pg_catalog.left(p.proname, 3) = 'ds_'
    AND (
        NOT p.prosecdef
        OR pg_catalog.pg_get_userbyid(p.proowner) <> 'postgres'
        OR pg_catalog.has_function_privilege(
            'anon',
            p.oid,
            'EXECUTE'
        )
        OR pg_catalog.has_function_privilege(
            'service_role',
            p.oid,
            'EXECUTE'
        )
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.unnest(p.proconfig) AS cfg(setting)
            WHERE cfg.setting IN (
                    'search_path=',
                    'search_path=""'
                )
        )
        OR EXISTS (
            SELECT 1
            FROM pg_catalog.aclexplode(
                    COALESCE(
                        p.proacl,
                        pg_catalog.acldefault(
                            'f',
                            p.proowner
                        )
                    )
                ) AS acl
            WHERE acl.grantee = 0
                AND acl.privilege_type = 'EXECUTE'
        )
    );
IF v_unsafe_functions > 0 THEN RAISE EXCEPTION 'Notification access security audit failed: %',
v_unsafe_functions;
END IF;
-- ========================================================
-- NOTIFICATION ACCESS FUNCTION AUDIT
-- ========================================================
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE pg_catalog.has_function_privilege(
                'authenticated',
                p.oid,
                'EXECUTE'
            )
    ) INTO v_access_functions,
    v_authenticated_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND p.proname IN (
        'ds_query_user_notifications',
        'ds_get_my_notifications',
        'ds_get_project_notifications',
        'ds_get_unread_notification_count',
        'ds_mark_notification_read',
        'ds_mark_notification_unread',
        'ds_mark_all_notifications_read'
    );
IF v_access_functions <> 7
OR v_authenticated_functions <> 6 THEN RAISE EXCEPTION 'Unexpected notification access privileges';
END IF;
IF pg_catalog.has_function_privilege(
    'authenticated',
    'public.ds_query_user_notifications(uuid,boolean,integer,timestamptz,uuid)'::pg_catalog.regprocedure,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Internal notification query must not be exposed';
END IF;
SELECT COUNT(*) INTO v_total_ds_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND pg_catalog.left(p.proname, 3) = 'ds_';
RAISE NOTICE 'Notification access functions installed: %',
v_access_functions;
RAISE NOTICE 'Notification access RPCs authorized: %',
v_authenticated_functions;
RAISE NOTICE 'Total DS functions: %',
v_total_ds_functions;
RAISE NOTICE 'Notification access security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF NOTIFICATIONS USER ACCESS
-- ============================================================