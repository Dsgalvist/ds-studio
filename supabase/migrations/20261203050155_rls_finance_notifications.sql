-- ============================================================
-- D/S STUDIO
-- Migration: RLS Finance & Notifications
-- Phase: 7.3
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. ENABLE ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE public.project_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_recipients ENABLE ROW LEVEL SECURITY;
-- ============================================================
-- 02. RESET TABLE PRIVILEGES
-- ============================================================
-- Finance and notification tables are RPC-only.
-- Neither administrators nor clients receive direct access
-- through the authenticated PostgreSQL role.
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.project_services,
public.payments,
public.notifications,
public.notification_recipients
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
             FROM PUBLIC, anon, authenticated',
        v_table.column_names,
        v_table.table_name
    );
END LOOP;
END;
$$;
-- ============================================================
-- 04. PROJECT SERVICES
-- ============================================================
-- Authorized project members retrieve service information
-- through existing finance RPCs.
--
-- Service creation, modification and cancellation require
-- administrative authorization.
-- ============================================================
CREATE POLICY project_services_deny_direct_access ON public.project_services AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 05. PAYMENTS
-- ============================================================
-- Payment records are accessible exclusively through RPCs.
--
-- Private administrative notes must not be exposed to
-- client users.
--
-- Payment creation, correction and voiding remain
-- administrative operations.
-- ============================================================
CREATE POLICY payments_deny_direct_access ON public.payments AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 06. NOTIFICATIONS
-- ============================================================
-- Raw notification events are internal records.
--
-- Users retrieve authorized notifications through the
-- notification access RPCs.
--
-- Direct access must not expose event keys, raw metadata,
-- or events belonging to unauthorized projects.
-- ============================================================
CREATE POLICY notifications_deny_direct_access ON public.notifications AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 07. NOTIFICATION RECIPIENTS
-- ============================================================
-- Users may manage only their own notification read state
-- through authorized RPCs.
--
-- Recipient creation remains an internal operation.
--
-- Direct recipient inspection and modification are denied.
-- ============================================================
CREATE POLICY notification_recipients_deny_direct_access ON public.notification_recipients AS RESTRICTIVE FOR ALL TO authenticated USING (FALSE) WITH CHECK (FALSE);
-- ============================================================
-- 08. POLICY DOCUMENTATION
-- ============================================================
COMMENT ON POLICY project_services_deny_direct_access ON public.project_services IS 'Denies direct authenticated access. Project service reads and mutations remain controlled by authorized finance RPCs.';
COMMENT ON POLICY payments_deny_direct_access ON public.payments IS 'Denies direct authenticated access. Payment operations and private administrative notes remain controlled by authorized finance RPCs.';
COMMENT ON POLICY notifications_deny_direct_access ON public.notifications IS 'Denies direct authenticated access to raw notification events. User-facing notification access is controlled by authorized RPCs.';
COMMENT ON POLICY notification_recipients_deny_direct_access ON public.notification_recipients IS 'Denies direct authenticated access to recipient records. Users manage their own notification read state through authorized RPCs.';
-- ============================================================
-- 09. SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_table RECORD;
v_column RECORD;
v_role TEXT;
v_privilege TEXT;
v_rls_count INTEGER;
v_policy_count INTEGER;
v_restrictive_count INTEGER;
v_total_rls_count INTEGER;
v_total_policy_count INTEGER;
v_covered_tables INTEGER;
BEGIN -- ========================================================
-- FINANCE AND NOTIFICATION RLS COVERAGE
-- ========================================================
SELECT COUNT(*) INTO v_rls_count
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r'
    AND c.relrowsecurity = TRUE
    AND c.relname IN (
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    );
IF v_rls_count <> 4 THEN RAISE EXCEPTION 'Expected 4 finance and notification tables with RLS enabled';
END IF;
-- ========================================================
-- POLICY COUNT
-- ========================================================
SELECT COUNT(*) INTO v_policy_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND tablename IN (
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    );
IF v_policy_count <> 4 THEN RAISE EXCEPTION 'Expected 4 finance and notification policies, found %',
v_policy_count;
END IF;
SELECT COUNT(*) INTO v_restrictive_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND permissive = 'RESTRICTIVE'
    AND cmd = 'ALL'
    AND roles = ARRAY ['authenticated'::name]
    AND qual = 'false'
    AND with_check = 'false'
    AND tablename IN (
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    );
IF v_restrictive_count <> 4 THEN RAISE EXCEPTION 'Expected 4 restrictive deny-all policies';
END IF;
-- ========================================================
-- TABLE AND COLUMN PRIVILEGES
-- ========================================================
FOR v_table IN
SELECT c.oid,
    c.relname,
    c.relacl
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relname IN (
        'project_services',
        'payments',
        'notifications',
        'notification_recipients'
    ) LOOP -- No explicit PUBLIC table privileges.
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.aclexplode(v_table.relacl) AS acl
        WHERE acl.grantee = 0
    ) THEN RAISE EXCEPTION 'Unexpected PUBLIC table privilege: %',
    v_table.relname;
