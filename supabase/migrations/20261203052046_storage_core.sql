-- ============================================================
-- D/S STUDIO
-- Migration: Storage Core
-- Phase: 8.1
-- Architecture: ERD v2.1
-- ============================================================
BEGIN;
-- ============================================================
-- 01. HARDEN FUTURE PUBLIC TABLE PRIVILEGES
-- ============================================================
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL PRIVILEGES ON TABLES
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 02. HARDEN FUTURE PUBLIC SEQUENCE PRIVILEGES
-- ============================================================
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL PRIVILEGES ON SEQUENCES
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 03. HARDEN FUTURE PUBLIC FUNCTION PRIVILEGES
-- ============================================================
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL PRIVILEGES ON FUNCTIONS
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- PostgreSQL grants EXECUTE to PUBLIC by default.
-- This built-in default must be revoked globally
-- for functions subsequently created by postgres.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS
FROM PUBLIC;
-- ============================================================
-- 04. PROFILE AVATAR BUCKET
-- ============================================================
INSERT INTO storage.buckets (
        id,
        name,
        public,
        file_size_limit,
        allowed_mime_types
    )
VALUES (
        'ds-profile-avatars',
        'ds-profile-avatars',
        FALSE,
        2097152,
        ARRAY [
        'image/jpeg',
        'image/png',
        'image/webp'
    ]::TEXT []
    );
-- ============================================================
-- 05. COMPANY LOGO BUCKET
-- ============================================================
INSERT INTO storage.buckets (
        id,
        name,
        public,
        file_size_limit,
        allowed_mime_types
    )
VALUES (
        'ds-company-logos',
        'ds-company-logos',
        FALSE,
        5242880,
        ARRAY [
        'image/jpeg',
        'image/png',
        'image/webp'
    ]::TEXT []
    );
-- ============================================================
-- 06. STORAGE SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_bucket_count INTEGER;
v_objects_rls BOOLEAN;
v_buckets_rls BOOLEAN;
BEGIN
SELECT COUNT(*) INTO v_bucket_count
FROM storage.buckets
WHERE id IN (
        'ds-profile-avatars',
        'ds-company-logos'
    );
