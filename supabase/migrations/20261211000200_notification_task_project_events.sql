BEGIN;
CREATE OR REPLACE FUNCTION public.ds_notify_task_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_changed_fields TEXT [] := ARRAY []::TEXT [];
v_event_type TEXT;
BEGIN IF TG_OP = 'DELETE' THEN PERFORM public.ds_emit_business_event(
    OLD.project_id,
    'task.deleted',
    'task',
    OLD.id,
    pg_catalog.jsonb_build_object('title', OLD.title)
);
RETURN OLD;
END IF;
-- New task.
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
IF NEW.assigned_to IS NOT NULL THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'task.assigned',
    'task',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'new_assignee',
        NEW.assigned_to
    )
);
END IF;
RETURN NEW;
END IF;
-- Task status.
IF OLD.status IS DISTINCT
FROM NEW.status THEN PERFORM public.ds_emit_business_event(
        NEW.project_id,
        CASE
            WHEN NEW.status = 'done' THEN 'task.completed'
            ELSE 'task.status_changed'
        END,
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
ELSIF OLD.assigned_to IS NOT NULL THEN v_event_type := 'task.reassigned';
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_notify_project_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_changed_fields TEXT [] := ARRAY []::TEXT [];
BEGIN -- Project status changes.
IF OLD.status IS DISTINCT
FROM NEW.status THEN PERFORM public.ds_emit_business_event(
        NEW.id,
        CASE
            WHEN NEW.status::text = 'completed' THEN 'project.completed'
            ELSE 'project.status_changed'
        END,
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_notify_time_entry_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_project_id UUID;
v_event_type TEXT;
v_event_key TEXT;
BEGIN IF TG_OP = 'DELETE' THEN IF OLD.status = 'completed' THEN
SELECT t.project_id INTO STRICT v_project_id
FROM public.tasks t
WHERE t.id = OLD.task_id;
PERFORM public.ds_emit_business_event(
    v_project_id,
    'time_entry.deleted',
    'project',
    v_project_id,
    '{}'::jsonb
);
END IF;
RETURN OLD;
END IF;
IF NEW.status <> 'completed' THEN RETURN NEW;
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_notify_meeting_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_event_type TEXT;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
v_has_pending_change BOOLEAN := FALSE;
BEGIN -- ========================================================
-- NEW MEETING
-- ========================================================
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'meeting.created',
    'meeting',
    NEW.id,
    'meeting.created:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'status',
        NEW.status,
        'scheduled_at',
        NEW.scheduled_at,
        'duration_minutes',
        NEW.duration_minutes
    )
);
RETURN NEW;
END IF;
-- ========================================================
-- DETECT PENDING CHANGE REQUEST
-- ========================================================
-- The existing meeting business RPC updates the meeting
-- before marking its change request as approved.
--
-- Suppress the meeting-level event during this operation.
-- The change-request trigger will emit the final event.
-- ========================================================
IF OLD.status = 'confirmed' THEN IF NEW.status = 'cancelled'
OR OLD.scheduled_at IS DISTINCT
FROM NEW.scheduled_at
    OR OLD.duration_minutes IS DISTINCT
FROM NEW.duration_minutes
    OR OLD.meeting_url IS DISTINCT
FROM NEW.meeting_url
    OR OLD.meeting_mode IS DISTINCT
FROM NEW.meeting_mode
    OR OLD.meeting_location IS DISTINCT
FROM NEW.meeting_location THEN
SELECT EXISTS (
        SELECT 1
        FROM public.meeting_change_requests AS mcr
        WHERE mcr.meeting_id = NEW.id
            AND mcr.status = 'pending'
    ) INTO v_has_pending_change;
IF v_has_pending_change THEN RETURN NEW;
END IF;
END IF;
END IF;
-- ========================================================
-- STATUS TRANSITIONS
-- ========================================================
IF OLD.status IS DISTINCT
FROM NEW.status THEN CASE
        NEW.status
        WHEN 'confirmed' THEN v_event_type := 'meeting.confirmed';
WHEN 'rejected' THEN v_event_type := 'meeting.rejected';
WHEN 'cancelled' THEN v_event_type := 'meeting.cancelled';
WHEN 'completed' THEN v_event_type := 'meeting.completed';
WHEN 'no_show' THEN v_event_type := 'meeting.no_show';
WHEN 'analyzed' THEN v_event_type := NULL;
ELSE v_event_type := NULL;
END CASE
;
IF OLD.status IN ('completed', 'no_show')
AND NEW.status IN ('completed', 'no_show') THEN v_event_type := 'meeting.outcome_corrected';
END IF;
IF v_event_type IS NOT NULL THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'meeting',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'previous_status',
        OLD.status,
        'new_status',
        NEW.status,
        'scheduled_at',
        NEW.scheduled_at,
        'duration_minutes',
        NEW.duration_minutes
    )
);
END IF;
RETURN NEW;
END IF;
-- ========================================================
-- PENDING MEETING INFORMATION
-- ========================================================
IF OLD.status = 'pending'
AND NEW.status = 'pending' THEN IF OLD.title IS DISTINCT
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
IF OLD.scheduled_at IS DISTINCT
FROM NEW.scheduled_at THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'scheduled_at'
    );
