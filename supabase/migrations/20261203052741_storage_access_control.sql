-- ============================================================
-- D/S STUDIO
-- Migration: Storage Access Control
-- Phase: 8.2
-- Architecture: ERD v2.1
-- ============================================================
BEGIN;
-- ============================================================
-- 01. STORAGE PATH VALIDATION
-- ============================================================
CREATE FUNCTION public.ds_storage_path_owner(p_path TEXT) RETURNS UUID LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER
SET search_path = '' AS $function$ BEGIN IF p_path IS NULL THEN RETURN NULL;
END IF;
IF pg_catalog.length(p_path) > 100 THEN RETURN NULL;
END IF;
-- Expected format:
-- owner_uuid/image_uuid.extension
IF p_path !~ (
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-' || '[0-9a-f]{4}-[0-9a-f]{12}/' || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-' || '[0-9a-f]{4}-[0-9a-f]{12}' || '[.](jpg|jpeg|png|webp)$'
) THEN RETURN NULL;
END IF;
RETURN pg_catalog.split_part(p_path, '/', 1)::UUID;
END;
$function$;
-- ============================================================
-- 02. COMPANY LOGO AUTHORIZATION
-- ============================================================
CREATE FUNCTION public.ds_can_manage_company_logo(p_company_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $function$
SELECT COALESCE(
        p_company_id IS NOT NULL
        AND public.ds_is_verified_user()
        AND public.ds_is_admin()
        AND public.ds_is_company_admin(p_company_id),
        FALSE
    );
$function$;
-- ============================================================
-- 03. IMAGE REFERENCE VALIDATION
-- ============================================================
CREATE FUNCTION public.ds_validate_image_reference() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $function$
DECLARE v_path TEXT;
v_owner_id UUID;
v_bucket_id TEXT;
BEGIN IF TG_TABLE_SCHEMA <> 'public' THEN RAISE EXCEPTION 'Invalid image reference trigger context';
END IF;
IF TG_TABLE_NAME = 'profiles' THEN IF TG_OP = 'UPDATE' THEN IF NEW.avatar_url IS NOT DISTINCT
FROM OLD.avatar_url THEN RETURN NEW;
END IF;
END IF;
v_path := NEW.avatar_url;
v_owner_id := NEW.id;
v_bucket_id := 'ds-profile-avatars';
ELSIF TG_TABLE_NAME = 'companies' THEN IF TG_OP = 'UPDATE' THEN IF NEW.logo_url IS NOT DISTINCT
FROM OLD.logo_url THEN RETURN NEW;
END IF;
END IF;
v_path := NEW.logo_url;
v_owner_id := NEW.id;
v_bucket_id := 'ds-company-logos';
ELSE RAISE EXCEPTION 'Unsupported image reference table';
END IF;
-- Removing an image reference is permitted.
IF v_path IS NULL THEN RETURN NEW;
END IF;
-- Validate the canonical path and ownership.
IF public.ds_storage_path_owner(v_path) IS DISTINCT
FROM v_owner_id THEN RAISE EXCEPTION 'Invalid image reference path' USING ERRCODE = '22023';
END IF;
-- The referenced Storage object must exist.
IF NOT EXISTS (
    SELECT 1
    FROM storage.objects AS o
    WHERE o.bucket_id = v_bucket_id
        AND o.name = v_path
        AND o.archived_at IS NULL
        AND o.is_delete_marker IS FALSE
) THEN RAISE EXCEPTION 'Image object not found' USING ERRCODE = '22023';
END IF;
RETURN NEW;
END;
$function$;
-- ============================================================
-- 04. FUNCTION OWNERSHIP AND PRIVILEGES
-- ============================================================
ALTER FUNCTION public.ds_storage_path_owner(TEXT) OWNER TO postgres;
ALTER FUNCTION public.ds_can_manage_company_logo(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_validate_image_reference() OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_storage_path_owner(TEXT)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_can_manage_company_logo(UUID)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_validate_image_reference()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- Required by Storage RLS policies.
GRANT EXECUTE ON FUNCTION public.ds_storage_path_owner(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ds_can_manage_company_logo(UUID) TO authenticated;
-- The trigger function remains internal.
-- ============================================================
-- 05. IMAGE REFERENCE TRIGGERS
-- ============================================================
CREATE TRIGGER ds_validate_profile_avatar BEFORE
INSERT
    OR
UPDATE OF avatar_url ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.ds_validate_image_reference();
CREATE TRIGGER ds_validate_company_logo BEFORE
INSERT
    OR
UPDATE OF logo_url ON public.companies FOR EACH ROW EXECUTE FUNCTION public.ds_validate_image_reference();
-- ============================================================
-- 06. PROFILE AVATAR SELECT POLICY
-- ============================================================
CREATE POLICY ds_avatars_select ON storage.objects AS PERMISSIVE FOR
SELECT TO authenticated USING (
        bucket_id = 'ds-profile-avatars'
        AND public.ds_is_verified_user()
        AND public.ds_storage_path_owner(name) IS NOT NULL
        AND public.ds_can_view_profile(
            public.ds_storage_path_owner(name)
        )
        AND archived_at IS NULL
        AND is_delete_marker IS FALSE
    );
-- ============================================================
-- 07. PROFILE AVATAR INSERT POLICY
-- ============================================================
CREATE POLICY ds_avatars_insert ON storage.objects AS PERMISSIVE FOR
INSERT TO authenticated WITH CHECK (
        bucket_id = 'ds-profile-avatars'
        AND public.ds_is_verified_user()
        AND public.ds_storage_path_owner(name) = auth.uid()
        AND archived_at IS NULL
        AND is_delete_marker IS FALSE
    );
-- ============================================================
-- 08. PROFILE AVATAR DELETE POLICY
-- ============================================================
CREATE POLICY ds_avatars_delete ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (
    bucket_id = 'ds-profile-avatars'
    AND public.ds_is_verified_user()
    AND public.ds_storage_path_owner(name) = auth.uid()
    AND archived_at IS NULL
    AND is_delete_marker IS FALSE
);
-- ============================================================
-- 09. COMPANY LOGO SELECT POLICY
-- ============================================================
CREATE POLICY ds_company_logos_select ON storage.objects AS PERMISSIVE FOR
SELECT TO authenticated USING (
        bucket_id = 'ds-company-logos'
        AND public.ds_is_verified_user()
        AND public.ds_storage_path_owner(name) IS NOT NULL
        AND public.ds_can_view_company(
            public.ds_storage_path_owner(name)
        )
        AND archived_at IS NULL
        AND is_delete_marker IS FALSE
    );
-- ============================================================
-- 10. COMPANY LOGO INSERT POLICY
-- ============================================================
CREATE POLICY ds_company_logos_insert ON storage.objects AS PERMISSIVE FOR
INSERT TO authenticated WITH CHECK (
        bucket_id = 'ds-company-logos'
        AND public.ds_can_manage_company_logo(
            public.ds_storage_path_owner(name)
        )
        AND archived_at IS NULL
        AND is_delete_marker IS FALSE
    );
-- ============================================================
-- 11. COMPANY LOGO DELETE POLICY
-- ============================================================
CREATE POLICY ds_company_logos_delete ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (
    bucket_id = 'ds-company-logos'
    AND public.ds_can_manage_company_logo(
        public.ds_storage_path_owner(name)
    )
    AND archived_at IS NULL
    AND is_delete_marker IS FALSE
);
-- ============================================================
-- 12. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_storage_path_owner(TEXT) IS 'Validates canonical D/S Studio image paths and returns the owner UUID. Invalid paths return NULL.';
COMMENT ON FUNCTION public.ds_can_manage_company_logo(UUID) IS 'Allows verified administrators with company administration access to manage company logos.';
COMMENT ON FUNCTION public.ds_validate_image_reference() IS 'Validates image ownership and Storage object existence when a profile avatar or company logo reference changes.';
COMMENT ON COLUMN public.profiles.avatar_url IS 'Relative object path in the private ds-profile-avatars bucket. Never store signed URLs.';
COMMENT ON COLUMN public.companies.logo_url IS 'Relative object path in the private ds-company-logos bucket. Never store signed URLs.';
-- ============================================================
-- 13. STORAGE POLICY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_policy_count INTEGER;
BEGIN
SELECT COUNT(*) INTO v_policy_count
FROM pg_catalog.pg_policies
WHERE schemaname = 'storage'
    AND tablename = 'objects';
IF v_policy_count <> 6 THEN RAISE EXCEPTION 'Expected 6 Storage object policies, found %',
v_policy_count;
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND (
            roles <> ARRAY [
                  'authenticated'
              ]::NAME []
            OR permissive <> 'PERMISSIVE'
            OR cmd NOT IN (
                'SELECT',
                'INSERT',
                'DELETE'
            )
        )
) THEN RAISE EXCEPTION 'Unexpected Storage policy configuration';
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
        AND tablename = 'buckets'
) THEN RAISE EXCEPTION 'Unexpected bucket management policies';
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class
    WHERE oid = 'storage.objects'::pg_catalog.regclass
        AND relrowsecurity IS TRUE
) THEN RAISE EXCEPTION 'Storage object RLS is disabled';
END IF;
IF (
    SELECT COUNT(*)
    FROM storage.buckets
    WHERE id IN (
            'ds-profile-avatars',
            'ds-company-logos'
        )
        AND public IS FALSE
) <> 2 THEN RAISE EXCEPTION 'Expected two private D/S Studio buckets';
END IF;
RAISE NOTICE 'Storage object policies verified: %',
v_policy_count;
RAISE NOTICE 'No Storage UPDATE policies configured';
RAISE NOTICE 'Private bucket configuration verified';
END;
$$;
-- ============================================================
-- 14. PATH VALIDATION ASSERTIONS
-- ============================================================
DO $$
DECLARE v_owner UUID := '00000000-0000-4000-8000-000000000001';
v_path TEXT;
BEGIN v_path := v_owner::TEXT || '/00000000-0000-4000-8000-000000000002.png';
IF public.ds_storage_path_owner(v_path) IS DISTINCT
FROM v_owner THEN RAISE EXCEPTION 'Valid Storage path rejected';
END IF;
FOREACH v_path IN ARRAY ARRAY [

        '',
        'avatar.png',
        'invalid-user/avatar.png',

        v_owner::TEXT
            || '/folder/image.png',

        v_owner::TEXT
            || '/../image.png',

        v_owner::TEXT
            || '/00000000-0000-4000-8000-000000000002.svg',

        v_owner::TEXT
            || '/00000000-0000-4000-8000-000000000002.pdf',

        v_owner::TEXT
            || '/00000000-0000-4000-8000-000000000002.png?token=test',

        'https://example.com/avatar.png'

    ] LOOP IF public.ds_storage_path_owner(v_path) IS NOT NULL THEN RAISE EXCEPTION 'Invalid Storage path accepted: %',
