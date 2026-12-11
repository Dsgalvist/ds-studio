-- ============================================================
-- D/S STUDIO
-- Migration: Business Meetings
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL PROJECT LOCK FOR MEMBERS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_project_for_member(p_project_id UUID) RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
PERFORM p.id
FROM public.projects AS p
WHERE p.id = p_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Project not found or access denied' USING ERRCODE = '42501';
END IF;
IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
END;
$$;
-- ============================================================
-- 02. INTERNAL MEETING LOCK
-- ============================================================
-- Lock order:
-- Project -> Meeting -> Change request
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_meeting_for_member(p_meeting_id UUID) RETURNS public.meetings LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_meeting public.meetings %ROWTYPE;
BEGIN
SELECT m.project_id INTO v_project_id
FROM public.meetings AS m
WHERE m.id = p_meeting_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Meeting not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_project_for_member(v_project_id);
SELECT m.* INTO v_meeting
FROM public.meetings AS m
WHERE m.id = p_meeting_id
    AND m.project_id = v_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Meeting not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_meeting;
END;
$$;
-- ============================================================
-- 03. INTERNAL COUNTERPART VALIDATION
-- ============================================================
-- The responder must belong to the opposite studio role.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_require_meeting_counterpart(
        p_project_id UUID,
        p_requester_id UUID
    ) RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_actor_role public.studio_role;
v_requester_role public.studio_role;
BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
IF auth.uid() = p_requester_id THEN RAISE EXCEPTION 'Users cannot respond to their own proposals' USING ERRCODE = '42501';
END IF;
v_actor_role := public.ds_current_role();
SELECT p.role INTO v_requester_role
FROM public.profiles AS p
WHERE p.id = p_requester_id;
IF v_actor_role IS NULL
OR v_requester_role IS NULL
OR v_actor_role = v_requester_role THEN RAISE EXCEPTION 'Response must come from the opposite project side' USING ERRCODE = '42501';
END IF;
END;
$$;
-- ============================================================
-- 04. INTERNAL MEETING DETAILS VALIDATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_validate_meeting_details(
        p_title TEXT,
        p_scheduled_at TIMESTAMPTZ,
        p_duration_minutes INTEGER,
        p_meeting_url TEXT
    ) RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF p_title IS NULL
    OR pg_catalog.btrim(p_title) = ''
    OR pg_catalog.char_length(pg_catalog.btrim(p_title)) > 200 THEN RAISE EXCEPTION 'Meeting title must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
