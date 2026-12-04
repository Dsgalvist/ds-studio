-- ============================================================
-- D/S STUDIO
-- Migration: RLS Security Hardening
-- Phase: 7.4
-- Architecture: ERD v2.1
-- ============================================================
BEGIN;
-- ============================================================
-- 01. NOTIFICATION RECIPIENT PRIVACY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_add_notification_recipients(p_notification_id UUID) RETURNS BIGINT LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_project_id UUID;
v_event_type TEXT;
v_inserted_count BIGINT;
BEGIN
SELECT n.project_id,
    n.event_type INTO v_project_id,
    v_event_type
FROM public.notifications AS n
WHERE n.id = p_notification_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification does not exist' USING ERRCODE = '22023';
END IF;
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
    )
    AND (
        pg_catalog.split_part(v_event_type, '.', 1) <> 'time_entry'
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
-- 02. AUTHORIZED NOTIFICATION QUERIES
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_query_user_notifications(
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
SET search_path = '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_is_admin BOOLEAN;
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
v_is_admin := public.ds_is_admin() IS TRUE;
IF p_project_id IS NOT NULL
AND public.ds_is_project_member(p_project_id) IS NOT TRUE THEN RAISE EXCEPTION 'Project access required' USING ERRCODE = '42501';
END IF;
IF p_unread_only IS NULL THEN RAISE EXCEPTION 'Unread filter cannot be null' USING ERRCODE = '22023';
END IF;
IF p_limit IS NULL
OR p_limit < 1
OR p_limit > 100 THEN RAISE EXCEPTION 'Notification limit must be between 1 and 100' USING ERRCODE = '22023';
END IF;
IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN RAISE EXCEPTION 'Both notification cursor values are required' USING ERRCODE = '22023';
END IF;
IF p_before_created_at IS NOT NULL
AND NOT pg_catalog.isfinite(p_before_created_at) THEN RAISE EXCEPTION 'Invalid notification cursor timestamp' USING ERRCODE = '22023';
END IF;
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
        v_is_admin
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    )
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
        OR (n.created_at, n.id) < (p_before_created_at, p_before_id)
    )
ORDER BY n.created_at DESC,
    n.id DESC
LIMIT p_limit;
END;
$function$;
-- ============================================================
-- 03. AUTHORIZED UNREAD NOTIFICATION COUNT
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_unread_notification_count(p_project_id UUID DEFAULT NULL) RETURNS BIGINT LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_is_admin BOOLEAN;
v_total BIGINT;
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
v_is_admin := public.ds_is_admin() IS TRUE;
IF p_project_id IS NOT NULL
AND public.ds_is_project_member(p_project_id) IS NOT TRUE THEN RAISE EXCEPTION 'Project access required' USING ERRCODE = '42501';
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
        v_is_admin
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    )
    AND (
        p_project_id IS NULL
        OR n.project_id = p_project_id
    );