v_path;
END IF;
END LOOP;
RAISE NOTICE 'Storage path validation verified';
END;
$$;
-- ============================================================
-- 15. EXISTING IMAGE REFERENCES
-- ============================================================
DO $$ BEGIN IF EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.avatar_url IS NOT NULL
        AND (
            public.ds_storage_path_owner(p.avatar_url) IS DISTINCT
            FROM p.id
                OR NOT EXISTS (
                    SELECT 1
                    FROM storage.objects AS o
                    WHERE o.bucket_id = 'ds-profile-avatars'
                        AND o.name = p.avatar_url
                        AND o.archived_at IS NULL
                        AND o.is_delete_marker IS FALSE
                )
        )
) THEN RAISE EXCEPTION 'Invalid existing profile avatar references';
END IF;
IF EXISTS (
    SELECT 1
    FROM public.companies AS c
    WHERE c.logo_url IS NOT NULL
        AND (
            public.ds_storage_path_owner(c.logo_url) IS DISTINCT
            FROM c.id
                OR NOT EXISTS (
                    SELECT 1
                    FROM storage.objects AS o
                    WHERE o.bucket_id = 'ds-company-logos'
                        AND o.name = c.logo_url
                        AND o.archived_at IS NULL
                        AND o.is_delete_marker IS FALSE
                )
        )
) THEN RAISE EXCEPTION 'Invalid existing company logo references';
END IF;
RAISE NOTICE 'Existing image references verified';
END;
$$;
-- ============================================================
-- 16. GLOBAL DS FUNCTION SECURITY AUDIT
-- ============================================================
DO $$
DECLARE v_total INTEGER;
v_authenticated INTEGER;
v_internal INTEGER;
BEGIN IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
        AND pg_catalog.left(
            p.proname,
            3
        ) = 'ds_'
        AND (
            p.prosecdef IS NOT TRUE
            OR p.proowner <> 'postgres'::pg_catalog.regrole
            OR NOT COALESCE(
                p.proconfig @> ARRAY [
                      'search_path=""'
                  ]::TEXT [],
                FALSE
            )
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
        )
) THEN RAISE EXCEPTION 'Unsafe DS function configuration detected';
END IF;
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE pg_catalog.has_function_privilege(
                'authenticated',
                p.oid,
                'EXECUTE'
            )
    ),
    COUNT(*) FILTER (
        WHERE NOT pg_catalog.has_function_privilege(
                'authenticated',
                p.oid,
                'EXECUTE'
            )
    ) INTO v_total,
    v_authenticated,
    v_internal
FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND pg_catalog.left(p.proname, 3) = 'ds_';
IF v_total <> 114
OR v_authenticated <> 80
OR v_internal <> 34 THEN RAISE EXCEPTION 'Unexpected function inventory: total=%, authenticated=%, internal=%',
v_total,
v_authenticated,
v_internal;
END IF;
RAISE NOTICE 'DS functions: %',
v_total;
RAISE NOTICE 'Authenticated DS functions: %',
v_authenticated;
RAISE NOTICE 'Internal DS functions: %',
v_internal;
END;
$$;
-- ============================================================
-- 17. BUSINESS ARCHITECTURE INTEGRITY
-- ============================================================
DO $$
DECLARE v_tables INTEGER;
v_rls_tables INTEGER;
v_public_policies INTEGER;
v_functions INTEGER;
BEGIN
SELECT COUNT(*),
    COUNT(*) FILTER (
        WHERE c.relrowsecurity
    ) INTO v_tables,
    v_rls_tables
FROM pg_catalog.pg_class AS c
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind = 'r';
SELECT COUNT(*) INTO v_public_policies
FROM pg_catalog.pg_policies
WHERE schemaname = 'public';
SELECT COUNT(*) INTO v_functions
FROM pg_catalog.pg_proc
WHERE pronamespace = 'public'::pg_catalog.regnamespace
    AND oid IS DISTINCT