IF p_scheduled_at IS NULL
OR NOT pg_catalog.isfinite(p_scheduled_at)
OR p_scheduled_at <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Meeting must be scheduled in the future' USING ERRCODE = '22023';
END IF;
IF p_duration_minutes IS NULL
OR p_duration_minutes < 1
OR p_duration_minutes > 1440 THEN RAISE EXCEPTION 'Meeting duration must be between 1 and 1440 minutes' USING ERRCODE = '22023';
END IF;
IF NULLIF(
    pg_catalog.btrim(p_meeting_url),
    ''
) IS NOT NULL THEN IF pg_catalog.char_length(
    pg_catalog.btrim(p_meeting_url)
) > 2048
OR pg_catalog.btrim(p_meeting_url) !~* '^https://[^[:space:]]+$' THEN RAISE EXCEPTION 'Meeting URL must be a valid HTTPS URL' USING ERRCODE = '22023';
END IF;
END IF;
END;
$$;
-- ============================================================
-- 05. CREATE MEETING
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_meeting(
        p_project_id UUID,
        p_title TEXT,
        p_scheduled_at TIMESTAMPTZ,
        p_duration_minutes INTEGER,
        p_description TEXT DEFAULT NULL,
        p_meeting_url TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting_id UUID;
BEGIN PERFORM public.ds_lock_project_for_member(p_project_id);
PERFORM public.ds_validate_meeting_details(
    p_title,
    p_scheduled_at,
    p_duration_minutes,
    p_meeting_url
);
INSERT INTO public.meetings (
        project_id,
        title,
        description,
        scheduled_at,
        duration_minutes,
        meeting_url,
        status,
        created_by
    )
VALUES (
        p_project_id,
        pg_catalog.btrim(p_title),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_scheduled_at,
        p_duration_minutes,
        NULLIF(pg_catalog.btrim(p_meeting_url), ''),
        'pending',
        auth.uid()
    )
RETURNING id INTO v_meeting_id;
RETURN v_meeting_id;
END;
$$;
-- ============================================================
-- 06. UPDATE OWN PENDING MEETING
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_pending_meeting(
        p_meeting_id UUID,
        p_title TEXT,
        p_scheduled_at TIMESTAMPTZ,
        p_duration_minutes INTEGER,
        p_description TEXT,
        p_meeting_url TEXT
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF v_meeting.created_by <> auth.uid() THEN RAISE EXCEPTION 'Only the meeting creator may edit the proposal' USING ERRCODE = '42501';
END IF;
IF v_meeting.status <> 'pending' THEN RAISE EXCEPTION 'Only pending meetings can be edited directly' USING ERRCODE = '23514';
END IF;
PERFORM public.ds_validate_meeting_details(
    p_title,
    p_scheduled_at,
    p_duration_minutes,
    p_meeting_url
);
UPDATE public.meetings
SET title = pg_catalog.btrim(p_title),
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    ),
    scheduled_at = p_scheduled_at,
    duration_minutes = p_duration_minutes,
    meeting_url = NULLIF(
        pg_catalog.btrim(p_meeting_url),
        ''
    )
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$$;
-- ============================================================
-- 07. RESPOND TO MEETING PROPOSAL
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_respond_meeting(
        p_meeting_id UUID,
        p_approve BOOLEAN,
        p_expected_updated_at TIMESTAMPTZ
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
PERFORM public.ds_require_meeting_counterpart(
    v_meeting.project_id,
    v_meeting.created_by
);
IF p_approve IS NULL THEN RAISE EXCEPTION 'Meeting response is required' USING ERRCODE = '22023';
END IF;
IF v_meeting.status <> 'pending' THEN RAISE EXCEPTION 'Meeting is no longer pending' USING ERRCODE = '23514';
END IF;
IF p_expected_updated_at IS DISTINCT
FROM v_meeting.updated_at THEN RAISE EXCEPTION 'Meeting proposal has changed. Refresh before responding' USING ERRCODE = '40001';
END IF;
IF p_approve
AND v_meeting.scheduled_at <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Cannot confirm a meeting scheduled in the past' USING ERRCODE = '23514';
END IF;
UPDATE public.meetings
SET status = CASE
        WHEN p_approve THEN 'confirmed'::public.meeting_status
        ELSE 'rejected'::public.meeting_status
    END,
    responded_by = auth.uid(),
    responded_at = pg_catalog.clock_timestamp()
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$$;
-- ============================================================
-- 08. CANCEL OWN PENDING MEETING
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_cancel_pending_meeting(p_meeting_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF v_meeting.created_by <> auth.uid() THEN RAISE EXCEPTION 'Only the meeting creator may withdraw the proposal' USING ERRCODE = '42501';
END IF;
IF v_meeting.status <> 'pending' THEN RAISE EXCEPTION 'Only pending meetings can be cancelled directly' USING ERRCODE = '23514';
END IF;
UPDATE public.meetings
SET status = 'cancelled'
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$$;
-- ============================================================
-- 09. INTERNAL CREATE CHANGE REQUEST
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_meeting_change(
        p_meeting_id UUID,
        p_proposed_changes JSONB,
        p_reason TEXT
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
v_request_id UUID;
v_action TEXT;
v_scheduled_at TIMESTAMPTZ;
v_duration INTEGER;
v_url TEXT;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF v_meeting.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed meetings accept change requests' USING ERRCODE = '23514';
END IF;
IF EXISTS (
    SELECT 1
    FROM public.meeting_change_requests AS r
    WHERE r.meeting_id = p_meeting_id
        AND r.status = 'pending'
) THEN RAISE EXCEPTION 'Meeting already has a pending change request' USING ERRCODE = '23514';
END IF;
IF p_proposed_changes IS NULL
OR pg_catalog.jsonb_typeof(p_proposed_changes) <> 'object' THEN RAISE EXCEPTION 'Invalid meeting change payload' USING ERRCODE = '22023';
END IF;
v_action := p_proposed_changes->>'action';
IF v_action = 'reschedule' THEN IF NOT (
    p_proposed_changes ? 'scheduled_at'
    AND p_proposed_changes ? 'duration_minutes'
    AND p_proposed_changes ? 'meeting_url'
)
OR (
    p_proposed_changes - ARRAY [
                'action',
                'scheduled_at',
                'duration_minutes',
                'meeting_url'
            ]
) <> '{}'::JSONB THEN RAISE EXCEPTION 'Invalid reschedule payload' USING ERRCODE = '22023';
END IF;
v_scheduled_at := (p_proposed_changes->>'scheduled_at')::TIMESTAMPTZ;
v_duration := (p_proposed_changes->>'duration_minutes')::INTEGER;
v_url := p_proposed_changes->>'meeting_url';
PERFORM public.ds_validate_meeting_details(
    v_meeting.title,
    v_scheduled_at,
    v_duration,
    v_url
);
IF v_meeting.scheduled_at = v_scheduled_at
AND v_meeting.duration_minutes = v_duration
AND v_meeting.meeting_url IS NOT DISTINCT
FROM NULLIF(pg_catalog.btrim(v_url), '') THEN RAISE EXCEPTION 'Reschedule request contains no changes' USING ERRCODE = '22023';
END IF;
ELSIF v_action = 'cancel' THEN IF p_proposed_changes - 'action' <> '{}'::JSONB THEN RAISE EXCEPTION 'Invalid cancellation payload' USING ERRCODE = '22023';
END IF;
ELSE RAISE EXCEPTION 'Unsupported meeting change action' USING ERRCODE = '22023';
END IF;
INSERT INTO public.meeting_change_requests (
        meeting_id,
        requested_by,
        proposed_changes,
        reason,
        status
    )
VALUES (
        p_meeting_id,
        auth.uid(),
        p_proposed_changes,
        NULLIF(pg_catalog.btrim(p_reason), ''),
        'pending'
    )
RETURNING id INTO v_request_id;
RETURN v_request_id;
END;
$$;
-- ============================================================
-- 10. REQUEST MEETING RESCHEDULE
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_request_meeting_reschedule(
        p_meeting_id UUID,
        p_scheduled_at TIMESTAMPTZ,
        p_duration_minutes INTEGER,
        p_meeting_url TEXT,
        p_reason TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN RETURN public.ds_create_meeting_change(
        p_meeting_id,
        pg_catalog.jsonb_build_object(
            'action',
            'reschedule',
            'scheduled_at',
            p_scheduled_at,
            'duration_minutes',
            p_duration_minutes,
            'meeting_url',
            NULLIF(
                pg_catalog.btrim(p_meeting_url),
                ''
            )
        ),
        p_reason
    );
END;
$$;
-- ============================================================
-- 11. REQUEST MEETING CANCELLATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_request_meeting_cancellation(
        p_meeting_id UUID,
        p_reason TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN RETURN public.ds_create_meeting_change(
        p_meeting_id,
        pg_catalog.jsonb_build_object('action', 'cancel'),
        p_reason
    );
END;
$$;
-- ============================================================
-- 12. INTERNAL CHANGE REQUEST LOCK
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_meeting_change(p_request_id UUID) RETURNS public.meeting_change_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting_id UUID;
v_request public.meeting_change_requests %ROWTYPE;
BEGIN
SELECT r.meeting_id INTO v_meeting_id
FROM public.meeting_change_requests AS r
WHERE r.id = p_request_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Change request not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_meeting_for_member(v_meeting_id);
SELECT r.* INTO v_request
FROM public.meeting_change_requests AS r
WHERE r.id = p_request_id
    AND r.meeting_id = v_meeting_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Change request not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_request;
END;
$$;
-- ============================================================
-- 13. RESPOND TO MEETING CHANGE REQUEST
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_respond_meeting_change(
        p_request_id UUID,
        p_approve BOOLEAN
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_request public.meeting_change_requests %ROWTYPE;
v_meeting public.meetings %ROWTYPE;
v_action TEXT;
v_scheduled_at TIMESTAMPTZ;
v_duration INTEGER;
v_url TEXT;
BEGIN v_request := public.ds_lock_meeting_change(p_request_id);
SELECT m.* INTO v_meeting
FROM public.meetings AS m
WHERE m.id = v_request.meeting_id;
PERFORM public.ds_require_meeting_counterpart(
    v_meeting.project_id,
    v_request.requested_by
);
IF p_approve IS NULL THEN RAISE EXCEPTION 'Change request response is required' USING ERRCODE = '22023';
END IF;
IF v_request.status <> 'pending' THEN RAISE EXCEPTION 'Change request is no longer pending' USING ERRCODE = '23514';
END IF;
IF v_meeting.status <> 'confirmed' THEN RAISE EXCEPTION 'Meeting is no longer confirmed' USING ERRCODE = '23514';
END IF;
IF p_approve THEN v_action := v_request.proposed_changes->>'action';
IF v_action = 'reschedule' THEN v_scheduled_at := (
    v_request.proposed_changes->>'scheduled_at'
)::TIMESTAMPTZ;
v_duration := (
    v_request.proposed_changes->>'duration_minutes'
)::INTEGER;
v_url := v_request.proposed_changes->>'meeting_url';
PERFORM public.ds_validate_meeting_details(
    v_meeting.title,
    v_scheduled_at,
    v_duration,
    v_url
);
UPDATE public.meetings
SET scheduled_at = v_scheduled_at,
    duration_minutes = v_duration,
    meeting_url = NULLIF(
        pg_catalog.btrim(v_url),
        ''
    )
WHERE id = v_meeting.id;
ELSIF v_action = 'cancel' THEN
UPDATE public.meetings
SET status = 'cancelled'
WHERE id = v_meeting.id;
ELSE RAISE EXCEPTION 'Unsupported meeting change action' USING ERRCODE = '22023';
END IF;
END IF;
UPDATE public.meeting_change_requests
SET status = CASE
        WHEN p_approve THEN 'approved'::public.meeting_change_status
        ELSE 'rejected'::public.meeting_change_status
    END,
    reviewed_by = auth.uid(),
    reviewed_at = pg_catalog.clock_timestamp()
WHERE id = p_request_id;
RETURN p_request_id;
END;
$$;
-- ============================================================
-- 14. WITHDRAW OWN CHANGE REQUEST
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_withdraw_meeting_change(p_request_id UUID) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_request public.meeting_change_requests %ROWTYPE;
BEGIN v_request := public.ds_lock_meeting_change(p_request_id);
IF v_request.requested_by <> auth.uid() THEN RAISE EXCEPTION 'Only the requester may withdraw the change request' USING ERRCODE = '42501';
END IF;
IF v_request.status <> 'pending' THEN RAISE EXCEPTION 'Only pending change requests can be withdrawn' USING ERRCODE = '23514';
END IF;
UPDATE public.meeting_change_requests
SET status = 'cancelled'
WHERE id = p_request_id;
RETURN p_request_id;
END;
$$;
-- ============================================================
-- 15. UPDATE MEETING OUTCOME
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_meeting_outcome(
        p_meeting_id UUID,
        p_status public.meeting_status
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF NOT public.ds_is_project_admin(v_meeting.project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF p_status IS NULL
OR p_status NOT IN (
    'completed',
    'no_show',
    'analyzed'
) THEN RAISE EXCEPTION 'Invalid meeting outcome' USING ERRCODE = '22023';
END IF;
IF v_meeting.status = p_status THEN RETURN p_meeting_id;
END IF;
IF EXISTS (
    SELECT 1
    FROM public.meeting_change_requests AS r
    WHERE r.meeting_id = p_meeting_id
        AND r.status = 'pending'
) THEN RAISE EXCEPTION 'Resolve pending meeting changes before recording the outcome' USING ERRCODE = '23514';
END IF;
IF p_status IN ('completed', 'no_show') THEN IF v_meeting.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed meetings can receive an outcome' USING ERRCODE = '23514';
END IF;
IF v_meeting.scheduled_at > pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Meeting has not started yet' USING ERRCODE = '23514';
END IF;
ELSIF p_status = 'analyzed' THEN IF v_meeting.status NOT IN (
    'completed',
    'no_show'
) THEN RAISE EXCEPTION 'Meeting must have a recorded outcome before analysis' USING ERRCODE = '23514';
END IF;
END IF;
UPDATE public.meetings
SET status = p_status
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$$;
-- ============================================================
-- 16. UPDATE ADMINISTRATIVE MEETING NOTES
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_meeting_notes(p_meeting_id UUID, p_notes TEXT) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF NOT public.ds_is_project_admin(v_meeting.project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF v_meeting.status NOT IN (
    'confirmed',
    'completed',
    'no_show',
    'analyzed'
) THEN RAISE EXCEPTION 'Meeting notes cannot be edited in the current state' USING ERRCODE = '23514';
END IF;
UPDATE public.meetings AS m
SET notes = NULLIF(pg_catalog.btrim(p_notes), '')
WHERE m.id = p_meeting_id
    AND m.notes IS DISTINCT
FROM NULLIF(pg_catalog.btrim(p_notes), '');
RETURN p_meeting_id;
END;
$$;
-- ============================================================
-- 17. GET PROJECT MEETINGS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_meetings(
        p_project_id UUID,
        p_status public.meeting_status DEFAULT NULL,
        p_from TIMESTAMPTZ DEFAULT NULL,
        p_to TIMESTAMPTZ DEFAULT NULL
    ) RETURNS TABLE (
        meeting_id UUID,
        project_id UUID,
        title TEXT,
        description TEXT,
        scheduled_at TIMESTAMPTZ,
        duration_minutes INTEGER,
        meeting_url TEXT,
        status public.meeting_status,
        notes TEXT,
        created_by UUID,
        creator_name TEXT,
        creator_role public.studio_role,
        responded_by UUID,
        responder_name TEXT,
        responded_at TIMESTAMPTZ,
        pending_change_id UUID,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid meeting date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT m.id,
    m.project_id,
    m.title,
    m.description,
    m.scheduled_at,
    m.duration_minutes,
    m.meeting_url,
    m.status,
    CASE
        WHEN public.ds_is_project_admin(m.project_id) THEN m.notes
        ELSE NULL::TEXT
    END,
    m.created_by,
    creator.full_name,
    creator.role,
    m.responded_by,
    responder.full_name,
    m.responded_at,
    r.id,
    m.created_at,
    m.updated_at
FROM public.meetings AS m
    INNER JOIN public.profiles AS creator ON creator.id = m.created_by
    LEFT JOIN public.profiles AS responder ON responder.id = m.responded_by
    LEFT JOIN public.meeting_change_requests AS r ON r.meeting_id = m.id
    AND r.status = 'pending'
WHERE m.project_id = p_project_id
    AND (
        p_status IS NULL
        OR m.status = p_status
    )
    AND (
        p_from IS NULL
        OR m.scheduled_at >= p_from
    )
    AND (
        p_to IS NULL
        OR m.scheduled_at <= p_to
    )
ORDER BY m.scheduled_at ASC,
    m.id;
END;
$$;
-- ============================================================
-- 18. GET GLOBAL AUTHORIZED MEETINGS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_my_meetings(
        p_status public.meeting_status DEFAULT NULL,
        p_from TIMESTAMPTZ DEFAULT NULL,
        p_to TIMESTAMPTZ DEFAULT NULL
    ) RETURNS TABLE (
        meeting_id UUID,
        project_id UUID,
        project_name TEXT,
        company_name TEXT,
        title TEXT,
        scheduled_at TIMESTAMPTZ,
        duration_minutes INTEGER,
        status public.meeting_status,
        created_by UUID,
        creator_role public.studio_role,
        pending_change_id UUID,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified user access required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid meeting date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT m.id,
    m.project_id,
    p.name,
    c.name,
    m.title,
    m.scheduled_at,
    m.duration_minutes,
    m.status,
    m.created_by,
    creator.role,
    r.id,
    m.updated_at
FROM public.meetings AS m
    INNER JOIN public.projects AS p ON p.id = m.project_id
    INNER JOIN public.companies AS c ON c.id = p.company_id
    INNER JOIN public.profiles AS creator ON creator.id = m.created_by
    LEFT JOIN public.meeting_change_requests AS r ON r.meeting_id = m.id
    AND r.status = 'pending'
WHERE public.ds_is_project_member(m.project_id)
    AND (
        p_status IS NULL
        OR m.status = p_status
    )
    AND (
        p_from IS NULL
        OR m.scheduled_at >= p_from
    )
    AND (
        p_to IS NULL
        OR m.scheduled_at <= p_to
    )
ORDER BY m.scheduled_at ASC,
    m.id;
END;
$$;
-- ============================================================
-- 19. GET MEETING CHANGE REQUEST HISTORY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_meeting_change_requests(
        p_meeting_id UUID,
        p_status public.meeting_change_status DEFAULT NULL
    ) RETURNS TABLE (
        request_id UUID,
        meeting_id UUID,
        requested_by UUID,
        requester_name TEXT,
        requester_role public.studio_role,
        proposed_changes JSONB,
        reason TEXT,
        status public.meeting_change_status,
        reviewed_by UUID,
        reviewer_name TEXT,
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
BEGIN
SELECT m.project_id INTO v_project_id
FROM public.meetings AS m
WHERE m.id = p_meeting_id;
IF NOT FOUND
OR NOT public.ds_is_project_member(v_project_id) THEN RAISE EXCEPTION 'Meeting not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT r.id,
    r.meeting_id,
    r.requested_by,
    requester.full_name,
    requester.role,
    r.proposed_changes,
    r.reason,
    r.status,
    r.reviewed_by,
    reviewer.full_name,
    r.reviewed_at,
    r.created_at
FROM public.meeting_change_requests AS r
    INNER JOIN public.profiles AS requester ON requester.id = r.requested_by
    LEFT JOIN public.profiles AS reviewer ON reviewer.id = r.reviewed_by
WHERE r.meeting_id = p_meeting_id
    AND (
        p_status IS NULL
        OR r.status = p_status
    )
ORDER BY r.created_at DESC,
    r.id;
END;
$$;
-- ============================================================
-- 20. OWNERSHIP AND EXECUTION PRIVILEGES
-- ============================================================
DO $$
DECLARE v_function RECORD;
BEGIN FOR v_function IN
SELECT p.oid::pg_catalog.regprocedure AS signature,
    p.proname
FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
    AND p.proname IN (
        'ds_lock_project_for_member',
        'ds_lock_meeting_for_member',
        'ds_require_meeting_counterpart',
        'ds_validate_meeting_details',
        'ds_create_meeting',
        'ds_update_pending_meeting',
        'ds_respond_meeting',
        'ds_cancel_pending_meeting',
        'ds_create_meeting_change',
        'ds_request_meeting_reschedule',
        'ds_request_meeting_cancellation',
        'ds_lock_meeting_change',
        'ds_respond_meeting_change',
        'ds_withdraw_meeting_change',
        'ds_update_meeting_outcome',
        'ds_update_meeting_notes',
        'ds_get_project_meetings',
        'ds_get_my_meetings',
        'ds_get_meeting_change_requests'
    ) LOOP EXECUTE pg_catalog.format(
        'ALTER FUNCTION %s OWNER TO postgres',
        v_function.signature
    );
EXECUTE pg_catalog.format(
    'REVOKE ALL ON FUNCTION %s
             FROM PUBLIC, anon, authenticated, service_role',
    v_function.signature
);
IF v_function.proname NOT IN (
    'ds_lock_project_for_member',
    'ds_lock_meeting_for_member',
    'ds_require_meeting_counterpart',
    'ds_validate_meeting_details',
    'ds_create_meeting_change',
    'ds_lock_meeting_change'
) THEN EXECUTE pg_catalog.format(
    'GRANT EXECUTE ON FUNCTION %s TO authenticated',
    v_function.signature
);
END IF;
END LOOP;
END;
$$;
-- ============================================================
-- 21. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_lock_project_for_member(UUID) IS 'Internal project lock for active project members.';
COMMENT ON FUNCTION public.ds_lock_meeting_for_member(UUID) IS 'Internal meeting lock with project membership validation.';
COMMENT ON FUNCTION public.ds_require_meeting_counterpart(UUID, UUID) IS 'Requires responses from the opposite project side.';
COMMENT ON FUNCTION public.ds_validate_meeting_details(TEXT, TIMESTAMPTZ, INTEGER, TEXT) IS 'Validates meeting scheduling information.';
COMMENT ON FUNCTION public.ds_create_meeting(
    UUID,
    TEXT,
    TIMESTAMPTZ,
    INTEGER,
    TEXT,
    TEXT
) IS 'Creates a pending meeting proposal.';
COMMENT ON FUNCTION public.ds_update_pending_meeting(
    UUID,
    TEXT,
    TIMESTAMPTZ,
    INTEGER,
    TEXT,
    TEXT
) IS 'Updates a pending proposal owned by the current user.';
COMMENT ON FUNCTION public.ds_respond_meeting(UUID, BOOLEAN, TIMESTAMPTZ) IS 'Approves or rejects a meeting from the opposite side using a version check.';
COMMENT ON FUNCTION public.ds_cancel_pending_meeting(UUID) IS 'Withdraws a pending meeting proposal owned by the current user.';
COMMENT ON FUNCTION public.ds_create_meeting_change(UUID, JSONB, TEXT) IS 'Internal validated creation of bilateral meeting change requests.';
COMMENT ON FUNCTION public.ds_request_meeting_reschedule(UUID, TIMESTAMPTZ, INTEGER, TEXT, TEXT) IS 'Requests a reschedule without modifying the confirmed meeting.';
COMMENT ON FUNCTION public.ds_request_meeting_cancellation(UUID, TEXT) IS 'Requests bilateral cancellation of a confirmed meeting.';
COMMENT ON FUNCTION public.ds_lock_meeting_change(UUID) IS 'Internal change request lock using project and meeting lock ordering.';
COMMENT ON FUNCTION public.ds_respond_meeting_change(UUID, BOOLEAN) IS 'Approves or rejects a change request and applies approved changes atomically.';
COMMENT ON FUNCTION public.ds_withdraw_meeting_change(UUID) IS 'Withdraws a pending change request owned by the current user.';
COMMENT ON FUNCTION public.ds_update_meeting_outcome(UUID, public.meeting_status) IS 'Records authorized administrative meeting outcomes.';
COMMENT ON FUNCTION public.ds_update_meeting_notes(UUID, TEXT) IS 'Updates administrative meeting notes.';
COMMENT ON FUNCTION public.ds_get_project_meetings(
    UUID,
    public.meeting_status,
    TIMESTAMPTZ,
    TIMESTAMPTZ
) IS 'Returns authorized project meetings with administrative notes restricted to administrators.';
COMMENT ON FUNCTION public.ds_get_my_meetings(
    public.meeting_status,
    TIMESTAMPTZ,
    TIMESTAMPTZ
) IS 'Returns meetings across all currently authorized projects.';
COMMENT ON FUNCTION public.ds_get_meeting_change_requests(UUID, public.meeting_change_status) IS 'Returns the change request history of an authorized meeting.';
COMMIT;
-- ============================================================
-- END OF BUSINESS MEETINGS
-- ============================================================