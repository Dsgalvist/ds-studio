-- ============================================================
-- D/S STUDIO
-- Migration: Notifications Business Events
-- Phase: 6.2
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. BUSINESS EVENT HELPER
-- ============================================================
-- Generates a unique key for each meaningful event.
--
-- Repeated legitimate transitions must generate new events.
-- No timestamp-based event key collisions.
-- ============================================================
CREATE FUNCTION public.ds_emit_business_event(
    p_project_id UUID,
    p_event_type TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_metadata JSONB DEFAULT '{}'::JSONB
) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_event_key TEXT;
BEGIN v_event_key := p_event_type || ':' || p_entity_id::TEXT || ':' || pg_catalog.gen_random_uuid()::TEXT;
RETURN public.ds_emit_notification(
    p_project_id,
    p_event_type,
    p_entity_type,
    p_entity_id,
    v_event_key,
    p_metadata
);
END;
$$;
-- ============================================================
-- 02. COMPANY EVENTS
-- ============================================================
-- A company may contain multiple projects.
-- Company changes generate one event per affected project.
-- ============================================================
CREATE FUNCTION public.ds_notify_company_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project RECORD;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
BEGIN IF OLD.name IS DISTINCT
FROM NEW.name THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'name'
    );
END IF;
IF OLD.logo_url IS DISTINCT
FROM NEW.logo_url THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'logo_url'
    );
END IF;
IF OLD.address IS DISTINCT
FROM NEW.address THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'address'
    );
END IF;
IF OLD.city IS DISTINCT
FROM NEW.city THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'city'
    );
END IF;
IF pg_catalog.cardinality(v_changed_fields) = 0 THEN RETURN NEW;
END IF;
FOR v_project IN
SELECT p.id
FROM public.projects AS p
WHERE p.company_id = NEW.id
ORDER BY p.id LOOP PERFORM public.ds_emit_business_event(
        v_project.id,
        'company.updated',
        'company',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'name',
            NEW.name,
            'changed_fields',
            v_changed_fields
        )
    );
END LOOP;
RETURN NEW;
END;
$$;
-- ============================================================
-- 03. PROJECT EVENTS
-- ============================================================
-- Project creation is handled by the membership trigger.
-- This guarantees that the initial recipient already exists.
-- ============================================================
CREATE FUNCTION public.ds_notify_project_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_changed_fields TEXT [] := ARRAY []::TEXT [];
BEGIN -- Project status changes.
IF OLD.status IS DISTINCT
FROM NEW.status THEN PERFORM public.ds_emit_business_event(
        NEW.id,
        'project.status_changed',
        'project',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'name',
            NEW.name,
            'previous_status',
            OLD.status,
            'new_status',
            NEW.status
        )
    );
END IF;
-- General project information.
IF OLD.name IS DISTINCT
FROM NEW.name THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'name'
    );
END IF;
IF OLD.service_type IS DISTINCT
FROM NEW.service_type THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'service_type'
    );
END IF;
IF OLD.description IS DISTINCT
FROM NEW.description THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'description'
    );
END IF;
IF OLD.included_scope IS DISTINCT
FROM NEW.included_scope THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'included_scope'
    );
END IF;
IF OLD.excluded_scope IS DISTINCT
FROM NEW.excluded_scope THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'excluded_scope'
    );
END IF;
IF OLD.currency IS DISTINCT
FROM NEW.currency THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'currency'
    );
END IF;
IF pg_catalog.cardinality(v_changed_fields) > 0 THEN PERFORM public.ds_emit_business_event(
    NEW.id,
    'project.updated',
    'project',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'name',
        NEW.name,
        'changed_fields',
        v_changed_fields
    )
);
END IF;
RETURN NEW;
END;
$$;
-- ============================================================
-- 04. PROJECT MEMBERSHIP EVENTS
-- ============================================================
CREATE FUNCTION public.ds_notify_member_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project public.projects %ROWTYPE;
v_member_name TEXT;
v_member_role public.studio_role;
v_event_type TEXT;
BEGIN
SELECT p.* INTO STRICT v_project
FROM public.projects AS p
WHERE p.id = NEW.project_id;
SELECT pr.full_name,
    pr.role INTO STRICT v_member_name,
    v_member_role
