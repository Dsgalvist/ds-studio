-- ============================================================
-- D/S STUDIO
-- Migration: Access Control
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. VERIFIED AUTHENTICATED IDENTITY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_verified_user() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT EXISTS (
        SELECT 1
        FROM auth.users AS u
        WHERE u.id = auth.uid()
            AND u.email_confirmed_at IS NOT NULL
            AND u.deleted_at IS NULL
            AND (
                u.banned_until IS NULL
                OR u.banned_until <= pg_catalog.now()
            )
    );
$$;
-- ============================================================
-- 02. CURRENT APPLICATION ROLE
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_current_role() RETURNS public.studio_role LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT p.role
FROM public.profiles AS p
WHERE p.id = auth.uid()
    AND public.ds_is_verified_user();
$$;
-- ============================================================
-- 03. GLOBAL ROLE CHECKS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_admin() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT COALESCE(
        public.ds_current_role() = 'admin'::public.studio_role,
        false
    );
$$;
CREATE OR REPLACE FUNCTION public.ds_is_client() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT COALESCE(
        public.ds_current_role() = 'client'::public.studio_role,
        false
    );
$$;
-- ============================================================
-- 04. ACTIVE PROJECT MEMBERSHIP
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_project_member(p_project_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_verified_user()
    AND EXISTS (
        SELECT 1
        FROM public.project_members AS pm
        WHERE pm.project_id = p_project_id
            AND pm.user_id = auth.uid()
            AND pm.is_active = true
    );
$$;
-- ============================================================
-- 05. PROJECT ADMIN AUTHORIZATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_project_admin(p_project_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_admin()
    AND public.ds_is_project_member(p_project_id);
$$;
-- ============================================================
-- 06. PROJECT CLIENT AUTHORIZATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_project_client(p_project_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_client()
    AND public.ds_is_project_member(p_project_id);
$$;
-- ============================================================
-- 07. PROJECT ACCESS SIDE
-- ============================================================
-- Used by bilateral meeting workflows.
-- Returns NULL when the caller has no project access.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_project_access_side(p_project_id UUID) RETURNS public.studio_role LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT CASE
        WHEN public.ds_is_project_admin(p_project_id) THEN 'admin'::public.studio_role
        WHEN public.ds_is_project_client(p_project_id) THEN 'client'::public.studio_role
        ELSE NULL
    END;
$$;
-- ============================================================
-- 08. PROFILE VISIBILITY
-- ============================================================
-- Users may access their own profile.
-- Other profiles require a shared active project membership.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_can_view_profile(p_user_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_verified_user()
    AND (
        p_user_id = auth.uid()
        OR EXISTS (
            SELECT 1
            FROM public.project_members AS viewer
                INNER JOIN public.project_members AS target ON target.project_id = viewer.project_id
            WHERE viewer.user_id = auth.uid()
                AND viewer.is_active = true
                AND target.user_id = p_user_id
                AND target.is_active = true
        )
    );
$$;
-- ============================================================
-- 09. COMPANY VISIBILITY
-- ============================================================
-- Company visibility is derived from active project access.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_can_view_company(p_company_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_verified_user()
    AND EXISTS (
        SELECT 1
        FROM public.projects AS p
            INNER JOIN public.project_members AS pm ON pm.project_id = p.id
        WHERE p.company_id = p_company_id
            AND pm.user_id = auth.uid()
            AND pm.is_active = true
    );
$$;
-- ============================================================
-- 10. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_is_verified_user() OWNER TO postgres;
ALTER FUNCTION public.ds_current_role() OWNER TO postgres;
ALTER FUNCTION public.ds_is_admin() OWNER TO postgres;
ALTER FUNCTION public.ds_is_client() OWNER TO postgres;
ALTER FUNCTION public.ds_is_project_member(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_is_project_admin(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_is_project_client(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_project_access_side(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_can_view_profile(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_can_view_company(UUID) OWNER TO postgres;
-- ============================================================
-- 11. REVOKE DEFAULT EXECUTION PRIVILEGES
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_is_verified_user(),
public.ds_current_role(),
public.ds_is_admin(),
public.ds_is_client(),
public.ds_is_project_member(UUID),
public.ds_is_project_admin(UUID),
public.ds_is_project_client(UUID),
public.ds_project_access_side(UUID),
public.ds_can_view_profile(UUID),
public.ds_can_view_company(UUID)
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 12. AUTHENTICATED EXECUTION PRIVILEGES
-- ============================================================
-- These functions only evaluate the current caller's access.
-- They do not modify records or accept a caller identity.
-- ============================================================
GRANT EXECUTE ON FUNCTION public.ds_is_verified_user(),
    public.ds_current_role(),
    public.ds_is_admin(),
    public.ds_is_client(),
    public.ds_is_project_member(UUID),
    public.ds_is_project_admin(UUID),
    public.ds_is_project_client(UUID),
    public.ds_project_access_side(UUID),
    public.ds_can_view_profile(UUID),
    public.ds_can_view_company(UUID) TO authenticated;
-- ============================================================
-- 13. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_is_verified_user() IS 'Checks whether the current Auth identity is verified, not deleted and not currently banned.';
COMMENT ON FUNCTION public.ds_current_role() IS 'Returns the current verified application role from profiles.';
COMMENT ON FUNCTION public.ds_is_admin() IS 'Checks the current application administrator role without granting global project access.';
COMMENT ON FUNCTION public.ds_is_client() IS 'Checks the current application client role.';
COMMENT ON FUNCTION public.ds_is_project_member(UUID) IS 'Checks active project membership for the current verified user.';
COMMENT ON FUNCTION public.ds_is_project_admin(UUID) IS 'Requires administrator role and active project membership.';
COMMENT ON FUNCTION public.ds_is_project_client(UUID) IS 'Requires client role and active project membership.';
COMMENT ON FUNCTION public.ds_project_access_side(UUID) IS 'Returns admin, client or NULL for the current caller within a project.';
COMMENT ON FUNCTION public.ds_can_view_profile(UUID) IS 'Checks own-profile access or shared active project membership. Does not determine individual field visibility.';
COMMENT ON FUNCTION public.ds_can_view_company(UUID) IS 'Checks company visibility through an active project membership.';
COMMIT;
-- ============================================================
-- END OF ACCESS CONTROL
-- ============================================================