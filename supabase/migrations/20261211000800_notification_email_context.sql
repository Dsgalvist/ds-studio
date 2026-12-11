BEGIN;
CREATE OR REPLACE FUNCTION public.ds_get_notification_email_context(
        p_recipient_id uuid,
        p_attempt integer,
        p_email text
    ) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO '' AS $$
SELECT jsonb_build_object(
        'recipient_name',
        pr.full_name,
        'language',
        pr.preferred_language,
        'project_id',
        n.project_id,
        'project_name',
        p.name,
        'company_name',
        c.name,
        'actor_name',
        CASE
            WHEN am.user_id IS NOT NULL THEN a.full_name
            ELSE NULL
        END,
        'event_type',
        n.event_type,
        'metadata',
        n.metadata,
        'created_at',
        n.created_at
    )
FROM public.notification_recipients r
    JOIN public.notifications n ON n.id = r.notification_id
    JOIN public.profiles pr ON pr.id = r.user_id
    JOIN auth.users u ON u.id = r.user_id
    JOIN public.projects p ON p.id = n.project_id
    JOIN public.companies c ON c.id = p.company_id
    LEFT JOIN public.project_members am ON am.project_id = n.project_id
    AND am.user_id = n.actor_id
    AND am.is_active
    LEFT JOIN public.profiles a ON a.id = am.user_id
WHERE r.id = p_recipient_id
    AND r.email_attempts = p_attempt
    AND r.email_status = 'processing'
    AND r.email_claimed_until > now()
    AND u.email = p_email
    AND public.ds_email_recipient_allowed(r.id);
$$;
REVOKE ALL ON FUNCTION public.ds_get_notification_email_context(uuid, integer, text)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_get_notification_email_context(uuid, integer, text) TO service_role;
COMMIT;