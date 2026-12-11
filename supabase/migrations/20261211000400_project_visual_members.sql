BEGIN;
CREATE OR REPLACE FUNCTION public.ds_can_view_profile(p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO '' AS $$
SELECT public.ds_is_verified_user()
    AND (
        p_user_id = auth.uid()
        OR EXISTS (
            SELECT 1
            FROM public.project_members viewer
                JOIN public.project_members target ON target.project_id = viewer.project_id
            WHERE viewer.user_id = auth.uid()
                AND viewer.is_active
                AND target.user_id = p_user_id
                AND target.is_active
        )
        OR (
            public.ds_is_admin()
            AND EXISTS (
                SELECT 1
                FROM public.profiles p
                    JOIN auth.users u ON u.id = p.id
                WHERE p.id = p_user_id
                    AND p.role = 'admin'
                    AND u.email_confirmed_at IS NOT NULL
                    AND u.deleted_at IS NULL
                    AND (
                        u.banned_until IS NULL
                        OR u.banned_until <= pg_catalog.now()
                    )
            )
        )
    );
$$;
CREATE OR REPLACE FUNCTION public.ds_list_project_admin_directory() RETURNS TABLE(id uuid, full_name text, avatar_url text) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT p.id,
    p.full_name,
    p.avatar_url
FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
WHERE p.role = 'admin'
    AND u.email_confirmed_at IS NOT NULL
    AND u.deleted_at IS NULL
    AND (
        u.banned_until IS NULL
        OR u.banned_until <= pg_catalog.now()
    )
ORDER BY p.full_name,
    p.id;
END;
$$;
CREATE OR REPLACE FUNCTION public.ds_assign_project_admin(p_project_id uuid, p_user_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
IF NOT EXISTS (
    SELECT 1
    FROM public.ds_list_project_admin_directory() a
    WHERE a.id = p_user_id
) THEN RAISE EXCEPTION 'Eligible administrator required' USING ERRCODE = '42501';
END IF;
RETURN public.ds_assign_project_member(p_project_id, p_user_id);
END;
$$;
REVOKE ALL ON FUNCTION public.ds_list_project_admin_directory(),
public.ds_assign_project_admin(uuid, uuid)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_list_project_admin_directory(),
    public.ds_assign_project_admin(uuid, uuid) TO authenticated;
COMMIT;