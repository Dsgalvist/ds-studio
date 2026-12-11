-- ============================================================
-- D/S STUDIO
-- Migration: Business Time Tracking
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL TIME ENTRY LOCK
-- ============================================================
-- Lock order:
-- 1. Project
-- 2. Task
-- 3. Time entry
--
-- Only the owner of a time entry may modify it.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_own_time_entry(p_entry_id UUID) RETURNS public.time_entries LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_task_id UUID;
v_entry public.time_entries %ROWTYPE;
BEGIN
SELECT te.task_id INTO v_task_id
FROM public.time_entries AS te
WHERE te.id = p_entry_id
    AND te.user_id = auth.uid();
IF NOT FOUND THEN RAISE EXCEPTION 'Time entry not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_task_for_admin(v_task_id);
SELECT te.* INTO v_entry
FROM public.time_entries AS te
WHERE te.id = p_entry_id
    AND te.task_id = v_task_id
    AND te.user_id = auth.uid() FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Time entry not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_entry;
END;
$$;
-- ============================================================
-- 02. START TIMER
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_start_timer(
        p_task_id UUID,
        p_description TEXT DEFAULT NULL,
        p_worked_on DATE DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry_id UUID;
v_now TIMESTAMPTZ;
v_status public.task_status;
BEGIN PERFORM public.ds_lock_task_for_admin(p_task_id);
SELECT t.status INTO v_status
FROM public.tasks AS t
WHERE t.id = p_task_id;
IF v_status = 'done'::public.task_status THEN RAISE EXCEPTION 'Cannot start a timer on a completed task' USING ERRCODE = '23514';
END IF;
IF EXISTS (
    SELECT 1
    FROM public.time_entries AS te
    WHERE te.user_id = auth.uid()
        AND te.status IN ('running', 'paused')
) THEN RAISE EXCEPTION 'User already has an open timer' USING ERRCODE = '23514';
END IF;
v_now := pg_catalog.clock_timestamp();
INSERT INTO public.time_entries (
        task_id,
        user_id,
        description,
        duration_seconds,
        started_at,
        resumed_at,
        ended_at,
        worked_on,
        source,
        status
    )
VALUES (
        p_task_id,
        auth.uid(),
        NULLIF(pg_catalog.btrim(p_description), ''),
        0,
        v_now,
        v_now,
        NULL,
        COALESCE(
            p_worked_on,
            (v_now AT TIME ZONE 'UTC')::DATE
        ),
        'timer',
        'running'
    )
RETURNING id INTO v_entry_id;
RETURN v_entry_id;
END;
$$;
-- ============================================================
-- 03. PAUSE TIMER
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_pause_timer(p_entry_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry public.time_entries %ROWTYPE;
v_now TIMESTAMPTZ;
v_elapsed BIGINT;
BEGIN v_entry := public.ds_lock_own_time_entry(p_entry_id);
IF v_entry.source <> 'timer' THEN RAISE EXCEPTION 'Only timer entries can be paused' USING ERRCODE = '23514';
END IF;
IF v_entry.status = 'paused' THEN RETURN p_entry_id;
END IF;
IF v_entry.status <> 'running' THEN RAISE EXCEPTION 'Only running timers can be paused' USING ERRCODE = '23514';
END IF;
v_now := pg_catalog.clock_timestamp();
v_elapsed := GREATEST(
    0::BIGINT,
    pg_catalog.floor(
        EXTRACT(
            EPOCH
            FROM (v_now - v_entry.resumed_at)
        )
    )::BIGINT
);
UPDATE public.time_entries
SET duration_seconds = v_entry.duration_seconds + v_elapsed,
    resumed_at = NULL,
    status = 'paused'
WHERE id = p_entry_id;
RETURN p_entry_id;
END;
$$;
-- ============================================================
-- 04. RESUME TIMER
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_resume_timer(p_entry_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry public.time_entries %ROWTYPE;
BEGIN v_entry := public.ds_lock_own_time_entry(p_entry_id);
IF v_entry.source <> 'timer' THEN RAISE EXCEPTION 'Only timer entries can be resumed' USING ERRCODE = '23514';
END IF;
IF v_entry.status = 'running' THEN RETURN p_entry_id;
END IF;
IF v_entry.status <> 'paused' THEN RAISE EXCEPTION 'Only paused timers can be resumed' USING ERRCODE = '23514';
END IF;
IF EXISTS (
    SELECT 1
    FROM public.tasks AS t
    WHERE t.id = v_entry.task_id
        AND t.status = 'done'
) THEN RAISE EXCEPTION 'Cannot resume a timer on a completed task' USING ERRCODE = '23514';
END IF;
UPDATE public.time_entries
SET resumed_at = pg_catalog.clock_timestamp(),
    status = 'running'
WHERE id = p_entry_id;
RETURN p_entry_id;
END;
$$;
-- ============================================================
-- 05. STOP AND SAVE TIMER
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_stop_timer(p_entry_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry public.time_entries %ROWTYPE;
v_now TIMESTAMPTZ;
v_duration BIGINT;
BEGIN v_entry := public.ds_lock_own_time_entry(p_entry_id);
IF v_entry.source <> 'timer' THEN RAISE EXCEPTION 'Only timer entries can be stopped' USING ERRCODE = '23514';
END IF;
IF v_entry.status = 'completed' THEN RETURN p_entry_id;
END IF;
v_now := pg_catalog.clock_timestamp();
v_duration := v_entry.duration_seconds;
IF v_entry.status = 'running' THEN v_duration := v_duration + GREATEST(
    0::BIGINT,
    pg_catalog.floor(
        EXTRACT(
            EPOCH
            FROM (
                    v_now - v_entry.resumed_at
                )
        )
    )::BIGINT
);
END IF;
IF v_duration <= 0 THEN RAISE EXCEPTION 'Completed timer must contain at least one second' USING ERRCODE = '23514';
END IF;
UPDATE public.time_entries
SET duration_seconds = v_duration,
    resumed_at = NULL,
    ended_at = v_now,
    status = 'completed'
WHERE id = p_entry_id;
RETURN p_entry_id;
END;
$$;
-- ============================================================
-- 06. CREATE MANUAL TIME ENTRY
-- ============================================================
-- Manual entries may be recorded on completed tasks.
-- This supports retrospective recording of work.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_manual_time_entry(
        p_task_id UUID,
        p_duration_seconds BIGINT,
        p_worked_on DATE,
        p_description TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry_id UUID;
BEGIN PERFORM public.ds_lock_task_for_admin(p_task_id);
IF p_duration_seconds IS NULL
OR p_duration_seconds <= 0
OR p_duration_seconds > 86400 THEN RAISE EXCEPTION 'Manual duration must be between 1 and 86400 seconds' USING ERRCODE = '22023';
END IF;
IF p_worked_on IS NULL THEN RAISE EXCEPTION 'Work date is required' USING ERRCODE = '22023';
END IF;
INSERT INTO public.time_entries (
        task_id,
        user_id,
        description,
        duration_seconds,
        started_at,
        resumed_at,
        ended_at,
        worked_on,
        source,
        status
    )
VALUES (
        p_task_id,
        auth.uid(),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_duration_seconds,
        NULL,
        NULL,
        NULL,
        p_worked_on,
        'manual',
        'completed'
    )
RETURNING id INTO v_entry_id;
RETURN v_entry_id;
END;
$$;
-- ============================================================
-- 07. UPDATE OWN COMPLETED TIME ENTRY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_time_entry(
        p_entry_id UUID,
        p_duration_seconds BIGINT,
        p_worked_on DATE,
        p_description TEXT
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_entry public.time_entries %ROWTYPE;
BEGIN v_entry := public.ds_lock_own_time_entry(p_entry_id);
IF v_entry.status <> 'completed' THEN RAISE EXCEPTION 'Only completed time entries can be edited' USING ERRCODE = '23514';
END IF;
IF p_duration_seconds IS NULL
OR p_duration_seconds <= 0 THEN RAISE EXCEPTION 'Time entry duration must be positive' USING ERRCODE = '22023';
END IF;
IF v_entry.source = 'manual'
AND p_duration_seconds > 86400 THEN RAISE EXCEPTION 'Manual duration cannot exceed 24 hours' USING ERRCODE = '22023';
END IF;
IF p_worked_on IS NULL THEN RAISE EXCEPTION 'Work date is required' USING ERRCODE = '22023';
END IF;
UPDATE public.time_entries AS te
SET duration_seconds = p_duration_seconds,
    worked_on = p_worked_on,
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    )
WHERE te.id = p_entry_id
    AND (
        te.duration_seconds IS DISTINCT
        FROM p_duration_seconds
            OR te.worked_on IS DISTINCT
        FROM p_worked_on
            OR te.description IS DISTINCT
        FROM NULLIF(pg_catalog.btrim(p_description), '')
    );
RETURN p_entry_id;
END;
$$;
-- ============================================================
-- 08. GET ACTIVE TIMER
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_active_timer() RETURNS TABLE (
        entry_id UUID,
        task_id UUID,
        project_id UUID,
        task_title TEXT,
        project_name TEXT,
        description TEXT,
        duration_seconds BIGINT,
        elapsed_seconds BIGINT,
        started_at TIMESTAMPTZ,
        resumed_at TIMESTAMPTZ,
        worked_on DATE,
        status public.time_entry_status
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT te.id,
    te.task_id,
    t.project_id,
    t.title,
    p.name,
    te.description,
    te.duration_seconds,
    CASE
        WHEN te.status = 'running' THEN te.duration_seconds + GREATEST(
            0::BIGINT,
            pg_catalog.floor(
                EXTRACT(
                    EPOCH
                    FROM (
                            pg_catalog.statement_timestamp() - te.resumed_at
                        )
                )
            )::BIGINT
        )
        ELSE te.duration_seconds
    END,
    te.started_at,
    te.resumed_at,
    te.worked_on,
    te.status
FROM public.time_entries AS te
    INNER JOIN public.tasks AS t ON t.id = te.task_id
    INNER JOIN public.projects AS p ON p.id = t.project_id
WHERE te.user_id = auth.uid()
    AND te.status IN ('running', 'paused')
    AND public.ds_is_project_admin(t.project_id);
END;
$$;
-- ============================================================
-- 09. GET INDIVIDUAL TIME HISTORY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_my_time_entries(
        p_project_id UUID DEFAULT NULL,
        p_from DATE DEFAULT NULL,
        p_to DATE DEFAULT NULL
    ) RETURNS TABLE (
        entry_id UUID,
        task_id UUID,
        project_id UUID,
        task_title TEXT,
        project_name TEXT,
        description TEXT,
        duration_seconds BIGINT,
        worked_on DATE,
        source public.time_entry_source,
        started_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
IF p_project_id IS NOT NULL
AND NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT te.id,
    te.task_id,
    t.project_id,
    t.title,
    p.name,
    te.description,
    te.duration_seconds,
    te.worked_on,
    te.source,
    te.started_at,
    te.ended_at,
    te.created_at,
    te.updated_at
FROM public.time_entries AS te
    INNER JOIN public.tasks AS t ON t.id = te.task_id
    INNER JOIN public.projects AS p ON p.id = t.project_id
WHERE te.user_id = auth.uid()
    AND te.status = 'completed'
    AND public.ds_is_project_admin(t.project_id)
    AND (
        p_project_id IS NULL
        OR t.project_id = p_project_id
    )
    AND (
        p_from IS NULL
        OR te.worked_on >= p_from
    )
    AND (
        p_to IS NULL
        OR te.worked_on <= p_to
    )
ORDER BY te.worked_on DESC,
    te.created_at DESC,
    te.id;
END;
$$;
-- ============================================================
-- 10. GET PROJECT TIME ENTRIES
-- ============================================================
-- Administrative access only.
-- Includes historical entries of revoked project members.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_time_entries(
        p_project_id UUID,
        p_user_id UUID DEFAULT NULL,
        p_task_id UUID DEFAULT NULL,
        p_from DATE DEFAULT NULL,
        p_to DATE DEFAULT NULL
    ) RETURNS TABLE (
        entry_id UUID,
        task_id UUID,
        task_title TEXT,
        user_id UUID,
        full_name TEXT,
        description TEXT,
        duration_seconds BIGINT,
        worked_on DATE,
        source public.time_entry_source,
        started_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT te.id,
    te.task_id,
    t.title,
    te.user_id,
    p.full_name,
    te.description,
    te.duration_seconds,
    te.worked_on,
    te.source,
    te.started_at,
    te.ended_at,
    te.created_at,
    te.updated_at
FROM public.time_entries AS te
    INNER JOIN public.tasks AS t ON t.id = te.task_id
    INNER JOIN public.profiles AS p ON p.id = te.user_id
WHERE t.project_id = p_project_id
    AND te.status = 'completed'
    AND (
        p_user_id IS NULL
        OR te.user_id = p_user_id
    )
    AND (
        p_task_id IS NULL
        OR te.task_id = p_task_id
    )
    AND (
        p_from IS NULL
        OR te.worked_on >= p_from
    )
    AND (
        p_to IS NULL
        OR te.worked_on <= p_to
    )
ORDER BY te.worked_on DESC,
    te.created_at DESC,
    te.id;
END;
$$;
-- ============================================================
-- 11. GET PROJECT TIME SUMMARY
-- ============================================================
-- Accessible to administrators and clients.
-- Only completed entries contribute to recorded hours.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_time_summary(p_project_id UUID) RETURNS TABLE (
        total_seconds NUMERIC,
        total_hours NUMERIC
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT COALESCE(SUM(te.duration_seconds), 0::NUMERIC),
    pg_catalog.round(
        COALESCE(
            SUM(te.duration_seconds),
            0::NUMERIC
        ) / 3600,
        2
    )
FROM public.time_entries AS te
    INNER JOIN public.tasks AS t ON t.id = te.task_id
WHERE t.project_id = p_project_id
    AND te.status = 'completed';
END;
$$;
-- ============================================================
-- 12. GET TASK TIME SUMMARY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_task_time_summary(p_task_id UUID) RETURNS TABLE (
        total_seconds NUMERIC,
        total_hours NUMERIC
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
BEGIN
SELECT t.project_id INTO v_project_id
FROM public.tasks AS t
WHERE t.id = p_task_id;
IF NOT FOUND
OR NOT public.ds_is_project_admin(v_project_id) THEN RAISE EXCEPTION 'Task not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT COALESCE(SUM(te.duration_seconds), 0::NUMERIC),
    pg_catalog.round(
        COALESCE(
            SUM(te.duration_seconds),
            0::NUMERIC
        ) / 3600,
        2
    )
FROM public.time_entries AS te
WHERE te.task_id = p_task_id
    AND te.status = 'completed';
END;
$$;
-- ============================================================
-- 13. PROTECT TASK COMPLETION
-- ============================================================
-- Prevents completion while a related timer remains open.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_protect_task_completion() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NEW.status = 'done'
    AND OLD.status IS DISTINCT
FROM NEW.status THEN IF EXISTS (
        SELECT 1
        FROM public.time_entries AS te
        WHERE te.task_id = NEW.id
            AND te.status IN ('running', 'paused')
    ) THEN RAISE EXCEPTION 'Stop all open task timers before completing the task' USING ERRCODE = '23514';
END IF;
END IF;
RETURN NEW;
END;
$$;
CREATE TRIGGER tasks_protect_completion BEFORE
UPDATE OF status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.ds_protect_task_completion();
-- ============================================================
-- 14. PROTECT MEMBERSHIP REVOCATION
-- ============================================================
-- Prevents a membership from being revoked while its owner
-- has an open timer within that project.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_protect_member_revocation() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF OLD.is_active = true
    AND NEW.is_active = false THEN IF EXISTS (
        SELECT 1
        FROM public.time_entries AS te
            INNER JOIN public.tasks AS t ON t.id = te.task_id
        WHERE t.project_id = OLD.project_id
            AND te.user_id = OLD.user_id
            AND te.status IN ('running', 'paused')
    ) THEN RAISE EXCEPTION 'Stop all open project timers before revoking membership' USING ERRCODE = '23514';
END IF;
END IF;
RETURN NEW;
END;
$$;
CREATE TRIGGER project_members_protect_revocation BEFORE
UPDATE OF is_active ON public.project_members FOR EACH ROW EXECUTE FUNCTION public.ds_protect_member_revocation();
-- ============================================================
-- 15. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_lock_own_time_entry(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_start_timer(UUID, TEXT, DATE) OWNER TO postgres;
ALTER FUNCTION public.ds_pause_timer(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_resume_timer(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_stop_timer(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_create_manual_time_entry(UUID, BIGINT, DATE, TEXT) OWNER TO postgres;
ALTER FUNCTION public.ds_update_time_entry(UUID, BIGINT, DATE, TEXT) OWNER TO postgres;
ALTER FUNCTION public.ds_get_active_timer() OWNER TO postgres;
ALTER FUNCTION public.ds_get_my_time_entries(UUID, DATE, DATE) OWNER TO postgres;
ALTER FUNCTION public.ds_get_project_time_entries(UUID, UUID, UUID, DATE, DATE) OWNER TO postgres;
ALTER FUNCTION public.ds_get_project_time_summary(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_get_task_time_summary(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_protect_task_completion() OWNER TO postgres;
ALTER FUNCTION public.ds_protect_member_revocation() OWNER TO postgres;
-- ============================================================
-- 16. REVOKE DEFAULT EXECUTION PRIVILEGES
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_lock_own_time_entry(UUID),
public.ds_start_timer(UUID, TEXT, DATE),
public.ds_pause_timer(UUID),
public.ds_resume_timer(UUID),
public.ds_stop_timer(UUID),
public.ds_create_manual_time_entry(UUID, BIGINT, DATE, TEXT),
public.ds_update_time_entry(UUID, BIGINT, DATE, TEXT),
public.ds_get_active_timer(),
public.ds_get_my_time_entries(UUID, DATE, DATE),
public.ds_get_project_time_entries(UUID, UUID, UUID, DATE, DATE),
public.ds_get_project_time_summary(UUID),
public.ds_get_task_time_summary(UUID),
public.ds_protect_task_completion(),
public.ds_protect_member_revocation()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 17. GRANT AUTHENTICATED EXECUTION
-- ============================================================
GRANT EXECUTE ON FUNCTION public.ds_start_timer(UUID, TEXT, DATE),
    public.ds_pause_timer(UUID),
    public.ds_resume_timer(UUID),
    public.ds_stop_timer(UUID),
    public.ds_create_manual_time_entry(UUID, BIGINT, DATE, TEXT),
    public.ds_update_time_entry(UUID, BIGINT, DATE, TEXT),
    public.ds_get_active_timer(),
    public.ds_get_my_time_entries(UUID, DATE, DATE),
    public.ds_get_project_time_entries(UUID, UUID, UUID, DATE, DATE),
    public.ds_get_project_time_summary(UUID),
    public.ds_get_task_time_summary(UUID) TO authenticated;
-- ============================================================
-- 18. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_lock_own_time_entry(UUID) IS 'Internal helper that locks a time entry and validates ownership and project access.';
COMMENT ON FUNCTION public.ds_start_timer(UUID, TEXT, DATE) IS 'Starts a server-side timer for an authorized incomplete task.';
COMMENT ON FUNCTION public.ds_pause_timer(UUID) IS 'Pauses a running timer and preserves accumulated duration.';
COMMENT ON FUNCTION public.ds_resume_timer(UUID) IS 'Resumes an authorized paused timer.';
COMMENT ON FUNCTION public.ds_stop_timer(UUID) IS 'Finalizes a timer and saves its accumulated working duration.';
COMMENT ON FUNCTION public.ds_create_manual_time_entry(UUID, BIGINT, DATE, TEXT) IS 'Creates a completed manual time entry for the current administrator.';
COMMENT ON FUNCTION public.ds_update_time_entry(UUID, BIGINT, DATE, TEXT) IS 'Updates a completed time entry owned by the current administrator.';
COMMENT ON FUNCTION public.ds_get_active_timer() IS 'Returns the current administrator open timer and calculated elapsed seconds.';
COMMENT ON FUNCTION public.ds_get_my_time_entries(UUID, DATE, DATE) IS 'Returns completed personal time entries from currently authorized projects.';
COMMENT ON FUNCTION public.ds_get_project_time_entries(UUID, UUID, UUID, DATE, DATE) IS 'Returns detailed completed project time entries for authorized administrators.';
COMMENT ON FUNCTION public.ds_get_project_time_summary(UUID) IS 'Returns total completed working time for authorized project members.';
COMMENT ON FUNCTION public.ds_get_task_time_summary(UUID) IS 'Returns completed working time for an authorized project task.';
COMMENT ON FUNCTION public.ds_protect_task_completion() IS 'Prevents task completion while related timers remain open.';
COMMENT ON FUNCTION public.ds_protect_member_revocation() IS 'Prevents membership revocation while related user timers remain open.';
COMMIT;
-- ============================================================
-- END OF BUSINESS TIME TRACKING
-- ============================================================