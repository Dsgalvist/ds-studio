-- ============================================================
-- D/S STUDIO
-- Migration: Business Members
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL PROJECT LOCK AND AUTHORIZATION
-- ============================================================
-- Serializes administrative operations on the same project.
-- Authorization is checked again after acquiring the lock.
-- This function must not be directly callable by API users.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_project_for_admin(p_project_id UUID) RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN -- Initial authorization
    IF NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
-- Acquire transaction-level row lock
PERFORM p.id
FROM public.projects AS p
WHERE p.id = p_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE = 'P0002';
END IF;
-- Recheck authorization after waiting for the lock
IF NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
END;
$$;
-- ============================================================
-- 02. ASSIGN PROJECT MEMBER
-- ============================================================
-- Assigns an existing Auth identity and profile.
-- Does not modify the user's global application role.
-- An unconfirmed invited user may receive a membership,
-- but cannot access the project until identity verification.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_assign_project_member(p_project_id UUID, p_user_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_actor_id UUID;
v_membership_id UUID;
v_existing_active BOOLEAN;
BEGIN -- Authorization and concurrency control
PERFORM public.ds_lock_project_for_admin(p_project_id);
v_actor_id := auth.uid();
-- Validate target identity
IF p_user_id IS NULL THEN RAISE EXCEPTION 'User identifier is required' USING ERRCODE = '22023';
END IF;
IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
        INNER JOIN auth.users AS u ON u.id = p.id
    WHERE p.id = p_user_id
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= pg_catalog.now()
        )
) THEN RAISE EXCEPTION 'Eligible user profile not found' USING ERRCODE = 'P0002';
END IF;
-- Check existing membership
SELECT pm.id,
    pm.is_active INTO v_membership_id,
    v_existing_active
FROM public.project_members AS pm
WHERE pm.project_id = p_project_id
    AND pm.user_id = p_user_id;
IF FOUND THEN -- Idempotent assignment for an active member
IF v_existing_active THEN RETURN v_membership_id;
END IF;
-- Revoked memberships require explicit reactivation
RAISE EXCEPTION 'Membership already exists but is inactive. Reactivation required' USING ERRCODE = '23514';
END IF;
-- Create membership
INSERT INTO public.project_members (
        project_id,
        user_id,
        is_active,
        assigned_by
    )
VALUES (
        p_project_id,
        p_user_id,
        true,
        v_actor_id
    )
RETURNING id INTO v_membership_id;
RETURN v_membership_id;
END;
$$;
-- ============================================================
-- 03. REVOKE PROJECT MEMBER
-- ============================================================
-- Revokes access without deleting historical records.
-- Protects the last eligible active project administrator.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_revoke_project_member(p_project_id UUID, p_user_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_membership_id UUID;
v_target_role public.studio_role;
v_is_active BOOLEAN;
BEGIN -- Authorization and concurrency control
PERFORM public.ds_lock_project_for_admin(p_project_id);
-- Retrieve membership and application role
SELECT pm.id,
    pm.is_active,
    p.role INTO v_membership_id,
    v_is_active,
    v_target_role
FROM public.project_members AS pm
    INNER JOIN public.profiles AS p ON p.id = pm.user_id
WHERE pm.project_id = p_project_id
    AND pm.user_id = p_user_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Project membership not found' USING ERRCODE = 'P0002';
END IF;
-- Idempotent revocation
IF NOT v_is_active THEN RETURN v_membership_id;
END IF;
-- Protect the last eligible administrator
IF v_target_role = 'admin'::public.studio_role THEN IF NOT EXISTS (
    SELECT 1
    FROM public.project_members AS pm
        INNER JOIN public.profiles AS p ON p.id = pm.user_id
        INNER JOIN auth.users AS u ON u.id = pm.user_id
    WHERE pm.project_id = p_project_id
        AND pm.is_active = true
        AND pm.user_id <> p_user_id
        AND p.role = 'admin'::public.studio_role
        AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= pg_catalog.now()
        )
) THEN RAISE EXCEPTION 'Cannot revoke the last active project administrator' USING ERRCODE = '23514';
END IF;
END IF;
-- Revoke access without deleting membership
UPDATE public.project_members
SET is_active = false
WHERE id = v_membership_id;
RETURN v_membership_id;
END;
$$;
-- ============================================================
-- 04. REACTIVATE PROJECT MEMBER
-- ============================================================
-- Restores the original membership instead of creating
-- another record.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_reactivate_project_member(p_project_id UUID, p_user_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_membership_id UUID;
v_is_active BOOLEAN;
BEGIN -- Authorization and concurrency control
PERFORM public.ds_lock_project_for_admin(p_project_id);
-- Retrieve existing membership
SELECT pm.id,
    pm.is_active INTO v_membership_id,
    v_is_active
FROM public.project_members AS pm
WHERE pm.project_id = p_project_id
    AND pm.user_id = p_user_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Project membership not found' USING ERRCODE = 'P0002';
END IF;
-- Validate target identity
IF NOT EXISTS (
    SELECT 1
    FROM auth.users AS u
        INNER JOIN public.profiles AS p ON p.id = u.id
    WHERE u.id = p_user_id
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= pg_catalog.now()
        )
) THEN RAISE EXCEPTION 'User is not eligible for membership reactivation' USING ERRCODE = '23514';
END IF;
-- Idempotent reactivation
IF v_is_active THEN RETURN v_membership_id;
END IF;
-- Restore existing membership
UPDATE public.project_members
SET is_active = true,
    assigned_by = auth.uid()
