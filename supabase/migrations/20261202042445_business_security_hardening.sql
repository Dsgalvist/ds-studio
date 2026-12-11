-- ============================================================
-- D/S STUDIO
-- Migration: Business Security Hardening
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. NORMALIZE BUSINESS FUNCTION PRIVILEGES
-- ============================================================
-- Scope:
--   Public functions with the ds_ prefix.
--
-- Security requirements:
--   - Owner: postgres
--   - SECURITY DEFINER
--   - Explicit empty search_path
--   - No PUBLIC execution
--   - No anonymous execution
--   - No service_role execution
--   - Preserve authenticated execution privileges
--
-- No function bodies or table structures are modified.
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_authenticated_before BOOLEAN;
v_authenticated_after BOOLEAN;
v_processed INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.oid,
    p.oid::pg_catalog.regprocedure AS signature,
    p.proname,
    p.prosecdef,
    p.proconfig,
    pg_catalog.pg_get_userbyid(p.proowner) AS owner_name
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND pg_catalog.left(p.proname, 3) = 'ds_'
    AND p.prokind = 'f'
ORDER BY p.proname,
    p.oid LOOP -- Validate ownership.
    IF v_function.owner_name <> 'postgres' THEN RAISE EXCEPTION 'Unexpected function owner: %',
    v_function.signature;
END IF;
-- Validate execution security.
IF NOT v_function.prosecdef THEN RAISE EXCEPTION 'Function is not SECURITY DEFINER: %',
v_function.signature;
END IF;
-- Validate explicit empty search_path.
IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(
            v_function.proconfig
        ) AS cfg(setting)
    WHERE cfg.setting IN (
            'search_path=',
            'search_path=""'
        )
) THEN RAISE EXCEPTION 'Unsafe or missing search_path: %',
v_function.signature;
END IF;
-- Preserve the existing authenticated access model.
v_authenticated_before := pg_catalog.has_function_privilege(
    'authenticated',
    v_function.oid,
    'EXECUTE'
);
-- Remove unnecessary execution privileges.
EXECUTE pg_catalog.format(
    'REVOKE ALL PRIVILEGES ON FUNCTION %s
             FROM PUBLIC, anon, service_role',
    v_function.signature
);
-- Verify anonymous execution is blocked.
IF pg_catalog.has_function_privilege(
    'anon',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Anonymous execution remains enabled: %',
v_function.signature;
END IF;
-- Verify service_role execution is blocked.
IF pg_catalog.has_function_privilege(
    'service_role',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Service role execution remains enabled: %',
v_function.signature;
END IF;
-- Verify authenticated permissions remain unchanged.
v_authenticated_after := pg_catalog.has_function_privilege(
    'authenticated',
    v_function.oid,
    'EXECUTE'
);
IF v_authenticated_before IS DISTINCT
FROM v_authenticated_after THEN RAISE EXCEPTION 'Authenticated privileges changed unexpectedly: %',
    v_function.signature;
END IF;
v_processed := v_processed + 1;
END LOOP;
-- Verify the expected number of business functions.
IF v_processed <> 89 THEN RAISE EXCEPTION 'Unexpected business function count. Expected 89, found %',
v_processed;
END IF;
RAISE NOTICE 'Business security hardening completed. Functions processed: %',
v_processed;
END;
$$;
-- ============================================================
-- 02. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_unsafe_functions INTEGER;
BEGIN
SELECT COUNT(*) INTO v_unsafe_functions
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND pg_catalog.left(p.proname, 3) = 'ds_'
    AND (
        pg_catalog.has_function_privilege(
            'anon',
            p.oid,
            'EXECUTE'
        )
        OR pg_catalog.has_function_privilege(
            'service_role',
            p.oid,
            'EXECUTE'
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
        OR NOT p.prosecdef
        OR pg_catalog.pg_get_userbyid(p.proowner) <> 'postgres'
    );
IF v_unsafe_functions > 0 THEN RAISE EXCEPTION 'Security audit failed. Unsafe functions: %',
v_unsafe_functions;
END IF;
RAISE NOTICE 'Final security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF BUSINESS SECURITY HARDENING
-- ============================================================