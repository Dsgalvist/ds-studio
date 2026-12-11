BEGIN;
CREATE OR REPLACE FUNCTION public.ds_get_project_members(p_project_id uuid) RETURNS TABLE (
        membership_id uuid,
        project_id uuid,
        user_id uuid,
        full_name text,
        role public.studio_role,
        avatar_url text,
        is_active boolean,
        assigned_at timestamp with time zone
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN -- Authorization
    IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
-- Return collaboration information.
-- Project administrators can view revoked memberships.
-- Clients can only view active memberships.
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
    AND (
        pm.is_active = true
        OR public.ds_is_project_admin(p_project_id)
    )
ORDER BY CASE
        WHEN p.role = 'admin'::public.studio_role THEN 0
        ELSE 1
    END,
    p.full_name,
    pm.id;
END;
$function$;
COMMIT;