BEGIN;
CREATE OR REPLACE FUNCTION public.ds_should_send_notification_email(
        p_event_type text,
        p_role studio_role,
        p_metadata jsonb
    ) RETURNS boolean LANGUAGE sql IMMUTABLE
SET search_path TO '' AS $function$
SELECT COALESCE(
        CASE
            WHEN p_role NOT IN ('admin', 'client') THEN false -- Events enabled for both roles.
            WHEN p_event_type IN (
                'project.created',
                'project.completed',
                'member.assigned',
                'delivery.created',
                'delivery.delivered',
                'meeting.created',
                'meeting.confirmed',
                'meeting.rejected',
                'meeting.rescheduled',
                'meeting.change_rejected',
                'meeting.reminder',
                'meeting.completed',
                'payment.recorded',
                'finance.fully_paid',
                'finance.credit_generated'
            ) THEN true -- Project status changes.
            WHEN p_event_type = 'meeting.cancelled' THEN p_metadata->>'action' = 'cancel'
            AND p_metadata->>'request_status' = 'approved'
            WHEN p_event_type = 'project.status_changed' THEN CASE
                WHEN p_metadata->>'new_status' = 'completed' THEN true
                ELSE p_role = 'client'
            END -- Client-only emails.
            WHEN p_event_type IN (
                'project.progress_updated',
                'delivery.updated'
            ) THEN p_role = 'client' -- Administrator-only emails.
            WHEN p_event_type IN (
                'task.assigned',
                'task.reassigned',
                'meeting.reschedule_requested'
            ) THEN p_role = 'admin' -- Additional services only.
            WHEN p_event_type = 'service.created' THEN p_metadata->>'type' = 'additional' -- Everything else is portal-only.
            ELSE false
        END,
        false
    );
$function$;
CREATE OR REPLACE FUNCTION public.ds_create_company_with_team(
        p_company_name text,
        p_project_name text,
        p_service_type text,
        p_currency project_currency,
        p_initial_amount numeric,
        p_administrator_ids uuid [],
        p_company_logo_url text DEFAULT NULL::text,
        p_company_address text DEFAULT NULL::text,
        p_company_city text DEFAULT NULL::text,
        p_project_description text DEFAULT NULL::text,
        p_included_scope text DEFAULT NULL::text,
        p_excluded_scope text DEFAULT NULL::text,
        p_status project_status DEFAULT 'pending'::project_status
    ) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_result jsonb;
v_id uuid;
BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
    WHERE NOT EXISTS (
            SELECT 1
            FROM public.ds_list_project_creation_admins() e
            WHERE e.id = a.id
        )
) THEN RAISE EXCEPTION 'Invalid administrator' USING ERRCODE = '22023';
END IF;
v_result := public.ds_create_company_with_budget(
    p_company_name,
    p_project_name,
    p_service_type,
    p_currency,
    p_initial_amount,
    p_company_logo_url,
    p_company_address,
    p_company_city,
    p_project_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
FOR v_id IN
SELECT DISTINCT a.id
FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
WHERE a.id IS DISTINCT
FROM auth.uid() LOOP PERFORM public.ds_assign_project_member((v_result->>'project_id')::uuid, v_id);
END LOOP;
-- Consolidate only events belonging to this newly created project.
DELETE FROM public.notifications AS n
WHERE n.project_id = (v_result->>'project_id')::uuid
    AND n.event_type = 'member.assigned'
    AND n.actor_id = auth.uid()
    AND n.entity_type = 'project_member'
    AND EXISTS (
        SELECT 1
        FROM public.project_members pm
        WHERE pm.id = n.entity_id
            AND pm.project_id = n.project_id
            AND pm.user_id = ANY(p_administrator_ids)
    );
PERFORM public.ds_add_notification_recipients(n.id)
FROM public.notifications n
WHERE n.project_id = (v_result->>'project_id')::uuid
    AND n.event_key = 'project.created:' || (v_result->>'project_id')
    AND n.event_type = 'project.created';
IF NOT FOUND THEN RAISE EXCEPTION 'Missing project creation notification';
END IF;
RETURN v_result;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_create_project_with_team(
        p_company_id uuid,
        p_name text,
        p_service_type text,
        p_currency project_currency,
        p_initial_amount numeric,
        p_administrator_ids uuid [],
        p_description text DEFAULT NULL::text,
        p_included_scope text DEFAULT NULL::text,
        p_excluded_scope text DEFAULT NULL::text,
        p_status project_status DEFAULT 'pending'::project_status
    ) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_result jsonb;
v_id uuid;
BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
    WHERE NOT EXISTS (
            SELECT 1
            FROM public.ds_list_project_creation_admins() e
            WHERE e.id = a.id
        )
) THEN RAISE EXCEPTION 'Invalid administrator' USING ERRCODE = '22023';
END IF;
v_result := public.ds_create_project_with_budget(
    p_company_id,
    p_name,
    p_service_type,
    p_currency,
    p_initial_amount,
    p_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
FOR v_id IN
SELECT DISTINCT a.id
FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
WHERE a.id IS DISTINCT
FROM auth.uid() LOOP PERFORM public.ds_assign_project_member((v_result->>'project_id')::uuid, v_id);
END LOOP;
-- Consolidate only events belonging to this newly created project.
DELETE FROM public.notifications AS n
WHERE n.project_id = (v_result->>'project_id')::uuid
    AND n.event_type = 'member.assigned'
    AND n.actor_id = auth.uid()
    AND n.entity_type = 'project_member'
    AND EXISTS (
        SELECT 1
        FROM public.project_members pm
        WHERE pm.id = n.entity_id
            AND pm.project_id = n.project_id
            AND pm.user_id = ANY(p_administrator_ids)
    );
PERFORM public.ds_add_notification_recipients(n.id)
FROM public.notifications n
WHERE n.project_id = (v_result->>'project_id')::uuid
    AND n.event_key = 'project.created:' || (v_result->>'project_id')
    AND n.event_type = 'project.created';
IF NOT FOUND THEN RAISE EXCEPTION 'Missing project creation notification';
END IF;
RETURN v_result;
END;
$function$;
DO $$ BEGIN IF (
    SELECT count(*)
    FROM information_schema.tables
    WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
) <> 13 THEN RAISE EXCEPTION 'Expected 13 public tables';
END IF;
END $$;
COMMIT;