FROM public.profiles AS pr
WHERE pr.id = NEW.user_id;
-- New membership.
IF TG_OP = 'INSERT' THEN IF NOT NEW.is_active THEN RETURN NEW;
END IF;
-- The creator's initial membership represents
-- the completion of project creation.
IF NEW.user_id = v_project.created_by
AND NOT EXISTS (
    SELECT 1
    FROM public.project_members AS pm
    WHERE pm.project_id = NEW.project_id
        AND pm.id <> NEW.id
) THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'project.created',
    'project',
    NEW.project_id,
    'project.created:' || NEW.project_id::TEXT,
    pg_catalog.jsonb_build_object(
        'name',
        v_project.name,
        'service_type',
        v_project.service_type,
        'currency',
        v_project.currency,
        'status',
        v_project.status
    )
);
RETURN NEW;
END IF;
v_event_type := 'member.assigned';
ELSIF TG_OP = 'UPDATE' THEN IF OLD.is_active IS NOT DISTINCT
FROM NEW.is_active THEN RETURN NEW;
END IF;
IF NEW.is_active THEN v_event_type := 'member.reactivated';
ELSE v_event_type := 'member.revoked';
END IF;
END IF;
PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'project_member',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'user_id',
        NEW.user_id,
        'full_name',
        v_member_name,
        'role',
        v_member_role,
        'is_active',
        NEW.is_active
    )
);
RETURN NEW;
END;
$$;
-- ============================================================
-- 05. TASK EVENTS
-- ============================================================
CREATE FUNCTION public.ds_notify_task_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_changed_fields TEXT [] := ARRAY []::TEXT [];
v_event_type TEXT;
BEGIN -- New task.
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'task.created',
    'task',
    NEW.id,
    'task.created:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'status',
        NEW.status,
        'priority',
        NEW.priority,
        'assigned_to',
        NEW.assigned_to
    )
);
RETURN NEW;
END IF;
-- Task status.
IF OLD.status IS DISTINCT
FROM NEW.status THEN PERFORM public.ds_emit_business_event(
        NEW.project_id,
        'task.status_changed',
        'task',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'title',
            NEW.title,
            'previous_status',
            OLD.status,
            'new_status',
            NEW.status
        )
    );
END IF;
-- Task priority.
IF OLD.priority IS DISTINCT
FROM NEW.priority THEN PERFORM public.ds_emit_business_event(
        NEW.project_id,
        'task.priority_changed',
        'task',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'title',
            NEW.title,
            'previous_priority',
            OLD.priority,
            'new_priority',
            NEW.priority
        )
    );
END IF;
-- Task assignment.
IF OLD.assigned_to IS DISTINCT
FROM NEW.assigned_to THEN IF NEW.assigned_to IS NULL THEN v_event_type := 'task.unassigned';
ELSE v_event_type := 'task.assigned';
END IF;
PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'task',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'previous_assignee',
        OLD.assigned_to,
        'new_assignee',
        NEW.assigned_to
    )
);
END IF;
-- Task information.
IF OLD.title IS DISTINCT
FROM NEW.title THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'title'
    );
END IF;
IF OLD.description IS DISTINCT
FROM NEW.description THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'description'
    );
END IF;
IF pg_catalog.cardinality(v_changed_fields) > 0 THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'task.updated',
    'task',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'changed_fields',
        v_changed_fields
    )
);
END IF;
RETURN NEW;
END;
$$;
-- ============================================================
-- 06. TIME TRACKING EVENTS
-- ============================================================
-- No events for timer start, pause or resume.
--
-- Shared notifications must not expose:
--   - Individual duration
--   - Private descriptions
--   - Individual working timestamps
--   - Individual time-entry history
-- ============================================================
CREATE FUNCTION public.ds_notify_time_entry_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_event_type TEXT;
v_event_key TEXT;
BEGIN IF NEW.status <> 'completed' THEN RETURN NEW;
END IF;
IF TG_OP = 'INSERT' THEN v_event_type := 'time_entry.recorded';
ELSIF TG_OP = 'UPDATE' THEN IF OLD.status <> 'completed' THEN v_event_type := 'time_entry.recorded';
ELSIF OLD.duration_seconds IS DISTINCT
FROM NEW.duration_seconds
    OR OLD.worked_on IS DISTINCT
FROM NEW.worked_on
    OR OLD.description IS DISTINCT
