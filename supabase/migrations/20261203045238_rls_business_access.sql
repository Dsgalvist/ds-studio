-- ============================================================
-- D/S STUDIO
-- Migration: RLS Business Access
-- Phase: 7.2
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. ENABLE ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
-- ============================================================
-- 02. RESET TABLE PRIVILEGES
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.tasks,
public.time_entries,
public.meetings,
public.meeting_change_requests,
public.deliveries
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 03. RESET COLUMN PRIVILEGES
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
    AND c.relname IN (
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries'
    )
    AND a.attnum > 0
    AND NOT a.attisdropped
GROUP BY c.relname LOOP EXECUTE pg_catalog.format(
        'REVOKE ALL PRIVILEGES (%s)
             ON TABLE public.%I
             FROM PUBLIC, anon, authenticated',
        v_table.column_names,
        v_table.table_name
    );
END LOOP;
END;
$$;
-- ============================================================
-- 04. TASKS
-- ============================================================
-- Active project members may read shared tasks.
-- All task mutations remain RPC-controlled.
-- ============================================================
GRANT SELECT ON TABLE public.tasks TO authenticated;
CREATE POLICY tasks_select_authorized ON public.tasks FOR
SELECT TO authenticated USING (
        (
            SELECT public.ds_is_verified_user()
        )
        AND public.ds_is_project_member(project_id)
    );
-- ============================================================
-- 05. TIME ENTRIES
-- ============================================================
-- RPC-only access.
--
-- Administrators retrieve authorized individual time entries
-- through existing business functions.
--
-- Clients retrieve approved aggregate project hours only.
--
-- No direct table or column privileges are granted.
-- ============================================================
CREATE POLICY time_entries_deny_direct_access ON public.time_entries AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 06. MEETINGS
-- ============================================================
-- Active project members may read shared meeting information.
--
-- Private notes are intentionally excluded from the direct
-- SELECT grant.
--
-- Meeting creation, approval, rejection, rescheduling,
-- cancellation and outcome updates remain RPC-controlled.
-- ============================================================
GRANT SELECT (
        id,
        project_id,
        title,
        description,
        scheduled_at,
        duration_minutes,
        meeting_url,
        status,
        created_by,
        responded_by,
        responded_at,
        created_at,
        updated_at
    ) ON TABLE public.meetings TO authenticated;
CREATE POLICY meetings_select_authorized ON public.meetings FOR
SELECT TO authenticated USING (
        (
            SELECT public.ds_is_verified_user()
        )
        AND public.ds_is_project_member(project_id)
    );
-- ============================================================
-- 07. MEETING CHANGE REQUESTS
-- ============================================================
-- RPC-only access.
--
-- Raw proposed_changes JSONB and request information are
-- not directly exposed.
--
-- Bilateral approval and rejection rules remain enforced
-- by existing meeting business functions.
-- ============================================================
CREATE POLICY meeting_change_requests_deny_direct_access ON public.meeting_change_requests AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 08. DELIVERIES
-- ============================================================
-- Active project members may read shared delivery records.
-- Delivery mutations remain RPC-controlled.
-- ============================================================
GRANT SELECT ON TABLE public.deliveries TO authenticated;
CREATE POLICY deliveries_select_authorized ON public.deliveries FOR
SELECT TO authenticated USING (
        (
            SELECT public.ds_is_verified_user()
        )
        AND public.ds_is_project_member(project_id)
    );
-- ============================================================
-- 09. POLICY DOCUMENTATION
-- ============================================================
COMMENT ON POLICY tasks_select_authorized ON public.tasks IS 'Allows verified active project members to read shared task records. All task mutations remain RPC-controlled.';
COMMENT ON POLICY time_entries_deny_direct_access ON public.time_entries IS 'Explicitly denies direct authenticated access. Individual time entries and aggregate hours are exposed exclusively through authorized RPCs.';
COMMENT ON POLICY meetings_select_authorized ON public.meetings IS 'Allows verified active project members to read approved meeting columns. Private notes remain RPC-controlled.';
COMMENT ON POLICY meeting_change_requests_deny_direct_access ON public.meeting_change_requests IS 'Explicitly denies direct authenticated access. Meeting change requests remain RPC-controlled.';
COMMENT ON POLICY deliveries_select_authorized ON public.deliveries IS 'Allows verified active project members to read shared delivery records. All delivery mutations remain RPC-controlled.';
-- ============================================================
-- 10. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_rls_tables INTEGER;
v_policy_count INTEGER;
v_restrictive_count INTEGER;
v_table RECORD;
v_column RECORD;
v_privilege TEXT;
v_expected_select BOOLEAN;
BEGIN -- ========================================================
-- RLS COVERAGE
-- ========================================================
SELECT COUNT(*) INTO v_rls_tables
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relname IN (
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries'
    )
    AND c.relkind = 'r'
    AND c.relrowsecurity = TRUE;
