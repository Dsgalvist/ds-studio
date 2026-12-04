-- ============================================================
-- D/S STUDIO
-- Migration: Business Tasks
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL TASK LOCK AND AUTHORIZATION
-- ============================================================
-- Lock order:
-- 1. Project
-- 2. Task
--
-- Keeps task operations consistent with project membership
-- changes and future time tracking operations.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_task_for_admin(p_task_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
BEGIN
SELECT t.project_id INTO v_project_id
FROM public.tasks AS t
WHERE t.id = p_task_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Task not found or access denied' USING ERRCODE = '42501';
END IF;
-- Lock project and verify administrative membership
PERFORM public.ds_lock_project_for_admin(v_project_id);
-- Lock task after locking its project
PERFORM t.id
FROM public.tasks AS t
WHERE t.id = p_task_id
    AND t.project_id = v_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Task not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_project_id;
END;
$$;
-- ============================================================
-- 02. INTERNAL TASK ASSIGNEE VALIDATION
-- ============================================================
-- A task may remain unassigned.
-- An assigned user must be an eligible administrator with
-- an active membership in the same project.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_validate_task_assignee(p_project_id UUID, p_user_id UUID) RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN -- NULL represents an unassigned task
    IF p_user_id IS NULL THEN RETURN;
END IF;
-- Validate administrative membership and identity
IF NOT EXISTS (
    SELECT 1
    FROM public.project_members AS pm
        INNER JOIN public.profiles AS p ON p.id = pm.user_id
        INNER JOIN auth.users AS u ON u.id = pm.user_id
    WHERE pm.project_id = p_project_id
        AND pm.user_id = p_user_id
        AND pm.is_active = true
        AND p.role = 'admin'::public.studio_role
        AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= pg_catalog.now()
        )
) THEN RAISE EXCEPTION 'Task assignee must be an active project administrator' USING ERRCODE = '23514';
END IF;
END;
$$;
-- ============================================================
-- 03. CREATE TASK
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_task(
        p_project_id UUID,
        p_title TEXT,
        p_description TEXT DEFAULT NULL,
        p_assigned_to UUID DEFAULT NULL,
        p_priority public.task_priority DEFAULT 'medium',
        p_status public.task_status DEFAULT 'todo'
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_task_id UUID;
BEGIN -- Authorization and concurrency control
PERFORM public.ds_lock_project_for_admin(p_project_id);
-- Input validation
IF p_title IS NULL
OR pg_catalog.btrim(p_title) = '' THEN RAISE EXCEPTION 'Task title is required' USING ERRCODE = '22023';
END IF;
IF p_priority IS NULL THEN RAISE EXCEPTION 'Task priority is required' USING ERRCODE = '22023';
END IF;
IF p_status IS NULL THEN RAISE EXCEPTION 'Task status is required' USING ERRCODE = '22023';
END IF;
-- Validate optional assignee
PERFORM public.ds_validate_task_assignee(p_project_id, p_assigned_to);
-- Create task
INSERT INTO public.tasks (
        project_id,
        assigned_to,
        title,
        description,
        status,
        priority,
        created_by
    )
VALUES (
        p_project_id,
        p_assigned_to,
        pg_catalog.btrim(p_title),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_status,
        p_priority,
        auth.uid()
    )
RETURNING id INTO v_task_id;
RETURN v_task_id;
END;
$$;
-- ============================================================
-- 04. UPDATE TASK INFORMATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_task(
        p_task_id UUID,
        p_title TEXT,
        p_description TEXT
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN PERFORM public.ds_lock_task_for_admin(p_task_id);
-- Validate required title
IF p_title IS NULL
OR pg_catalog.btrim(p_title) = '' THEN RAISE EXCEPTION 'Task title is required' USING ERRCODE = '22023';
END IF;
-- Update editable information
UPDATE public.tasks AS t
SET title = pg_catalog.btrim(p_title),
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    )
WHERE t.id = p_task_id
    AND (
        t.title IS DISTINCT
        FROM pg_catalog.btrim(p_title)
            OR t.description IS DISTINCT
        FROM NULLIF(pg_catalog.btrim(p_description), '')
    );
RETURN p_task_id;
END;
$$;
-- ============================================================
-- 05. ASSIGN / REASSIGN / UNASSIGN TASK
-- ============================================================
-- Passing NULL removes the current assignment.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_assign_task(p_task_id UUID, p_assigned_to UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
BEGIN v_project_id := public.ds_lock_task_for_admin(p_task_id);
-- Validate target administrator
PERFORM public.ds_validate_task_assignee(v_project_id, p_assigned_to);
-- Update assignment only when necessary
UPDATE public.tasks AS t
SET assigned_to = p_assigned_to
WHERE t.id = p_task_id
    AND t.assigned_to IS DISTINCT
FROM p_assigned_to;
RETURN p_task_id;
END;
$$;
-- ============================================================
-- 06. UPDATE TASK STATUS
-- ============================================================
-- Task status is independent of overall project status.
-- Completed tasks may be reopened by project administrators.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_task_status(
        p_task_id UUID,
        p_status public.task_status
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN PERFORM public.ds_lock_task_for_admin(p_task_id);
IF p_status IS NULL THEN RAISE EXCEPTION 'Task status is required' USING ERRCODE = '22023';
END IF;
UPDATE public.tasks AS t
SET status = p_status
WHERE t.id = p_task_id
    AND t.status IS DISTINCT
FROM p_status;
RETURN p_task_id;
END;
$$;
-- ============================================================
-- 07. UPDATE TASK PRIORITY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_task_priority(
        p_task_id UUID,
        p_priority public.task_priority
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN PERFORM public.ds_lock_task_for_admin(p_task_id);
IF p_priority IS NULL THEN RAISE EXCEPTION 'Task priority is required' USING ERRCODE = '22023';
END IF;
UPDATE public.tasks AS t
SET priority = p_priority
WHERE t.id = p_task_id
    AND t.priority IS DISTINCT
FROM p_priority;
RETURN p_task_id;
END;
$$;
-- ============================================================
-- 08. GET PROJECT TASKS
-- ============================================================
-- Accessible to active administrators and clients.
-- Supports optional status, priority and assignee filters.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_tasks(
        p_project_id UUID,
        p_status public.task_status DEFAULT NULL,
        p_priority public.task_priority DEFAULT NULL,
        p_assigned_to UUID DEFAULT NULL,
        p_unassigned_only BOOLEAN DEFAULT false
    ) RETURNS TABLE (
        task_id UUID,
        project_id UUID,
        title TEXT,
        description TEXT,
        status public.task_status,
        priority public.task_priority,
        assigned_to UUID,
        assignee_name TEXT,
        assignee_avatar_url TEXT,
        assignee_is_active BOOLEAN,
        created_by UUID,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN -- Authorization
    IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
-- Reject conflicting filters
IF COALESCE(p_unassigned_only, false)
AND p_assigned_to IS NOT NULL THEN RAISE EXCEPTION 'Assignee filters are mutually exclusive' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT t.id,
    t.project_id,
    t.title,
    t.description,
    t.status,
    t.priority,
    t.assigned_to,
    CASE
        WHEN pm.is_active = true THEN p.full_name
        ELSE NULL
    END,
    CASE
        WHEN pm.is_active = true THEN p.avatar_url
        ELSE NULL
    END,
    COALESCE(
        pm.is_active
        AND p.role = 'admin'::public.studio_role
        AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (
            u.banned_until IS NULL
            OR u.banned_until <= pg_catalog.now()
        ),
        false
    ),
    t.created_by,
    t.created_at,
    t.updated_at
FROM public.tasks AS t
    LEFT JOIN public.profiles AS p ON p.id = t.assigned_to
    LEFT JOIN public.project_members AS pm ON pm.project_id = t.project_id
    AND pm.user_id = t.assigned_to
    LEFT JOIN auth.users AS u ON u.id = t.assigned_to
WHERE t.project_id = p_project_id
    AND (
        p_status IS NULL
        OR t.status = p_status
    )
    AND (
        p_priority IS NULL
        OR t.priority = p_priority
    )
    AND (
        p_assigned_to IS NULL
        OR t.assigned_to = p_assigned_to
    )
    AND (
        NOT COALESCE(p_unassigned_only, false)
        OR t.assigned_to IS NULL
    )
ORDER BY CASE
        t.priority
        WHEN 'urgent'::public.task_priority THEN 1
        WHEN 'high'::public.task_priority THEN 2
        WHEN 'medium'::public.task_priority THEN 3
        WHEN 'low'::public.task_priority THEN 4
    END,
    t.created_at DESC,
    t.id;
END;
$$;
-- ============================================================
-- 09. GET PROJECT PROGRESS
-- ============================================================
-- Progress is calculated dynamically.
-- No duplicated percentage is stored in projects.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_progress(p_project_id UUID) RETURNS TABLE (
        total_tasks BIGINT,
        todo_tasks BIGINT,
        in_progress_tasks BIGINT,
        blocked_tasks BIGINT,
        completed_tasks BIGINT,
        remaining_tasks BIGINT,
        completion_percentage NUMERIC
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
RETURN QUERY WITH task_counts AS (
    SELECT COUNT(*) AS total_count,
        COUNT(*) FILTER (
            WHERE t.status = 'todo'::public.task_status
        ) AS todo_count,
        COUNT(*) FILTER (
            WHERE t.status = 'in_progress'::public.task_status
        ) AS in_progress_count,
        COUNT(*) FILTER (
            WHERE t.status = 'blocked'::public.task_status
        ) AS blocked_count,
        COUNT(*) FILTER (
            WHERE t.status = 'done'::public.task_status
        ) AS completed_count
    FROM public.tasks AS t
    WHERE t.project_id = p_project_id
)
SELECT tc.total_count,
    tc.todo_count,
    tc.in_progress_count,
    tc.blocked_count,
    tc.completed_count,
    tc.total_count - tc.completed_count,
    CASE
        WHEN tc.total_count = 0 THEN 0::NUMERIC
        ELSE pg_catalog.round(
            tc.completed_count::NUMERIC * 100 / tc.total_count::NUMERIC,
            2
        )
    END
FROM task_counts AS tc;
END;
$$;
-- ============================================================
-- 10. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_lock_task_for_admin(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_validate_task_assignee(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_create_task(
    UUID,
    TEXT,
    TEXT,
    UUID,
    public.task_priority,
    public.task_status
) OWNER TO postgres;
ALTER FUNCTION public.ds_update_task(UUID, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.ds_assign_task(UUID, UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_update_task_status(UUID, public.task_status) OWNER TO postgres;
ALTER FUNCTION public.ds_update_task_priority(UUID, public.task_priority) OWNER TO postgres;
ALTER FUNCTION public.ds_get_project_tasks(
    UUID,
    public.task_status,
    public.task_priority,
    UUID,
    BOOLEAN
) OWNER TO postgres;
ALTER FUNCTION public.ds_get_project_progress(UUID) OWNER TO postgres;
-- ============================================================
-- 11. REVOKE DEFAULT EXECUTION PRIVILEGES
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_lock_task_for_admin(UUID),
public.ds_validate_task_assignee(UUID, UUID),
public.ds_create_task(
    UUID,
    TEXT,
    TEXT,
    UUID,
    public.task_priority,
    public.task_status
),
public.ds_update_task(UUID, TEXT, TEXT),
public.ds_assign_task(UUID, UUID),
public.ds_update_task_status(UUID, public.task_status),
public.ds_update_task_priority(UUID, public.task_priority),
public.ds_get_project_tasks(
    UUID,
    public.task_status,
    public.task_priority,
    UUID,
    BOOLEAN
),
public.ds_get_project_progress(UUID)
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 12. GRANT AUTHENTICATED EXECUTION
-- ============================================================
-- Internal helpers are intentionally excluded.
-- ============================================================
GRANT EXECUTE ON FUNCTION public.ds_create_task(
        UUID,
        TEXT,
        TEXT,
        UUID,
        public.task_priority,
        public.task_status
    ),
    public.ds_update_task(UUID, TEXT, TEXT),
    public.ds_assign_task(UUID, UUID),
    public.ds_update_task_status(
        UUID,
        public.task_status
    ),
    public.ds_update_task_priority(
        UUID,
        public.task_priority
    ),
    public.ds_get_project_tasks(
        UUID,
        public.task_status,
        public.task_priority,
        UUID,
        BOOLEAN
    ),
    public.ds_get_project_progress(UUID) TO authenticated;
-- ============================================================
-- 13. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_lock_task_for_admin(UUID) IS 'Internal task authorization and locking helper. Locks the project before the task.';
COMMENT ON FUNCTION public.ds_validate_task_assignee(UUID, UUID) IS 'Validates that an optional task assignee is an eligible active project administrator.';
COMMENT ON FUNCTION public.ds_create_task(
    UUID,
    TEXT,
    TEXT,
    UUID,
    public.task_priority,
    public.task_status
) IS 'Creates a task within an authorized project.';
COMMENT ON FUNCTION public.ds_update_task(UUID, TEXT, TEXT) IS 'Updates task title and description.';
COMMENT ON FUNCTION public.ds_assign_task(UUID, UUID) IS 'Assigns, reassigns or unassigns a task.';
COMMENT ON FUNCTION public.ds_update_task_status(UUID, public.task_status) IS 'Updates task status independently of project status.';
COMMENT ON FUNCTION public.ds_update_task_priority(UUID, public.task_priority) IS 'Updates the priority of an authorized task.';
COMMENT ON FUNCTION public.ds_get_project_tasks(
    UUID,
    public.task_status,
    public.task_priority,
    UUID,
    BOOLEAN
) IS 'Returns authorized project tasks with optional filters and limited assignee information.';
COMMENT ON FUNCTION public.ds_get_project_progress(UUID) IS 'Calculates task counts and project completion percentage dynamically.';
COMMIT;
-- ============================================================
-- END OF BUSINESS TASKS
-- ============================================================