END IF;
FOREACH v_role IN ARRAY ARRAY [

            'anon',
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

            ] LOOP IF pg_catalog.has_table_privilege(
    v_role,
    v_table.oid,
    v_privilege
) THEN RAISE EXCEPTION 'Unexpected table privilege: %.%.%',
v_role,
v_table.relname,
v_privilege;
END IF;
END LOOP;
FOR v_column IN
SELECT a.attnum,
    a.attname,
    a.attacl
FROM pg_catalog.pg_attribute AS a
WHERE a.attrelid = v_table.oid
    AND a.attnum > 0
    AND NOT a.attisdropped LOOP -- No explicit PUBLIC column privileges.
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.aclexplode(
                v_column.attacl
            ) AS acl
        WHERE acl.grantee = 0
    ) THEN RAISE EXCEPTION 'Unexpected PUBLIC column privilege: %.%',
    v_table.relname,
    v_column.attname;
END IF;
FOREACH v_privilege IN ARRAY ARRAY [

                    'SELECT',
                    'INSERT',
                    'UPDATE',
                    'REFERENCES'

                ] LOOP IF pg_catalog.has_column_privilege(
    v_role,
    v_table.oid,
    v_column.attnum,
    v_privilege
) THEN RAISE EXCEPTION 'Unexpected column privilege: %.%.%.%',
v_role,
v_table.relname,
v_column.attname,
v_privilege;
END IF;
END LOOP;
END LOOP;
END LOOP;
END LOOP;
-- ========================================================
-- GLOBAL RLS COVERAGE
-- ========================================================
SELECT COUNT(*) INTO v_total_rls_count
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r'
    AND c.relrowsecurity = TRUE;
IF v_total_rls_count <> 13 THEN RAISE EXCEPTION 'Expected 13 public tables with RLS enabled, found %',
v_total_rls_count;
END IF;
SELECT COUNT(*) INTO v_total_policy_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public';
IF v_total_policy_count <> 14 THEN RAISE EXCEPTION 'Expected 14 public RLS policies, found %',
v_total_policy_count;
END IF;
SELECT COUNT(DISTINCT tablename) INTO v_covered_tables
FROM pg_catalog.pg_policies
WHERE schemaname = 'public';
IF v_covered_tables <> 13 THEN RAISE EXCEPTION 'Expected explicit RLS policies on all 13 tables';
END IF;
-- ========================================================
-- MIGRATION REPORT
-- ========================================================
RAISE NOTICE 'Finance and notification tables protected: %',
v_rls_count;
RAISE NOTICE 'Restrictive RPC-only policies installed: %',
v_restrictive_count;
RAISE NOTICE 'Public tables with RLS enabled: %',
v_total_rls_count;
RAISE NOTICE 'Public tables with explicit policies: %',
v_covered_tables;
RAISE NOTICE 'Total public RLS policies: %',
v_total_policy_count;
RAISE NOTICE 'Finance and notification privilege assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF RLS FINANCE & NOTIFICATIONS
-- ============================================================