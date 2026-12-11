BEGIN;
CREATE OR REPLACE FUNCTION public.ds_get_read_notifications(
        p_project_id uuid DEFAULT NULL,
        p_limit integer DEFAULT 25,
        p_before_created_at timestamp with time zone DEFAULT NULL,
        p_before_id uuid DEFAULT NULL
    ) RETURNS TABLE(
        notification_id uuid,
        recipient_id uuid,
        project_id uuid,
        project_name text,
        company_name text,
        actor_id uuid,
        actor_name text,
        event_type text,
        entity_type text,
        entity_id uuid,
        metadata jsonb,
        created_at timestamp with time zone,
        read_at timestamp with time zone,
        is_read boolean
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_user_id UUID := auth.uid();
v_is_admin BOOLEAN;
BEGIN IF public.ds_is_verified_user() IS NOT TRUE THEN RAISE EXCEPTION 'Verified authentication required' USING ERRCODE = '42501';
END IF;
v_is_admin := public.ds_is_admin() IS TRUE;
IF p_project_id IS NOT NULL
AND public.ds_is_project_member(p_project_id) IS NOT TRUE THEN RAISE EXCEPTION 'Project access required' USING ERRCODE = '42501';
END IF;
IF p_limit IS NULL
OR p_limit < 1
OR p_limit > 100 THEN RAISE EXCEPTION 'Notification limit must be between 1 and 100' USING ERRCODE = '22023';
END IF;
IF (p_before_created_at IS NULL) <> (p_before_id IS NULL) THEN RAISE EXCEPTION 'Both notification cursor values are required' USING ERRCODE = '22023';
END IF;
IF p_before_created_at IS NOT NULL
AND NOT pg_catalog.isfinite(p_before_created_at) THEN RAISE EXCEPTION 'Invalid notification cursor timestamp' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT n.id,
    nr.id,
    n.project_id,
    p.name,
    c.name,
    CASE
        WHEN actor_membership.user_id IS NOT NULL THEN n.actor_id
        ELSE NULL
    END,
    CASE
        WHEN actor_membership.user_id IS NOT NULL THEN actor.full_name
        ELSE NULL
    END,
    n.event_type,
    n.entity_type,
    n.entity_id,
    n.metadata,
    n.created_at,
    nr.read_at,
    nr.read_at IS NOT NULL
FROM public.notification_recipients AS nr
    INNER JOIN public.notifications AS n ON n.id = nr.notification_id
    INNER JOIN public.projects AS p ON p.id = n.project_id
    INNER JOIN public.companies AS c ON c.id = p.company_id
    INNER JOIN public.project_members AS membership ON membership.project_id = n.project_id
    AND membership.user_id = v_user_id
    AND membership.is_active = TRUE
    LEFT JOIN public.profiles AS actor ON actor.id = n.actor_id
    LEFT JOIN public.project_members AS actor_membership ON actor_membership.project_id = n.project_id
    AND actor_membership.user_id = n.actor_id
    AND actor_membership.is_active = TRUE
WHERE nr.user_id = v_user_id
    AND (
        v_is_admin
        OR pg_catalog.split_part(n.event_type, '.', 1) <> 'time_entry'
    )
    AND (
        p_project_id IS NULL
        OR n.project_id = p_project_id
    )
    AND (nr.read_at IS NOT NULL)
    AND (
        p_before_created_at IS NULL
        OR (n.created_at, n.id) < (p_before_created_at, p_before_id)
    )
ORDER BY n.created_at DESC,
    n.id DESC
LIMIT p_limit;
END;
$function$;
REVOKE ALL ON FUNCTION public.ds_get_read_notifications(uuid, integer, timestamptz, uuid)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_get_read_notifications(uuid, integer, timestamptz, uuid) TO authenticated;
COMMIT;