IF v_rls_tables <> 5 THEN RAISE EXCEPTION 'Expected 5 business tables with RLS enabled';
END IF;
-- ========================================================
-- POLICY COVERAGE
-- ========================================================
SELECT COUNT(*) INTO v_policy_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND tablename IN (
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries'
    );
IF v_policy_count <> 5 THEN RAISE EXCEPTION 'Expected 5 business RLS policies, found %',
v_policy_count;
END IF;
SELECT COUNT(*) INTO v_restrictive_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND permissive = 'RESTRICTIVE'
    AND tablename IN (
        'time_entries',
        'meeting_change_requests'
    );
IF v_restrictive_count <> 2 THEN RAISE EXCEPTION 'Expected 2 restrictive RPC-only policies';
END IF;
-- ========================================================
-- TABLE PRIVILEGE AUDIT
-- ========================================================
FOR v_table IN
SELECT c.oid,
    c.relname
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relname IN (
        'tasks',
        'time_entries',
        'meetings',
        'meeting_change_requests',
        'deliveries'
    ) LOOP FOREACH v_privilege IN ARRAY ARRAY [

            'SELECT',

            'INSERT',

            'UPDATE',

            'DELETE',

            'TRUNCATE',

            'REFERENCES',

            'TRIGGER'

        ] LOOP IF pg_catalog.has_table_privilege(
        'anon',
        v_table.oid,
        v_privilege
    ) THEN RAISE EXCEPTION 'Unexpected anonymous privilege: %.%',
    v_table.relname,
    v_privilege;
END IF;
IF pg_catalog.has_table_privilege(
    'authenticated',
    v_table.oid,
    v_privilege
) IS DISTINCT
FROM (
        v_privilege = 'SELECT'
        AND v_table.relname IN (
            'tasks',
            'deliveries'
        )
    ) THEN RAISE EXCEPTION 'Unexpected authenticated privilege: %.%',
    v_table.relname,
    v_privilege;
END IF;
END LOOP;
-- ====================================================
-- COLUMN PRIVILEGE AUDIT
-- ====================================================
FOR v_column IN
SELECT a.attnum,
    a.attname
FROM pg_catalog.pg_attribute AS a
WHERE a.attrelid = v_table.oid
    AND a.attnum > 0
    AND NOT a.attisdropped LOOP FOREACH v_privilege IN ARRAY ARRAY [

                'SELECT',

                'INSERT',

                'UPDATE',

                'REFERENCES'

            ] LOOP IF pg_catalog.has_column_privilege(
        'anon',
        v_table.oid,
        v_column.attnum,
        v_privilege
    ) THEN RAISE EXCEPTION 'Unexpected anonymous column privilege: %.%.%',
    v_table.relname,
    v_column.attname,
    v_privilege;
END IF;
IF v_privilege <> 'SELECT'
AND pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    v_privilege
) THEN RAISE EXCEPTION 'Unexpected authenticated column privilege: %.%.%',
v_table.relname,
v_column.attname,
v_privilege;
END IF;
END LOOP;
v_expected_select := (
    v_table.relname IN (
        'tasks',
        'deliveries'
    )
    OR (
        v_table.relname = 'meetings'
        AND v_column.attname IN (
            'id',
            'project_id',
            'title',
            'description',
            'scheduled_at',
            'duration_minutes',
            'meeting_url',
            'status',
            'created_by',
            'responded_by',
            'responded_at',
            'created_at',
            'updated_at'
        )
    )
);
IF pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    'SELECT'
) IS DISTINCT
FROM v_expected_select THEN RAISE EXCEPTION 'Unexpected column SELECT configuration: %.%',
    v_table.relname,
    v_column.attname;
END IF;
END LOOP;
END LOOP;
RAISE NOTICE 'Business RLS tables protected: %',
v_rls_tables;
RAISE NOTICE 'Business RLS policies installed: %',
v_policy_count;
RAISE NOTICE 'Restrictive RPC-only policies installed: %',
v_restrictive_count;
RAISE NOTICE 'Business table and column privilege assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF RLS BUSINESS ACCESS
-- ============================================================