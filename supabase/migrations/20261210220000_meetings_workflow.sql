BEGIN;
ALTER TABLE public.meetings
ADD COLUMN meeting_mode text,
    ADD COLUMN meeting_location text;
-- Backfill only explicit legacy locations or existing links. Unknown stays NULL.
ALTER TABLE public.meetings DISABLE TRIGGER meetings_notify_changes;
ALTER TABLE public.meetings DISABLE TRIGGER meetings_set_updated_at;
UPDATE public.meetings
SET meeting_mode = 'online'
WHERE NULLIF(btrim(meeting_url), '') IS NOT NULL;
UPDATE public.meetings
SET meeting_mode = 'in_person',
    meeting_location = btrim(
        substring(
            description
            from '(?:^|\n\n)(?:Lugar|Location): ([^\n]+)$'
        )
    ),
    description = NULLIF(
        btrim(
            regexp_replace(
                description,
                '(?:^|\n\n)(?:Lugar|Location): [^\n]+$',
                ''
            )
        ),
        ''
    )
WHERE meeting_mode IS NULL
    AND description ~ '(?:^|\n\n)(?:Lugar|Location): [^\n]+$';
ALTER TABLE public.meetings ENABLE TRIGGER meetings_set_updated_at;
ALTER TABLE public.meetings ENABLE TRIGGER meetings_notify_changes;
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_mode_check CHECK (
        meeting_mode IS NULL
        OR (
            meeting_mode = 'online'
            AND meeting_location IS NULL
            AND NULLIF(btrim(meeting_url), '') IS NOT NULL
        )
        OR (
            meeting_mode = 'in_person'
            AND meeting_url IS NULL
            AND NULLIF(btrim(meeting_location), '') IS NOT NULL
        )
    );
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_duration_range CHECK (
        duration_minutes BETWEEN 15 AND 480
    ) NOT VALID;
CREATE FUNCTION public.ds_validate_meeting_mode(p_mode text, p_location text, p_url text) RETURNS void LANGUAGE plpgsql
SET search_path TO '' AS $$ BEGIN IF p_mode IS NULL
    OR p_mode NOT IN ('online', 'in_person')
    OR (
        p_mode = 'online'
        AND (
            NULLIF(btrim(p_url), '') IS NULL
            OR NULLIF(btrim(p_location), '') IS NOT NULL
        )
    )
    OR (
        p_mode = 'in_person'
        AND (
            NULLIF(btrim(p_location), '') IS NULL
            OR NULLIF(btrim(p_url), '') IS NOT NULL
        )
    )
    OR length(coalesce(p_location, '')) > 500 THEN RAISE EXCEPTION 'Invalid meeting modality or location' USING ERRCODE = '22023';
END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.ds_create_meeting_v2(
        p_project_id uuid,
        p_title text,
        p_scheduled_at timestamp with time zone,
        p_duration_minutes integer,
        p_description text DEFAULT NULL::text,
        p_meeting_url text DEFAULT NULL::text,
        p_mode text DEFAULT NULL,
        p_location text DEFAULT NULL
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_meeting_id UUID;
BEGIN PERFORM public.ds_lock_project_for_member(p_project_id);
PERFORM public.ds_validate_meeting_mode(p_mode, p_location, p_meeting_url);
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
        meeting_mode,
        meeting_location,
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
        p_mode,
        NULLIF(btrim(p_location), ''),
        'pending',
        auth.uid()
    )