END IF;
IF OLD.duration_minutes IS DISTINCT
FROM NEW.duration_minutes THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'duration_minutes'
    );
END IF;
IF OLD.meeting_url IS DISTINCT
FROM NEW.meeting_url THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'meeting_url'
    );
END IF;
IF OLD.meeting_mode IS DISTINCT
FROM NEW.meeting_mode THEN v_changed_fields := array_append(v_changed_fields, 'meeting_mode');
END IF;
IF OLD.meeting_location IS DISTINCT
FROM NEW.meeting_location THEN v_changed_fields := array_append(v_changed_fields, 'meeting_location');
END IF;
IF pg_catalog.cardinality(v_changed_fields) > 0 THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'meeting.updated',
    'meeting',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'changed_fields',
        v_changed_fields,
        'scheduled_at',
        NEW.scheduled_at,
        'duration_minutes',
        NEW.duration_minutes
    )
);
END IF;
END IF;
-- ========================================================
-- PRIVATE NOTES
-- ========================================================
-- Changes to notes, updated_at and response metadata
-- alone do not generate shared notifications.
-- ========================================================
RETURN NEW;
END;
$function$;
-- Compare the actual rounded progress before and after each task operation.
CREATE OR REPLACE FUNCTION public.ds_notify_task_progress() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE pid uuid;
total bigint;
done bigint;
old_total bigint;
old_done bigint;
before_pct numeric;
after_pct numeric;
BEGIN IF TG_OP = 'UPDATE' THEN IF OLD.status IS NOT DISTINCT
FROM NEW.status THEN RETURN NEW;
END IF;
END IF;
IF TG_OP = 'DELETE' THEN pid := OLD.project_id;
ELSE pid := NEW.project_id;
END IF;
SELECT count(*),
    count(*) FILTER (
        WHERE status = 'done'
    ) INTO total,
    done
FROM public.tasks
WHERE project_id = pid;
old_total := total;
old_done := done;
IF TG_OP = 'INSERT' THEN old_total := total - 1;
old_done := done - CASE
    WHEN NEW.status = 'done' THEN 1
    ELSE 0
END;
ELSIF TG_OP = 'DELETE' THEN old_total := total + 1;
old_done := done + CASE
    WHEN OLD.status = 'done' THEN 1
    ELSE 0
END;
ELSE old_done := done - CASE
    WHEN NEW.status = 'done' THEN 1
    ELSE 0
END + CASE
    WHEN OLD.status = 'done' THEN 1
    ELSE 0
END;
END IF;
before_pct := CASE
    WHEN old_total = 0 THEN 0
    ELSE round(old_done::numeric * 100 / old_total, 2)
END;
after_pct := CASE
    WHEN total = 0 THEN 0
    ELSE round(done::numeric * 100 / total, 2)
END;
IF before_pct <> after_pct THEN PERFORM public.ds_emit_business_event(
    pid,
    'project.progress_updated',
    'project',
    pid,
    jsonb_build_object(
        'previous_percentage',
        before_pct,
        'new_percentage',
        after_pct
    )
);
END IF;
IF TG_OP = 'DELETE' THEN RETURN OLD;
END IF;
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_notify_task_progress()
FROM PUBLIC,
    anon,
    authenticated;
DROP TRIGGER IF EXISTS tasks_notify_progress ON public.tasks;
CREATE TRIGGER tasks_notify_progress
AFTER
INSERT
    OR
UPDATE OF status
    OR DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.ds_notify_task_progress();
DROP TRIGGER tasks_notify_changes ON public.tasks;
CREATE TRIGGER tasks_notify_changes
AFTER
INSERT
    OR
UPDATE
    OR DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.ds_notify_task_changes();
DROP TRIGGER time_entries_notify_changes ON public.time_entries;
CREATE TRIGGER time_entries_notify_changes
AFTER
INSERT
    OR
UPDATE
    OR DELETE ON public.time_entries FOR EACH ROW EXECUTE FUNCTION public.ds_notify_time_entry_changes();
COMMIT;