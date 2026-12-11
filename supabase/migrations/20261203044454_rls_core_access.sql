-- ============================================================
-- D/S STUDIO
-- Migration: RLS Core Access
-- Phase: 7.1
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. ENABLE ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
-- ============================================================
-- 02. RESET DIRECT TABLE PRIVILEGES
-- ============================================================
-- Administrative operations remain RPC-controlled.
-- Existing service_role privileges are reviewed in Phase 7.4.
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.profiles,
public.companies,
public.projects,
public.project_members
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 03. RESET COLUMN-LEVEL PRIVILEGES
-- ============================================================
-- Table-level REVOKE does not necessarily remove existing
-- column-level grants.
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
        'profiles',
        'companies',
        'projects',
        'project_members'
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
-- 04. PROFILES
-- ============================================================
-- Users may read their own profile.
-- Users may update approved personal fields only.
-- Identity, role and timestamps remain protected.
-- ============================================================
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (
        full_name,
        phone,
        avatar_url,
        address,
        city
    ) ON TABLE public.profiles TO authenticated;
CREATE POLICY profiles_select_own ON public.profiles FOR
SELECT TO authenticated USING (
        id = (
            SELECT auth.uid()
        )
        AND (
            SELECT public.ds_is_verified_user()
        )
    );
CREATE POLICY profiles_update_own ON public.profiles FOR
UPDATE TO authenticated USING (
        id = (
            SELECT auth.uid()
        )
        AND (
            SELECT public.ds_is_verified_user()
        )
    ) WITH CHECK (
        id = (
            SELECT auth.uid()
        )
        AND (
            SELECT public.ds_is_verified_user()
        )
    );
-- ============================================================
-- 05. COMPANIES
-- ============================================================
-- A company is visible only when the user has an active
-- membership in at least one of its projects.
-- ============================================================
GRANT SELECT ON TABLE public.companies TO authenticated;
CREATE POLICY companies_select_authorized ON public.companies FOR
SELECT TO authenticated USING (
        (
            SELECT public.ds_is_verified_user()
        )
        AND public.ds_can_view_company(id)
    );
-- ============================================================
-- 06. PROJECTS
-- ============================================================
-- Both admins and clients require active project membership.
-- The global admin role does not bypass project isolation.
-- ============================================================
GRANT SELECT ON TABLE public.projects TO authenticated;
CREATE POLICY projects_select_authorized ON public.projects FOR
SELECT TO authenticated USING (
        (
            SELECT public.ds_is_verified_user()
        )
        AND public.ds_is_project_member(id)
    );
-- ============================================================
-- 07. PROJECT MEMBERS
-- ============================================================
-- Direct access exposes only the current user's active
-- membership and only approved columns.
--
-- The complete authorized project directory remains
-- available through existing business RPCs.
-- ============================================================
GRANT SELECT (
        id,
        project_id,
        user_id,
        is_active,
        created_at,
        updated_at
    ) ON TABLE public.project_members TO authenticated;
CREATE POLICY project_members_select_own ON public.project_members FOR
SELECT TO authenticated USING (
        user_id = (
            SELECT auth.uid()
        )
        AND is_active = TRUE
        AND (
            SELECT public.ds_is_verified_user()
        )
    );
-- ============================================================
-- 08. POLICY DOCUMENTATION
-- ============================================================
COMMENT ON POLICY profiles_select_own ON public.profiles IS 'Allows verified authenticated users to read their own profile.';
COMMENT ON POLICY profiles_update_own ON public.profiles IS 'Allows verified authenticated users to update their own profile, subject to column-level grants and identity protection triggers.';
COMMENT ON POLICY companies_select_authorized ON public.companies IS 'Allows company visibility through active membership in at least one associated project.';
COMMENT ON POLICY projects_select_authorized ON public.projects IS 'Allows project visibility only through active verified project membership.';
COMMENT ON POLICY project_members_select_own ON public.project_members IS 'Allows direct access to the current user active membership only. Shared member directories remain RPC-controlled.';
-- ============================================================
-- 09. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_rls_tables INTEGER;
v_policy_count INTEGER;
v_table RECORD;
v_column RECORD;
v_privilege TEXT;
BEGIN -- ========================================================
-- RLS ENABLED
-- ========================================================
SELECT COUNT(*) INTO v_rls_tables
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relname IN (
        'profiles',
        'companies',
        'projects',
        'project_members'
    )
    AND c.relkind = 'r'
    AND c.relrowsecurity = TRUE;
IF v_rls_tables <> 4 THEN RAISE EXCEPTION 'Expected 4 core tables with RLS enabled';
END IF;
-- ========================================================
-- POLICY COUNT
-- ========================================================
SELECT COUNT(*) INTO v_policy_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
    AND tablename IN (
        'profiles',
        'companies',
        'projects',
        'project_members'
    );
IF v_policy_count <> 5 THEN RAISE EXCEPTION 'Expected 5 core RLS policies, found %',
v_policy_count;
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
        'profiles',
        'companies',
        'projects',
        'project_members'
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
IF v_privilege <> 'SELECT'
AND pg_catalog.has_table_privilege(
    'authenticated',
    v_table.oid,
    v_privilege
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
END LOOP;
IF pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    'INSERT'
)
OR pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    'REFERENCES'
) THEN RAISE EXCEPTION 'Unexpected authenticated column privilege: %.%',
v_table.relname,
v_column.attname;
END IF;
IF pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    'UPDATE'
) IS DISTINCT
FROM (
        v_table.relname = 'profiles'
        AND v_column.attname IN (
            'full_name',
            'phone',
            'avatar_url',
            'address',
            'city'
        )
    ) THEN RAISE EXCEPTION 'Unexpected column update configuration: %.%',
    v_table.relname,
    v_column.attname;
END IF;
IF pg_catalog.has_column_privilege(
    'authenticated',
    v_table.oid,
    v_column.attnum,
    'SELECT'
) IS DISTINCT
FROM (
        v_table.relname <> 'project_members'
        OR v_column.attname IN (
            'id',
            'project_id',
            'user_id',
            'is_active',
            'created_at',
            'updated_at'
        )
    ) THEN RAISE EXCEPTION 'Unexpected column select configuration: %.%',
    v_table.relname,
    v_column.attname;
END IF;
END LOOP;
END LOOP;
RAISE NOTICE 'Core RLS tables protected: %',
v_rls_tables;
RAISE NOTICE 'Core RLS policies installed: %',
v_policy_count;
RAISE NOTICE 'Core table and column privilege assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF RLS CORE ACCESS
-- ============================================================