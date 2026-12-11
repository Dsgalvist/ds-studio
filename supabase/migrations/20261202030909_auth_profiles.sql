-- ============================================================
-- D/S STUDIO
-- Migration: Authentication & Profiles
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. AUTOMATIC PROFILE CREATION
-- ============================================================
-- Every new Auth identity receives an application profile.
-- User-controlled metadata must never determine authorization.
-- All new users receive the client role by default.
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_portal_user() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_full_name TEXT;
BEGIN v_full_name := COALESCE(
    NULLIF(
        pg_catalog.btrim(
            NEW.raw_user_meta_data->>'full_name'
        ),
        ''
    ),
    NULLIF(
        pg_catalog.btrim(
            pg_catalog.concat_ws(
                ' ',
                NEW.raw_user_meta_data->>'first_name',
                NEW.raw_user_meta_data->>'last_name'
            )
        ),
        ''
    ),
    'New User'
);
INSERT INTO public.profiles (
        id,
        full_name,
        role,
        created_at,
        updated_at
    )
VALUES (
        NEW.id,
        pg_catalog.left(v_full_name, 200),
        'client'::public.studio_role,
        pg_catalog.now(),
        pg_catalog.now()
    ) ON CONFLICT (id) DO NOTHING;
RETURN NEW;
END;
$$;
-- ============================================================
-- 02. PROTECT AUTHENTICATION FUNCTION
-- ============================================================
REVOKE ALL PRIVILEGES ON FUNCTION public.handle_new_portal_user()
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 03. AUTHENTICATION TRIGGER
-- ============================================================
-- Only the application-specific trigger is replaced.
-- Supabase-managed authentication triggers remain untouched.
-- ============================================================
DROP TRIGGER IF EXISTS on_portal_auth_user_created ON auth.users;
CREATE TRIGGER on_portal_auth_user_created
AFTER
INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_portal_user();
-- ============================================================
-- 04. BACKFILL EXISTING AUTH IDENTITIES
-- ============================================================
-- Existing identities without a profile receive a client
-- profile. Existing application roles are never overwritten.
--
-- Production administrator restoration will be performed
-- separately through a privileged deployment operation.
-- ============================================================
INSERT INTO public.profiles (
        id,
        full_name,
        role,
        created_at,
        updated_at
    )
SELECT u.id,
    pg_catalog.left(
        COALESCE(
            NULLIF(
                pg_catalog.btrim(
                    u.raw_user_meta_data->>'full_name'
                ),
                ''
            ),
            NULLIF(
                pg_catalog.btrim(
                    pg_catalog.concat_ws(
                        ' ',
                        u.raw_user_meta_data->>'first_name',
                        u.raw_user_meta_data->>'last_name'
                    )
                ),
                ''
            ),
            'New User'
        ),
        200
    ),
    'client'::public.studio_role,
    COALESCE(u.created_at, pg_catalog.now()),
    pg_catalog.now()
FROM auth.users AS u
WHERE NOT EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = u.id
    ) ON CONFLICT (id) DO NOTHING;
-- ============================================================
-- 05. PROFILE FIELD VALIDATION
-- ============================================================
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_full_name_length_check CHECK (pg_catalog.char_length(full_name) <= 200);
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_phone_length_check CHECK (
        phone IS NULL
        OR pg_catalog.char_length(phone) <= 50
    );
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_address_length_check CHECK (
        address IS NULL
        OR pg_catalog.char_length(address) <= 500
    );
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_city_length_check CHECK (
        city IS NULL
        OR pg_catalog.char_length(city) <= 150
    );
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_avatar_url_length_check CHECK (
        avatar_url IS NULL
        OR pg_catalog.char_length(avatar_url) <= 2048
    );
-- ============================================================
-- 06. PROTECT PROFILE IDENTITY
-- ============================================================
-- A profile cannot be transferred to another Auth identity.
-- The original creation timestamp is immutable.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_identity() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = '' AS $$ BEGIN IF NEW.id IS DISTINCT
FROM OLD.id THEN RAISE EXCEPTION 'Profile identity cannot be modified' USING ERRCODE = '42501';
END IF;
IF NEW.created_at IS DISTINCT
FROM OLD.created_at THEN RAISE EXCEPTION 'Profile creation timestamp cannot be modified' USING ERRCODE = '42501';
END IF;
RETURN NEW;
END;
$$;
REVOKE ALL PRIVILEGES ON FUNCTION public.protect_profile_identity()
FROM PUBLIC,
    anon,
    authenticated;
CREATE TRIGGER profiles_protect_identity BEFORE
UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_identity();
-- ============================================================
-- 07. PROTECT APPLICATION ROLES
-- ============================================================
-- Application users cannot directly modify profile roles.
-- Role provisioning requires a trusted privileged operation.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_role() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = '' AS $$ BEGIN IF NEW.role IS DISTINCT
FROM OLD.role THEN IF CURRENT_USER NOT IN (
        'postgres',
        'supabase_admin'
    ) THEN RAISE EXCEPTION 'Profile role cannot be modified by application users' USING ERRCODE = '42501';
END IF;
END IF;
RETURN NEW;
END;
$$;
REVOKE ALL PRIVILEGES ON FUNCTION public.protect_profile_role()
FROM PUBLIC,
    anon,
    authenticated;
CREATE TRIGGER profiles_protect_role BEFORE
UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();
-- ============================================================
-- 08. PROFILE PERMISSIONS BASELINE
-- ============================================================
-- No direct inserts or deletes from application users.
-- No direct updates to role, id or system timestamps.
--
-- RLS policies will be introduced in a later migration.
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.profiles
FROM PUBLIC,
    anon,
    authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (
        full_name,
        phone,
        avatar_url,
        address,
        city
    ) ON TABLE public.profiles TO authenticated;
-- ============================================================
-- 09. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.handle_new_portal_user() IS 'Creates a client profile for every new Supabase Auth identity without trusting user-controlled role metadata.';
COMMENT ON FUNCTION public.protect_profile_identity() IS 'Prevents modification of profile identity and original creation timestamp.';
COMMENT ON FUNCTION public.protect_profile_role() IS 'Restricts profile role changes to trusted database administration roles.';
COMMENT ON COLUMN public.profiles.id IS 'Immutable UUID referencing auth.users.id.';
COMMENT ON COLUMN public.profiles.role IS 'Application authorization role. Never derived from user-controlled metadata.';
COMMENT ON COLUMN public.profiles.avatar_url IS 'Reference to the user avatar managed through application storage.';
COMMIT;
-- ============================================================
-- END OF AUTHENTICATION & PROFILES
-- ============================================================