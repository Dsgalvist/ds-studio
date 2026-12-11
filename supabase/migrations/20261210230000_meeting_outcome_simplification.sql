BEGIN;
CREATE OR REPLACE FUNCTION public.ds_update_meeting_outcome(p_meeting_id uuid, p_status meeting_status) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_meeting public.meetings %ROWTYPE;
BEGIN v_meeting := public.ds_lock_meeting_for_member(p_meeting_id);
IF NOT public.ds_is_project_admin(v_meeting.project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF p_status IS NULL
OR p_status NOT IN ('completed', 'no_show') THEN RAISE EXCEPTION 'Invalid meeting outcome' USING ERRCODE = '22023';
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
END IF;
UPDATE public.meetings
SET status = p_status
WHERE id = p_meeting_id;
RETURN p_meeting_id;
END;
$function$;
COMMIT;