RETURN v_total;
END;
$function$;
-- ============================================================
-- 04. MARK INDIVIDUAL NOTIFICATION AS READ
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_mark_notification_read(p_notification_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_project_id UUID;
v_recipient_id UUID;
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
SELECT n.project_id INTO v_project_id
FROM public.notifications AS n
    INNER JOIN public.notification_recipients AS nr ON nr.notification_id = n.id
WHERE n.id = p_notification_id
    AND nr.user_id = v_user_id
    AND public.ds_is_project_member(n.project_id)
    AND (
        public.ds_is_admin()
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    );
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
BEGIN PERFORM public.ds_lock_project_for_member(v_project_id);
EXCEPTION
WHEN insufficient_privilege THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END;
UPDATE public.notification_recipients AS nr
SET read_at = COALESCE(
        nr.read_at,
        GREATEST(
            pg_catalog.clock_timestamp(),
            nr.created_at
        )
    )
FROM public.notifications AS n
WHERE n.id = nr.notification_id
    AND n.id = p_notification_id
    AND n.project_id = v_project_id
    AND nr.user_id = v_user_id
    AND public.ds_is_project_member(n.project_id)
    AND (
        public.ds_is_admin()
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    )
RETURNING nr.id INTO v_recipient_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN p_notification_id;
END;
$function$;
-- ============================================================
-- 05. MARK INDIVIDUAL NOTIFICATION AS UNREAD
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_mark_notification_unread(p_notification_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_project_id UUID;
v_recipient_id UUID;
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
SELECT n.project_id INTO v_project_id
FROM public.notifications AS n
    INNER JOIN public.notification_recipients AS nr ON nr.notification_id = n.id
WHERE n.id = p_notification_id
    AND nr.user_id = v_user_id
    AND public.ds_is_project_member(n.project_id)
    AND (
        public.ds_is_admin()
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    );
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
BEGIN PERFORM public.ds_lock_project_for_member(v_project_id);
EXCEPTION
WHEN insufficient_privilege THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END;
UPDATE public.notification_recipients AS nr
SET read_at = NULL
FROM public.notifications AS n
WHERE n.id = nr.notification_id
    AND n.id = p_notification_id
    AND n.project_id = v_project_id
    AND nr.user_id = v_user_id
    AND public.ds_is_project_member(n.project_id)
    AND (
        public.ds_is_admin()
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    )
RETURNING nr.id INTO v_recipient_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN p_notification_id;
END;
$function$;
-- ============================================================
-- 06. MARK ALL AUTHORIZED NOTIFICATIONS AS READ
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_mark_all_notifications_read(p_project_id UUID DEFAULT NULL) RETURNS BIGINT LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_current_project_id UUID;
v_updated BIGINT := 0;
v_project_ids UUID [] := ARRAY []::UUID [];
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
IF p_project_id IS NOT NULL THEN PERFORM public.ds_lock_project_for_member(p_project_id);
v_project_ids := ARRAY [p_project_id];
ELSE FOR v_current_project_id IN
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
            AND (
                public.ds_is_admin()
                OR pg_catalog.split_part(
                    n.event_type,
                    '.',
                    1
                ) <> 'time_entry'
            )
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
UPDATE public.notification_recipients AS nr
SET read_at = GREATEST(
        pg_catalog.clock_timestamp(),
        nr.created_at
    )
FROM public.notifications AS n
WHERE n.id = nr.notification_id
    AND nr.user_id = v_user_id
    AND nr.read_at IS NULL
    AND n.project_id = ANY(v_project_ids)
    AND public.ds_is_project_member(n.project_id)
    AND (
        public.ds_is_admin()
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    );
GET DIAGNOSTICS v_updated = ROW_COUNT;
RETURN v_updated;
END;
$function$;
-- ============================================================
-- 07. RESTORE EXACT FUNCTION PRIVILEGES
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_count INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.proname,
    pg_catalog.pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND p.proname IN (
        'ds_add_notification_recipients',
        'ds_query_user_notifications',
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
    'REVOKE ALL PRIVILEGES
             ON FUNCTION public.%I(%s)
             FROM PUBLIC, anon, authenticated, service_role',
    v_function.proname,
    v_function.arguments
);
IF v_function.proname NOT IN (
    'ds_add_notification_recipients',
    'ds_query_user_notifications'
) THEN EXECUTE pg_catalog.format(
    'GRANT EXECUTE
                 ON FUNCTION public.%I(%s)
                 TO authenticated',
    v_function.proname,
    v_function.arguments
);
END IF;
v_count := v_count + 1;
END LOOP;
IF v_count <> 6 THEN RAISE EXCEPTION 'Expected 6 hardened notification functions, found %',
v_count;
END IF;
RAISE NOTICE 'Notification functions hardened: %',
v_count;
END;
$$;
-- ============================================================
-- 08. REMOVE SERVICE ROLE DIRECT BUSINESS TABLE ACCESS
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.profiles,
public.companies,
public.projects,
public.project_members,
public.tasks,
public.time_entries,
public.meetings,
public.meeting_change_requests,
public.deliveries,
public.project_services,
public.payments,
public.notifications,
public.notification_recipients
FROM service_role;
-- ============================================================
-- 09. REMOVE RESIDUAL COLUMN PRIVILEGES
-- ============================================================
DO $$
DECLARE v_table RECORD;
BEGIN FOR v_table IN
SELECT c.relname AS table_name,
    pg_catalog.string_agg(
        pg_catalog.quote_ident(a.attname),
        ', '
        ORDER BY a.attnum
    ) AS column_names
FROM pg_catalog.pg_class AS c
    INNER JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r'
    AND c.relname IN (
        'profiles',
        'companies',
        'projects',
        'project_members',
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries',
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    )
    AND a.attnum > 0
    AND NOT a.attisdropped
GROUP BY c.relname LOOP EXECUTE pg_catalog.format(
        'REVOKE ALL PRIVILEGES (%s)
             ON TABLE public.%I
             FROM PUBLIC, anon, service_role',
        v_table.column_names,
        v_table.table_name
    );
END LOOP;
END;
$$;
-- ============================================================
-- 10. REMOVE PUBLIC AND ANONYMOUS TABLE PRIVILEGES
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.profiles,
public.companies,
public.projects,
public.project_members,
public.tasks,
public.time_entries,
public.meetings,
public.meeting_change_requests,
public.deliveries,
public.project_services,
public.payments,
public.notifications,
public.notification_recipients
FROM PUBLIC,
    anon;
-- ============================================================
-- 11. GLOBAL TABLE SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_table RECORD;
v_column RECORD;
v_role TEXT;
v_privilege TEXT;
v_expected BOOLEAN;
v_actual BOOLEAN;
v_count INTEGER := 0;
BEGIN FOR v_table IN
SELECT c.oid,
    c.relname,
    c.relacl,
    c.relrowsecurity,
    c.relowner
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r'
    AND c.relname IN (
        'profiles',
        'companies',
        'projects',
        'project_members',
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries',
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    ) LOOP v_count := v_count + 1;
IF NOT v_table.relrowsecurity THEN RAISE EXCEPTION 'RLS disabled on %',
v_table.relname;
END IF;
IF pg_catalog.pg_get_userbyid(v_table.relowner) <> 'postgres' THEN RAISE EXCEPTION 'Unexpected table owner: %',
v_table.relname;
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(v_table.relacl) AS acl
    WHERE acl.grantee = 0
) THEN RAISE EXCEPTION 'Unexpected PUBLIC table privileges: %',
v_table.relname;
END IF;
FOREACH v_role IN ARRAY ARRAY [
            'anon',
            'service_role',
            'authenticated'
        ] LOOP FOREACH v_privilege IN ARRAY ARRAY [
                'SELECT',
                'INSERT',
                'UPDATE',
                'DELETE',
                'TRUNCATE',
                'REFERENCES',
                'TRIGGER',
                'MAINTAIN'
            ] LOOP v_expected := (
    v_role = 'authenticated'
    AND v_privilege = 'SELECT'
    AND v_table.relname IN (
        'profiles',
        'companies',
        'projects',
        'tasks',
        'deliveries'
    )
);
v_actual := pg_catalog.has_table_privilege(
    v_role,
    v_table.oid,
    v_privilege
);
IF v_actual IS DISTINCT
FROM v_expected THEN RAISE EXCEPTION 'Unexpected table ACL: role=%, table=%, privilege=%, expected=%, actual=%',
    v_role,
    v_table.relname,
    v_privilege,
    v_expected,
    v_actual;
END IF;
END LOOP;
-- ================================================
-- COLUMN PRIVILEGES
-- ================================================
FOR v_column IN
SELECT a.attnum,
    a.attname,
    a.attacl
FROM pg_catalog.pg_attribute AS a
WHERE a.attrelid = v_table.oid
    AND a.attnum > 0
    AND NOT a.attisdropped LOOP IF EXISTS (
        SELECT 1
        FROM pg_catalog.aclexplode(
                v_column.attacl
            ) AS acl
        WHERE acl.grantee = 0
    ) THEN RAISE EXCEPTION 'Unexpected PUBLIC column ACL: %.%',
    v_table.relname,
    v_column.attname;
END IF;
FOREACH v_privilege IN ARRAY ARRAY [
                    'SELECT',
                    'INSERT',
                    'UPDATE',
                    'REFERENCES'
                ] LOOP v_expected := FALSE;
IF v_role = 'authenticated' THEN IF v_privilege = 'SELECT' THEN v_expected := (
    v_table.relname IN (
        'profiles',
        'companies',
        'projects',
        'tasks',
        'deliveries'
    )
    OR (
        v_table.relname = 'project_members'
        AND v_column.attname IN (
            'id',
            'project_id',
            'user_id',
            'is_active',
            'created_at',
            'updated_at'
        )
    )
    OR (
        v_table.relname = 'meetings'
        AND v_column.attname <> 'notes'
    )
);
ELSIF v_privilege = 'UPDATE' THEN v_expected := (
    v_table.relname = 'profiles'
    AND v_column.attname IN (
        'full_name',
        'phone',
        'avatar_url',
        'address',
        'city'
    )
);
END IF;
END IF;
v_actual := pg_catalog.has_column_privilege(
    v_role,
    v_table.oid,
    v_column.attnum,
    v_privilege
);
IF v_actual IS DISTINCT
FROM v_expected THEN RAISE EXCEPTION 'Unexpected column ACL: role=%, table=%, column=%, privilege=%, expected=%, actual=%',
    v_role,
    v_table.relname,
    v_column.attname,
    v_privilege,
    v_expected,
    v_actual;
END IF;
END LOOP;
END LOOP;
END LOOP;
END LOOP;
IF v_count <> 13 THEN RAISE EXCEPTION 'Expected 13 audited business tables, found %',
v_count;
END IF;
RAISE NOTICE 'Business table and column ACL assertions passed: % tables',
v_count;
END;
$$;
-- ============================================================
-- 12. GLOBAL FUNCTION SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_total INTEGER := 0;
v_authenticated INTEGER := 0;
v_internal INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.oid,
    p.proname,
    p.prosecdef,
    p.proowner,
    p.proconfig,
    p.proacl
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND pg_catalog.left(p.proname, 3) = 'ds_' LOOP v_total := v_total + 1;
IF NOT v_function.prosecdef THEN RAISE EXCEPTION 'Function is not SECURITY DEFINER: %',
v_function.proname;
END IF;
IF pg_catalog.pg_get_userbyid(v_function.proowner) <> 'postgres' THEN RAISE EXCEPTION 'Unexpected function owner: %',
v_function.proname;
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(
            v_function.proconfig
        ) AS cfg(setting)
    WHERE cfg.setting IN (
            'search_path=""',
            'search_path='
        )
) THEN RAISE EXCEPTION 'Unsafe function search_path: %',
v_function.proname;
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(
            COALESCE(
                v_function.proacl,
                pg_catalog.acldefault(
                    'f',
                    v_function.proowner
                )
            )
        ) AS acl
    WHERE acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected PUBLIC EXECUTE: %',
