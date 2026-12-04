-- ============================================================
-- D/S STUDIO
-- Migration: Notifications Meeting Events
-- Phase: 6.3
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. MEETING EVENTS
-- ============================================================
-- Handles:
--   - Initial meeting proposals
--   - Pending meeting updates
--   - Initial approval and rejection
--   - Direct pending cancellation
--   - Meeting outcomes
--
-- Approved change requests are handled separately.
-- Private meeting notes are never included.
-- ============================================================
CREATE FUNCTION public.ds_notify_meeting_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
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
FROM NEW.meeting_url THEN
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
WHEN 'analyzed' THEN v_event_type := 'meeting.analyzed';
ELSE v_event_type := NULL;
END CASE
;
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
$$;
-- ============================================================
-- 02. MEETING CHANGE REQUEST EVENTS
-- ============================================================
-- Handles bilateral change-request lifecycle:
--
--   pending -> approved
--   pending -> rejected
--   pending -> cancelled
--
-- Action is stored inside proposed_changes JSONB.
-- Supported actions: reschedule, cancel.
-- ============================================================
CREATE FUNCTION public.ds_notify_meeting_change_requests() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
v_action TEXT;
v_event_type TEXT;
v_event_key TEXT;
v_metadata JSONB;
BEGIN
SELECT m.* INTO STRICT v_meeting
FROM public.meetings AS m
WHERE m.id = NEW.meeting_id;
v_action := NEW.proposed_changes->>'action';
IF v_action IS NULL
OR v_action NOT IN (
    'reschedule',
    'cancel'
) THEN RAISE EXCEPTION 'Invalid meeting change notification action' USING ERRCODE = '22023';
END IF;
-- ========================================================
-- BASE SHARED METADATA
-- ========================================================
-- Excludes:
--   - Private meeting notes
--   - Request reason
--   - Meeting URL
--   - Full proposed_changes payload
-- ========================================================
v_metadata := pg_catalog.jsonb_build_object(
    'meeting_id',
    v_meeting.id,
    'title',
    v_meeting.title,
    'request_id',
    NEW.id,
    'action',
    v_action,
    'request_status',
    NEW.status
);
-- ========================================================
-- NEW CHANGE REQUEST
-- ========================================================
IF TG_OP = 'INSERT' THEN IF NEW.status <> 'pending' THEN RETURN NEW;
END IF;
IF v_action = 'reschedule' THEN v_event_type := 'meeting.reschedule_requested';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'current_scheduled_at',
    v_meeting.scheduled_at,
    'current_duration_minutes',
    v_meeting.duration_minutes,
    'proposed_scheduled_at',
    NEW.proposed_changes->'scheduled_at',
    'proposed_duration_minutes',
    NEW.proposed_changes->'duration_minutes'
);
ELSE v_event_type := 'meeting.cancellation_requested';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'scheduled_at',
    v_meeting.scheduled_at
);
END IF;
v_event_key := v_event_type || ':' || NEW.id::TEXT;
PERFORM public.ds_emit_notification(
    v_meeting.project_id,
    v_event_type,
    'meeting_change_request',
    NEW.id,
    v_event_key,
    v_metadata
);
RETURN NEW;
END IF;
-- ========================================================
-- IGNORE NO-OP UPDATES
-- ========================================================
IF OLD.status IS NOT DISTINCT
FROM NEW.status THEN RETURN NEW;
END IF;
IF OLD.status <> 'pending' THEN RETURN NEW;
END IF;
-- ========================================================
-- APPROVED CHANGE REQUEST
-- ========================================================
IF NEW.status = 'approved' THEN IF v_action = 'reschedule' THEN IF v_meeting.status <> 'confirmed' THEN RAISE EXCEPTION 'Approved reschedule requires a confirmed meeting';
END IF;
v_event_type := 'meeting.rescheduled';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'meeting_status',
    v_meeting.status,
    'scheduled_at',
    v_meeting.scheduled_at,
    'duration_minutes',
    v_meeting.duration_minutes
);
ELSE IF v_meeting.status <> 'cancelled' THEN RAISE EXCEPTION 'Approved cancellation requires a cancelled meeting';
END IF;
v_event_type := 'meeting.cancelled';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'meeting_status',
    v_meeting.status,
    'scheduled_at',
    v_meeting.scheduled_at
);
END IF;
-- ========================================================
-- REJECTED CHANGE REQUEST
-- ========================================================
ELSIF NEW.status = 'rejected' THEN v_event_type := 'meeting.change_rejected';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'meeting_status',
    v_meeting.status,
    'scheduled_at',
    v_meeting.scheduled_at,
    'duration_minutes',
    v_meeting.duration_minutes
);
-- ========================================================
-- WITHDRAWN CHANGE REQUEST
-- ========================================================
ELSIF NEW.status = 'cancelled' THEN v_event_type := 'meeting.change_withdrawn';
v_metadata := v_metadata || pg_catalog.jsonb_build_object(
    'meeting_status',
    v_meeting.status
);
ELSE RETURN NEW;
END IF;
-- Each request can reach its final state only once
-- through the existing authorized business functions.
v_event_key := v_event_type || ':' || NEW.id::TEXT;
PERFORM public.ds_emit_notification(
    v_meeting.project_id,
    v_event_type,
    'meeting_change_request',
    NEW.id,
    v_event_key,
    v_metadata
);
RETURN NEW;
END;
$$;
-- ============================================================
-- 03. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_notify_meeting_changes() OWNER TO postgres;
ALTER FUNCTION public.ds_notify_meeting_change_requests() OWNER TO postgres;
-- ============================================================
-- 04. FUNCTION PRIVILEGES
-- ============================================================
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_notify_meeting_changes()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_notify_meeting_change_requests()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 05. MEETING TRIGGER
-- ============================================================
CREATE TRIGGER meetings_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.ds_notify_meeting_changes();
-- ============================================================
-- 06. MEETING CHANGE REQUEST TRIGGER
-- ============================================================
CREATE TRIGGER meeting_change_requests_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.meeting_change_requests FOR EACH ROW EXECUTE FUNCTION public.ds_notify_meeting_change_requests();
-- ============================================================
-- 07. FUNCTION DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_notify_meeting_changes() IS 'Emits meeting lifecycle notifications while excluding private notes and suppressing duplicate events during approved change requests.';
COMMENT ON FUNCTION public.ds_notify_meeting_change_requests() IS 'Emits bilateral meeting change request events for proposals, approvals, rejections and withdrawals.';
-- ============================================================
-- 08. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_function_count INTEGER;
v_unsafe_functions INTEGER;
v_trigger_count INTEGER;
BEGIN
SELECT COUNT(*) INTO v_function_count
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND p.proname IN (
        'ds_notify_meeting_changes',
        'ds_notify_meeting_change_requests'
    );