WHERE id = v_membership_id;
RETURN v_membership_id;
END;
$$;
-- ============================================================
-- 05. GET ACTIVE PROJECT MEMBERS
-- ============================================================
-- Accessible to active administrators and clients.
-- Only collaboration-related profile fields are exposed.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_members(p_project_id UUID) RETURNS TABLE (
        membership_id UUID,
        project_id UUID,
        user_id UUID,
        full_name TEXT,
        role public.studio_role,
        avatar_url TEXT,
        is_active BOOLEAN,
        assigned_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN -- Authorization
    IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
-- Return collaboration information
RETURN QUERY
SELECT pm.id,
    pm.project_id,
    pm.user_id,
    p.full_name,
    p.role,
    p.avatar_url,
    pm.is_active,
    pm.created_at
FROM public.project_members AS pm
    INNER JOIN public.profiles AS p ON p.id = pm.user_id
WHERE pm.project_id = p_project_id
    AND pm.is_active = true
ORDER BY CASE
        WHEN p.role = 'admin'::public.studio_role THEN 0
        ELSE 1
    END,
    p.full_name,
    pm.id;
END;
$$;
-- ============================================================
-- 06. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_lock_project_for_admin(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_assign_project_member(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_revoke_project_member(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_reactivate_project_member(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_get_project_members(UUID) OWNER TO postgres;
-- ============================================================
-- 07. REVOKE DEFAULT EXECUTION PRIVILEGES
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_lock_project_for_admin(UUID),
public.ds_assign_project_member(UUID, UUID),
public.ds_revoke_project_member(UUID, UUID),
public.ds_reactivate_project_member(UUID, UUID),
public.ds_get_project_members(UUID)
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 08. AUTHENTICATED EXECUTION PRIVILEGES
-- ============================================================
-- The internal locking function is intentionally excluded.
-- ============================================================
GRANT EXECUTE ON FUNCTION public.ds_assign_project_member(UUID, UUID),
    public.ds_revoke_project_member(UUID, UUID),
    public.ds_reactivate_project_member(UUID, UUID),
    public.ds_get_project_members(UUID) TO authenticated;
-- ============================================================
-- 09. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_lock_project_for_admin(UUID) IS 'Internal authorization and row-lock helper for administrative project operations.';
COMMENT ON FUNCTION public.ds_assign_project_member(UUID, UUID) IS 'Assigns an eligible existing user to a project without modifying the global application role.';
COMMENT ON FUNCTION public.ds_revoke_project_member(UUID, UUID) IS 'Revokes project access while preserving historical records and protecting the last eligible administrator.';
COMMENT ON FUNCTION public.ds_reactivate_project_member(UUID, UUID) IS 'Restores an existing inactive membership using its original identifier.';
COMMENT ON FUNCTION public.ds_get_project_members(UUID) IS 'Returns active project members and limited collaboration-related profile information.';
COMMIT;
-- ============================================================
-- END OF BUSINESS MEMBERS
-- ============================================================