v_function.proname;
END IF;
IF pg_catalog.has_function_privilege(
    'anon',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected anonymous EXECUTE: %',
v_function.proname;
END IF;
IF pg_catalog.has_function_privilege(
    'service_role',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected service_role EXECUTE: %',
v_function.proname;
END IF;
IF pg_catalog.has_function_privilege(
    'authenticated',
    v_function.oid,
    'EXECUTE'
) THEN v_authenticated := v_authenticated + 1;
ELSE v_internal := v_internal + 1;
END IF;
END LOOP;
IF v_total <> 111
OR v_authenticated <> 78
OR v_internal <> 33 THEN RAISE EXCEPTION 'Unexpected function security totals: total=%, authenticated=%, internal=%',
v_total,
v_authenticated,
v_internal;
END IF;
RAISE NOTICE 'SECURITY DEFINER functions audited: %',
v_total;
RAISE NOTICE 'Authenticated functions: %',
v_authenticated;
RAISE NOTICE 'Internal functions: %',
v_internal;
END;
$$;
-- ============================================================
-- 13. GLOBAL RLS POLICY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_tables INTEGER;
v_rls INTEGER;
v_policies INTEGER;
v_covered INTEGER;
v_restrictive INTEGER;
BEGIN
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE c.relrowsecurity
    ) INTO v_tables,
    v_rls
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r';
SELECT COUNT(*),
    COUNT(DISTINCT tablename) INTO v_policies,
    v_covered
FROM pg_catalog.pg_policies
WHERE schemaname = 'public';
SELECT COUNT(*) INTO v_restrictive
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND permissive = 'RESTRICTIVE'
    AND cmd = 'ALL'
    AND roles = ARRAY ['authenticated'::name]
    AND qual = 'false'
    AND with_check = 'false'
    AND tablename IN (
        'time_entries',
        'meeting_change_requests',
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    );
IF v_tables <> 13
OR v_rls <> 13
OR v_policies <> 14
OR v_covered <> 13
OR v_restrictive <> 6 THEN RAISE EXCEPTION 'Unexpected RLS architecture: tables=%, enabled=%, policies=%, covered=%, restrictive=%',
v_tables,
v_rls,
v_policies,
v_covered,
v_restrictive;
END IF;
RAISE NOTICE 'Public business tables: %',
v_tables;
RAISE NOTICE 'Tables with RLS enabled: %',
v_rls;
RAISE NOTICE 'Tables with explicit policies: %',
v_covered;
RAISE NOTICE 'Total RLS policies: %',
v_policies;
RAISE NOTICE 'Restrictive RPC-only policies: %',
v_restrictive;
END;
$$;
-- ============================================================
-- 14. SECURITY DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_add_notification_recipients(UUID) IS 'Internal notification recipient generator. Time tracking events are restricted to eligible administrative project members.';
COMMENT ON FUNCTION public.ds_query_user_notifications(
    UUID,
    BOOLEAN,
    INTEGER,
    TIMESTAMPTZ,
    UUID
) IS 'Internal authorized notification query. Private time tracking events are visible only to administrators with active project membership.';
COMMENT ON FUNCTION public.ds_get_unread_notification_count(UUID) IS 'Counts personal unread notifications for authorized projects while excluding private time tracking events for clients.';
COMMENT ON FUNCTION public.ds_mark_notification_read(UUID) IS 'Marks an authorized personal notification as read. Preserves existing timestamps and prevents read_at from preceding created_at.';
COMMENT ON FUNCTION public.ds_mark_notification_unread(UUID) IS 'Marks an authorized personal notification as unread without exposing inaccessible notification records.';
COMMENT ON FUNCTION public.ds_mark_all_notifications_read(UUID) IS 'Marks authorized personal notifications as read with deterministic project locking and private event filtering.';
-- ============================================================
-- 15. FINAL MIGRATION REPORT
-- ============================================================
DO $$ BEGIN RAISE NOTICE 'Time tracking notification privacy hardened.';
RAISE NOTICE 'Notification read timestamp consistency hardened.';
RAISE NOTICE 'Individual notification authorization errors normalized.';
RAISE NOTICE 'Service role direct business table access revoked.';
RAISE NOTICE 'Phase 7.4 structural security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF RLS SECURITY HARDENING
-- ============================================================