RETURNING id INTO v_meeting_id;
RETURN v_meeting_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_update_pending_meeting_v2(
        p_meeting_id uuid,
        p_title text,
        p_scheduled_at timestamp with time zone,
        p_duration_minutes integer,
        p_description text,
        p_meeting_url text,
        p_mode text,
        p_location text
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF v_meeting.created_by <> auth.uid() THEN RAISE EXCEPTION 'Only the meeting creator may edit the proposal' USING ERRCODE = '42501';
END IF;
IF v_meeting.status <> 'pending' THEN RAISE EXCEPTION 'Only pending meetings can be edited directly' USING ERRCODE = '23514';
END IF;
PERFORM public.ds_validate_meeting_mode(p_mode, p_location, p_meeting_url);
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
    meeting_mode = p_mode,
    meeting_location = NULLIF(btrim(p_location), ''),
    scheduled_at = p_scheduled_at,
    duration_minutes = p_duration_minutes,
    meeting_url = NULLIF(
        pg_catalog.btrim(p_meeting_url),
        ''
    )
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_create_meeting_change(
        p_meeting_id uuid,
        p_proposed_changes jsonb,
        p_reason text
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_meeting public.meetings %ROWTYPE;
v_request_id UUID;
v_action TEXT;
v_scheduled_at TIMESTAMPTZ;
v_duration INTEGER;
v_url TEXT;
v_mode text;
v_location text;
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
                'meeting_url', 'meeting_mode', 'meeting_location'
            ]
) <> '{}'::JSONB THEN RAISE EXCEPTION 'Invalid reschedule payload' USING ERRCODE = '22023';
END IF;
v_scheduled_at := (p_proposed_changes->>'scheduled_at')::TIMESTAMPTZ;
v_duration := (p_proposed_changes->>'duration_minutes')::INTEGER;
v_url := p_proposed_changes->>'meeting_url';
v_mode := p_proposed_changes->>'meeting_mode';
v_location := p_proposed_changes->>'meeting_location';
PERFORM public.ds_validate_meeting_mode(v_mode, v_location, v_url);
PERFORM public.ds_validate_meeting_details(
    v_meeting.title,
    v_scheduled_at,
    v_duration,
    v_url
);
IF v_meeting.scheduled_at = v_scheduled_at
AND v_meeting.duration_minutes = v_duration
AND v_meeting.meeting_mode IS NOT DISTINCT
FROM v_mode
    AND v_meeting.meeting_location IS NOT DISTINCT