FROM NEW.description THEN v_event_type := 'time_entry.updated';
ELSE RETURN NEW;
END IF;
END IF;
SELECT t.project_id INTO STRICT v_project_id
FROM public.tasks AS t
WHERE t.id = NEW.task_id;
-- Shared event contains only project-level information.
-- The underlying private time-entry identifier is not
-- exposed as the notification entity.
IF v_event_type = 'time_entry.recorded' THEN v_event_key := 'time_entry.recorded:' || NEW.id::TEXT;
PERFORM public.ds_emit_notification(
    v_project_id,
    v_event_type,
    'project',
    v_project_id,
    v_event_key,
    '{}'::JSONB
);
ELSE PERFORM public.ds_emit_business_event(
    v_project_id,
    v_event_type,
    'project',
    v_project_id,
    '{}'::JSONB
);
END IF;
RETURN NEW;
END;
$$;
-- ============================================================
-- 07. DELIVERY EVENTS
-- ============================================================
CREATE FUNCTION public.ds_notify_delivery_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_event_type TEXT;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
BEGIN -- New delivery.
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'delivery.created',
    'delivery',
    NEW.id,
    'delivery.created:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'status',
        NEW.status,
        'scheduled_at',
        NEW.scheduled_at
    )
);
RETURN NEW;
END IF;
-- Status transitions and scheduling.
IF OLD.status IS DISTINCT
FROM NEW.status THEN CASE
        NEW.status
        WHEN 'scheduled' THEN v_event_type := 'delivery.scheduled';
WHEN 'delivered' THEN v_event_type := 'delivery.delivered';
WHEN 'cancelled' THEN v_event_type := 'delivery.cancelled';
ELSE v_event_type := 'delivery.updated';
END CASE
;
ELSIF OLD.scheduled_at IS DISTINCT
FROM NEW.scheduled_at THEN v_event_type := 'delivery.rescheduled';
END IF;
IF v_event_type IS NOT NULL THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'delivery',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'previous_status',
        OLD.status,
        'new_status',
        NEW.status,
        'previous_scheduled_at',
        OLD.scheduled_at,
        'scheduled_at',
        NEW.scheduled_at,
        'delivered_at',
        NEW.delivered_at
    )
);
END IF;
-- General delivery information.
IF OLD.title IS DISTINCT
FROM NEW.title THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'title'
    );
END IF;
IF OLD.description IS DISTINCT
FROM NEW.description THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'description'
    );
END IF;
IF pg_catalog.cardinality(v_changed_fields) > 0 THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'delivery.updated',
    'delivery',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'changed_fields',
        v_changed_fields
    )
);
END IF;
RETURN NEW;
END;
$$;
-- ============================================================
-- 08. PROFILE EVENTS
-- ============================================================
-- Only changes to shared display information are notified.
--
-- No phone numbers, addresses, cities, emails, passwords
-- or private contact information are included.
-- ============================================================
CREATE FUNCTION public.ds_notify_profile_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project RECORD;
BEGIN -- Only notify shared display-name changes.
IF OLD.full_name IS NOT DISTINCT
FROM NEW.full_name THEN RETURN NEW;
END IF;
FOR v_project IN
SELECT pm.project_id
FROM public.project_members AS pm
WHERE pm.user_id = NEW.id
    AND pm.is_active = TRUE
ORDER BY pm.project_id LOOP PERFORM public.ds_emit_business_event(
        v_project.project_id,
        'profile.updated',
        'profile',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'full_name',
            NEW.full_name,
            'changed_fields',
            pg_catalog.jsonb_build_array('full_name')
        )
    );
END LOOP;
RETURN NEW;
END;
$$;
-- ============================================================
-- 09. OWNERSHIP AND FUNCTION PRIVILEGES
-- ============================================================
DO $$
DECLARE v_function RECORD;
v_processed INTEGER := 0;
BEGIN FOR v_function IN
SELECT p.oid,
    p.proname,
    pg_catalog.format(
        '%I.%I(%s)',
        n.nspname,
        p.proname,
        pg_catalog.pg_get_function_identity_arguments(p.oid)
    ) AS signature
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND p.proname IN (
        'ds_emit_business_event',
        'ds_notify_company_changes',
        'ds_notify_project_changes',
        'ds_notify_member_changes',
        'ds_notify_task_changes',
        'ds_notify_time_entry_changes',
        'ds_notify_delivery_changes',
        'ds_notify_profile_changes'
    ) LOOP EXECUTE pg_catalog.format(
        'ALTER FUNCTION %s OWNER TO postgres',
        v_function.signature
    );