FROM pg_catalog.to_regprocedure('public.rls_auto_enable()');
IF v_tables <> 13
OR v_rls_tables <> 13
OR v_public_policies <> 14
OR v_functions <> 118 THEN RAISE EXCEPTION 'Business architecture changed unexpectedly';
END IF;
IF (
    SELECT COUNT(*)
    FROM pg_catalog.pg_trigger
    WHERE NOT tgisinternal
        AND tgenabled <> 'D'
        AND tgname IN (
            'ds_validate_profile_avatar',
            'ds_validate_company_logo'
        )
        AND tgrelid IN (
            'public.profiles'::pg_catalog.regclass,
            'public.companies'::pg_catalog.regclass
        )
) <> 2 THEN RAISE EXCEPTION 'Image reference triggers missing or disabled';
END IF;
RAISE NOTICE 'Business tables preserved: %',
v_tables;
RAISE NOTICE 'Public functions: %',
v_functions;
RAISE NOTICE 'Business RLS policies preserved: %',
v_public_policies;
RAISE NOTICE 'Image reference triggers verified';
END;
$$;
-- ============================================================
-- 18. FINAL MIGRATION REPORT
-- ============================================================
DO $$ BEGIN RAISE NOTICE 'Phase 8.2 Storage Access Control completed';
RAISE NOTICE 'Private profile avatar authorization configured';
RAISE NOTICE 'Private company logo authorization configured';
RAISE NOTICE 'Image reference validation configured';
RAISE NOTICE 'ERD structure preserved';
END;
$$;
COMMIT;
-- ============================================================
-- END OF STORAGE ACCESS CONTROL
-- ============================================================