IF v_function_count <> 2 THEN RAISE EXCEPTION 'Expected 2 meeting event functions, found %',
v_function_count;
END IF;
SELECT COUNT(*) INTO v_unsafe_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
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
IF v_unsafe_functions > 0 THEN RAISE EXCEPTION 'Meeting event security audit failed: %',
v_unsafe_functions;
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
        AND p.proname IN (
            'ds_notify_meeting_changes',
            'ds_notify_meeting_change_requests'
        )
        AND pg_catalog.has_function_privilege(
            'authenticated',
            p.oid,
            'EXECUTE'
        )
) THEN RAISE EXCEPTION 'Meeting event functions must be internal';
END IF;
SELECT COUNT(*) INTO v_trigger_count
FROM pg_catalog.pg_trigger AS t
    INNER JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND NOT t.tgisinternal
    AND t.tgenabled = 'O'
    AND t.tgname IN (
        'meetings_notify_changes',
        'meeting_change_requests_notify_changes'
    );
IF v_trigger_count <> 2 THEN RAISE EXCEPTION 'Expected 2 meeting event triggers, found %',
v_trigger_count;
END IF;
RAISE NOTICE 'Meeting event functions secured: %',
v_function_count;
RAISE NOTICE 'Meeting event triggers installed: %',
v_trigger_count;
RAISE NOTICE 'Meeting events security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF NOTIFICATIONS MEETING EVENTS
-- ============================================================