IF v_bucket_count <> 2 THEN RAISE EXCEPTION 'Expected 2 D/S Studio buckets, found %',
v_bucket_count;
END IF;
-- Profile avatar configuration
IF NOT EXISTS (
    SELECT 1
    FROM storage.buckets
    WHERE id = 'ds-profile-avatars'
        AND name = 'ds-profile-avatars'
        AND public IS FALSE
        AND file_size_limit = 2097152
        AND allowed_mime_types = ARRAY [
              'image/jpeg',
              'image/png',
              'image/webp'
          ]::TEXT []
) THEN RAISE EXCEPTION 'Invalid profile avatar bucket configuration';
END IF;
-- Company logo configuration
IF NOT EXISTS (
    SELECT 1
    FROM storage.buckets
    WHERE id = 'ds-company-logos'
        AND name = 'ds-company-logos'
        AND public IS FALSE
        AND file_size_limit = 5242880
        AND allowed_mime_types = ARRAY [
              'image/jpeg',
              'image/png',
              'image/webp'
          ]::TEXT []
) THEN RAISE EXCEPTION 'Invalid company logo bucket configuration';
END IF;
-- Verify managed Storage RLS
SELECT c.relrowsecurity INTO v_objects_rls
FROM pg_catalog.pg_class AS c
WHERE c.oid = 'storage.objects'::pg_catalog.regclass;
SELECT c.relrowsecurity INTO v_buckets_rls
FROM pg_catalog.pg_class AS c
WHERE c.oid = 'storage.buckets'::pg_catalog.regclass;
IF v_objects_rls IS NOT TRUE THEN RAISE EXCEPTION 'RLS is not enabled on storage.objects';
END IF;
IF v_buckets_rls IS NOT TRUE THEN RAISE EXCEPTION 'RLS is not enabled on storage.buckets';
END IF;
-- Storage access policies are introduced in Phase 8.2.
-- The current local environment must remain closed.
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
        AND tablename IN ('objects', 'buckets')
) THEN RAISE EXCEPTION 'Unexpected existing Storage access policies';
END IF;
RAISE NOTICE 'D/S Studio private buckets configured: %',
v_bucket_count;
RAISE NOTICE 'Profile avatar limit: 2097152 bytes';
RAISE NOTICE 'Company logo limit: 5242880 bytes';
RAISE NOTICE 'Allowed MIME types: JPEG, PNG, WebP';
RAISE NOTICE 'Storage RLS verified';
END;
$$;
-- ============================================================
-- 07. DEFAULT PRIVILEGE ASSERTIONS
-- ============================================================
DO $$ BEGIN -- Verify explicit schema-level default grants.
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl AS d
        CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS acl
    WHERE d.defaclrole = 'postgres'::pg_catalog.regrole
        AND d.defaclnamespace = 'public'::pg_catalog.regnamespace
        AND d.defaclobjtype IN ('r', 'S', 'f')
        AND acl.grantee IN (
            0::OID,
            'anon'::pg_catalog.regrole::OID,
            'authenticated'::pg_catalog.regrole::OID,
            'service_role'::pg_catalog.regrole::OID
        )
) THEN RAISE EXCEPTION 'Unsafe postgres schema-level default privileges';
END IF;
-- Verify global default function execution privileges.
-- If no global ACL exists, PostgreSQL uses its built-in ACL.
IF EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(
            COALESCE(
                (
                    SELECT d.defaclacl
                    FROM pg_catalog.pg_default_acl AS d
                    WHERE d.defaclrole = 'postgres'::pg_catalog.regrole
                        AND d.defaclnamespace = 0
                        AND d.defaclobjtype = 'f'
                ),
                pg_catalog.acldefault(
                    'f',
                    'postgres'::pg_catalog.regrole
                )
            )
        ) AS acl
    WHERE acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
) THEN RAISE EXCEPTION 'PUBLIC retains default function execution';
END IF;
RAISE NOTICE 'Postgres public schema default privileges hardened';
RAISE NOTICE 'Global PUBLIC function execution default revoked';
END;
$$;
-- ============================================================
-- 08. EFFECTIVE DEFAULT PRIVILEGE TEST OBJECTS
-- ============================================================
-- These objects exist only during this migration.
-- They verify actual inherited privileges, not just ACL metadata.
CREATE TABLE public.ds_storage_acl_probe (id UUID PRIMARY KEY);
CREATE SEQUENCE public.ds_storage_acl_probe_seq;
CREATE FUNCTION public.ds_storage_acl_probe_fn() RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SECURITY INVOKER
SET search_path = '' AS $function$
SELECT TRUE;
$function$;
DO $$
DECLARE v_role TEXT;
v_privilege TEXT;
BEGIN FOREACH v_role IN ARRAY ARRAY [
        'anon',
        'authenticated',
        'service_role'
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
    'public.ds_storage_acl_probe',
    v_privilege
) THEN RAISE EXCEPTION 'Unexpected default table privilege: role=%, privilege=%',
v_role,
v_privilege;
END IF;
END LOOP;
FOREACH v_privilege IN ARRAY ARRAY [
            'SELECT',
            'UPDATE',
            'USAGE'
        ] LOOP IF pg_catalog.has_sequence_privilege(
    v_role,
    'public.ds_storage_acl_probe_seq',
    v_privilege
) THEN RAISE EXCEPTION 'Unexpected default sequence privilege: role=%, privilege=%',
v_role,
v_privilege;
END IF;
END LOOP;
IF pg_catalog.has_function_privilege(
    v_role,
    'public.ds_storage_acl_probe_fn()',
    'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected default function execution: role=%',
v_role;
END IF;
END LOOP;
RAISE NOTICE 'Effective default table privileges verified';
RAISE NOTICE 'Effective default sequence privileges verified';
RAISE NOTICE 'Effective default function privileges verified';
END;
$$;
-- Remove all temporary test objects.
DROP FUNCTION public.ds_storage_acl_probe_fn();
DROP SEQUENCE public.ds_storage_acl_probe_seq;
DROP TABLE public.ds_storage_acl_probe;
-- ============================================================
-- 09. BUSINESS ARCHITECTURE INTEGRITY
-- ============================================================
DO $$
DECLARE v_tables INTEGER;
v_functions INTEGER;
v_ds_functions INTEGER;
v_policies INTEGER;
v_rls_tables INTEGER;
BEGIN
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE c.relrowsecurity
    ) INTO v_tables,
    v_rls_tables
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r';
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE pg_catalog.left(
                p.proname,
                3
            ) = 'ds_'
    ) INTO v_functions,
    v_ds_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace -- Supabase Cloud manages this event-trigger helper.
    AND NOT (
        p.proname = 'rls_auto_enable'
        AND p.pronargs = 0
        AND p.prorettype = 'pg_catalog.event_trigger'::pg_catalog.regtype
    );
SELECT COUNT(*) INTO v_policies
FROM pg_catalog.pg_policies
WHERE schemaname = 'public';
IF v_tables <> 13
OR v_rls_tables <> 13
OR v_functions <> 115
OR v_ds_functions <> 111
OR v_policies <> 14 THEN RAISE EXCEPTION 'Business architecture changed: tables=%, RLS=%, functions=%, DS functions=%, policies=%',
v_tables,
v_rls_tables,
v_functions,
v_ds_functions,
v_policies;
END IF;
RAISE NOTICE 'Business architecture preserved';
RAISE NOTICE 'Public tables: %',
v_tables;
RAISE NOTICE 'Public functions: %',
v_functions;
RAISE NOTICE 'Public RLS policies: %',
v_policies;
END;
$$;
-- ============================================================
-- 10. FINAL MIGRATION REPORT
-- ============================================================
DO $$ BEGIN RAISE NOTICE 'Phase 8.1 Storage Core completed.';
RAISE NOTICE 'Both D/S Studio buckets are private.';
RAISE NOTICE 'Temporary ACL test objects removed.';
RAISE NOTICE 'Storage access policies reserved for Phase 8.2.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF STORAGE CORE
-- ============================================================