EXECUTE pg_catalog.format(
    'REVOKE ALL PRIVILEGES ON FUNCTION %s
             FROM PUBLIC, anon, authenticated, service_role',
    v_function.signature
);
IF pg_catalog.has_function_privilege(
    'anon',
    v_function.oid,
    'EXECUTE'
)
OR pg_catalog.has_function_privilege(
    'authenticated',
    v_function.oid,
    'EXECUTE'
)
OR pg_catalog.has_function_privilege(
    'service_role',
    v_function.oid,
    'EXECUTE'
) THEN RAISE EXCEPTION 'Unexpected business event privileges: %',
v_function.proname;
END IF;
v_processed := v_processed + 1;
END LOOP;
IF v_processed <> 8 THEN RAISE EXCEPTION 'Expected 8 business event functions, found %',
v_processed;
END IF;
RAISE NOTICE 'Business event functions secured: %',
v_processed;
END;
$$;
-- ============================================================
-- 10. COMPANY TRIGGER
-- ============================================================
CREATE TRIGGER companies_notify_changes
AFTER
UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.ds_notify_company_changes();
-- ============================================================
-- 11. PROJECT TRIGGER
-- ============================================================
CREATE TRIGGER projects_notify_changes
AFTER
UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.ds_notify_project_changes();
-- ============================================================
-- 12. PROJECT MEMBERSHIP TRIGGER
-- ============================================================
CREATE TRIGGER project_members_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.project_members FOR EACH ROW EXECUTE FUNCTION public.ds_notify_member_changes();
-- ============================================================
-- 13. TASK TRIGGER
-- ============================================================
CREATE TRIGGER tasks_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.ds_notify_task_changes();
-- ============================================================
-- 14. TIME TRACKING TRIGGER
-- ============================================================
CREATE TRIGGER time_entries_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.time_entries FOR EACH ROW EXECUTE FUNCTION public.ds_notify_time_entry_changes();
-- ============================================================
-- 15. DELIVERY TRIGGER
-- ============================================================
CREATE TRIGGER deliveries_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.deliveries FOR EACH ROW EXECUTE FUNCTION public.ds_notify_delivery_changes();
-- ============================================================
-- 16. PROFILE TRIGGER
-- ============================================================
CREATE TRIGGER profiles_notify_changes
AFTER
UPDATE OF full_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.ds_notify_profile_changes();
-- ============================================================
-- 17. FUNCTION DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_emit_business_event(
    UUID,
    TEXT,
    TEXT,
    UUID,
    JSONB
) IS 'Internal helper that generates unique notification keys for repeatable business events.';
COMMENT ON FUNCTION public.ds_notify_company_changes() IS 'Emits company update events for associated projects.';
COMMENT ON FUNCTION public.ds_notify_project_changes() IS 'Emits meaningful project information and status changes.';
COMMENT ON FUNCTION public.ds_notify_member_changes() IS 'Emits project creation and membership lifecycle events.';
COMMENT ON FUNCTION public.ds_notify_task_changes() IS 'Emits task creation, assignment, status, priority and information events.';
COMMENT ON FUNCTION public.ds_notify_time_entry_changes() IS 'Emits privacy-aware project-level events for completed time entries.';
COMMENT ON FUNCTION public.ds_notify_delivery_changes() IS 'Emits delivery lifecycle and scheduling events.';
COMMENT ON FUNCTION public.ds_notify_profile_changes() IS 'Emits shared profile display-name changes without private contact information.';
-- ============================================================
-- 18. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_unsafe_functions INTEGER;
v_trigger_count INTEGER;
BEGIN
SELECT COUNT(*) INTO v_unsafe_functions
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND pg_catalog.left(p.proname, 3) = 'ds_'
    AND (
        NOT p.prosecdef
        OR pg_catalog.pg_get_userbyid(p.proowner) <> 'postgres'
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
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.unnest(p.proconfig) AS cfg(setting)
            WHERE cfg.setting IN (
                    'search_path=',
                    'search_path=""'
                )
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
    );
IF v_unsafe_functions > 0 THEN RAISE EXCEPTION 'Business event security audit failed: %',
v_unsafe_functions;
END IF;
SELECT COUNT(*) INTO v_trigger_count
FROM pg_catalog.pg_trigger AS t
    INNER JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
    AND NOT t.tgisinternal
    AND t.tgname IN (
        'companies_notify_changes',
        'projects_notify_changes',
        'project_members_notify_changes',
        'tasks_notify_changes',
        'time_entries_notify_changes',
        'deliveries_notify_changes',
        'profiles_notify_changes'
    );
IF v_trigger_count <> 7 THEN RAISE EXCEPTION 'Expected 7 business event triggers, found %',
v_trigger_count;
END IF;
RAISE NOTICE 'Business event triggers installed: %',
v_trigger_count;
RAISE NOTICE 'Business events security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF NOTIFICATIONS BUSINESS EVENTS
-- ============================================================