FROM NULLIF(btrim(v_location), '')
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_request_meeting_reschedule_v2(
        p_meeting_id uuid,
        p_scheduled_at timestamp with time zone,
        p_duration_minutes integer,
        p_meeting_url text,
        p_reason text DEFAULT NULL::text,
        p_mode text DEFAULT NULL,
        p_location text DEFAULT NULL
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN RETURN public.ds_create_meeting_change(
        p_meeting_id,
        pg_catalog.jsonb_build_object(
            'action',
            'reschedule',
            'meeting_mode',
            p_mode,
            'meeting_location',
            NULLIF(btrim(p_location), ''),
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_respond_meeting_change(p_request_id uuid, p_approve boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_request public.meeting_change_requests %ROWTYPE;
v_meeting public.meetings %ROWTYPE;
v_action TEXT;
v_scheduled_at TIMESTAMPTZ;
v_duration INTEGER;
v_url TEXT;
v_mode text;
v_location text;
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
IF v_request.proposed_changes ? 'meeting_mode' THEN v_mode := v_request.proposed_changes->>'meeting_mode';
v_location := v_request.proposed_changes->>'meeting_location';
ELSE v_mode := CASE
    WHEN NULLIF(btrim(v_url), '') IS NOT NULL THEN 'online'
    ELSE v_meeting.meeting_mode
END;
v_location := CASE
    WHEN v_mode = 'in_person' THEN v_meeting.meeting_location
    ELSE NULL
END;
END IF;
PERFORM public.ds_validate_meeting_mode(v_mode, v_location, v_url);
PERFORM public.ds_validate_meeting_details(
    v_meeting.title,
    v_scheduled_at,
    v_duration,
    v_url
);
UPDATE public.meetings
SET meeting_mode = v_mode,
    meeting_location = v_location,
    scheduled_at = v_scheduled_at,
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_get_project_meetings_v2(
        p_project_id uuid,
        p_status meeting_status DEFAULT NULL::meeting_status,
        p_from timestamp with time zone DEFAULT NULL::timestamp with time zone,
        p_to timestamp with time zone DEFAULT NULL::timestamp with time zone
    ) RETURNS TABLE(
        meeting_id uuid,
        project_id uuid,
        title text,
        description text,
        scheduled_at timestamp with time zone,
        duration_minutes integer,
        meeting_url text,
        status meeting_status,
        notes text,
        created_by uuid,
        creator_name text,
        creator_role studio_role,
        responded_by uuid,
        responder_name text,
        responded_at timestamp with time zone,
        pending_change_id uuid,
        created_at timestamp with time zone,
        updated_at timestamp with time zone,
        meeting_mode text,
        meeting_location text
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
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
    m.updated_at,
    m.meeting_mode,
    m.meeting_location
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
$function$;
CREATE OR REPLACE FUNCTION public.ds_validate_meeting_details(
        p_title text,
        p_scheduled_at timestamp with time zone,
        p_duration_minutes integer,
        p_meeting_url text
    ) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN IF p_title IS NULL
    OR pg_catalog.btrim(p_title) = ''
    OR pg_catalog.char_length(pg_catalog.btrim(p_title)) > 200 THEN RAISE EXCEPTION 'Meeting title must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
IF p_scheduled_at IS NULL
OR NOT pg_catalog.isfinite(p_scheduled_at)
OR p_scheduled_at <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Meeting must be scheduled in the future' USING ERRCODE = '22023';
END IF;
IF p_duration_minutes IS NULL
OR p_duration_minutes < 15
OR p_duration_minutes > 480 THEN RAISE EXCEPTION 'Meeting duration must be between 15 and 480 minutes' USING ERRCODE = '22023';
END IF;
IF NULLIF(pg_catalog.btrim(p_meeting_url), '') IS NOT NULL THEN IF pg_catalog.char_length(pg_catalog.btrim(p_meeting_url)) > 2048
OR pg_catalog.btrim(p_meeting_url) !~* '^https://[^[:space:]]+$' THEN RAISE EXCEPTION 'Meeting URL must be a valid HTTPS URL' USING ERRCODE = '22023';
END IF;
END IF;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_update_meeting_outcome(p_meeting_id uuid, p_status meeting_status) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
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
IF p_status = 'no_show'
AND v_meeting.scheduled_at + v_meeting.duration_minutes * interval '1 minute' > clock_timestamp() THEN RAISE EXCEPTION 'Meeting has not ended yet' USING ERRCODE = '23514';
END IF;
ELSIF p_status = 'analyzed' THEN IF v_meeting.status NOT IN ('completed', 'no_show') THEN RAISE EXCEPTION 'Meeting must have a recorded outcome before analysis' USING ERRCODE = '23514';
END IF;
END IF;
UPDATE public.meetings
SET status = p_status
WHERE id = p_meeting_id;
RETURN p_meeting_id;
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
REVOKE EXECUTE ON FUNCTION public.ds_create_meeting(uuid, text, timestamptz, integer, text, text)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_create_meeting_v2(
    uuid,
    text,
    timestamptz,
    integer,
    text,
    text,
    text,
    text
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_create_meeting_v2(
        uuid,
        text,
        timestamptz,
        integer,
        text,
        text,
        text,
        text
    ) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ds_update_pending_meeting(uuid, text, timestamptz, integer, text, text)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_update_pending_meeting_v2(
    uuid,
    text,
    timestamptz,
    integer,
    text,
    text,
    text,
    text
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_update_pending_meeting_v2(
        uuid,
        text,
        timestamptz,
        integer,
        text,
        text,
        text,
        text
    ) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ds_request_meeting_reschedule(uuid, timestamptz, integer, text, text)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_request_meeting_reschedule_v2(
    uuid,
    timestamptz,
    integer,
    text,
    text,
    text,
    text
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_request_meeting_reschedule_v2(
        uuid,
        timestamptz,
        integer,
        text,
        text,
        text,
        text
    ) TO authenticated;
REVOKE ALL ON FUNCTION public.ds_get_project_meetings_v2(
    uuid,
    public.meeting_status,
    timestamptz,
    timestamptz
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_get_project_meetings_v2(
        uuid,
        public.meeting_status,
        timestamptz,
        timestamptz
    ) TO authenticated;
REVOKE ALL ON FUNCTION public.ds_validate_meeting_mode(text, text, text)
FROM PUBLIC,
    anon,
    authenticated;
COMMIT;