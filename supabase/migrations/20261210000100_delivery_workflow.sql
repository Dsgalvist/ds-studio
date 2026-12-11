BEGIN;
ALTER TABLE public.deliveries
ALTER COLUMN scheduled_at DROP NOT NULL;
CREATE OR REPLACE FUNCTION public.ds_create_delivery(
        p_project_id uuid,
        p_title text,
        p_scheduled_at timestamptz DEFAULT NULL,
        p_description text DEFAULT NULL
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_delivery_id uuid;
BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
IF p_title IS NULL
OR pg_catalog.btrim(p_title) = ''
OR pg_catalog.char_length(pg_catalog.btrim(p_title)) > 200 THEN RAISE EXCEPTION 'Delivery title must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
IF p_scheduled_at IS NOT NULL
AND (
    NOT pg_catalog.isfinite(p_scheduled_at)
    OR p_scheduled_at <= pg_catalog.clock_timestamp()
) THEN RAISE EXCEPTION 'Delivery target date must be in the future' USING ERRCODE = '22023';
END IF;
INSERT INTO public.deliveries(
        project_id,
        title,
        description,
        scheduled_at,
        status,
        created_by
    )
VALUES(
        p_project_id,
        pg_catalog.btrim(p_title),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_scheduled_at,
        CASE
            WHEN p_scheduled_at IS NULL THEN 'pending'::public.delivery_status
            ELSE 'scheduled'::public.delivery_status
        END,
        auth.uid()
    )
RETURNING id INTO v_delivery_id;
RETURN v_delivery_id;
END;
$function$;
UPDATE public.deliveries
SET status = 'scheduled'
WHERE status = 'pending'
    AND scheduled_at IS NOT NULL;
ALTER TABLE public.deliveries
ADD CONSTRAINT deliveries_schedule_state_check CHECK (
        (
            status <> 'pending'
            OR scheduled_at IS NULL
        )
        AND (
            status NOT IN ('scheduled', 'delivered')
            OR scheduled_at IS NOT NULL
        )
    );
CREATE OR REPLACE FUNCTION public.ds_get_project_deliveries(
        p_project_id uuid,
        p_status delivery_status DEFAULT NULL::delivery_status,
        p_from timestamp with time zone DEFAULT NULL::timestamp with time zone,
        p_to timestamp with time zone DEFAULT NULL::timestamp with time zone,
        p_overdue_only boolean DEFAULT false
    ) RETURNS TABLE(
        delivery_id uuid,
        project_id uuid,
        title text,
        description text,
        scheduled_at timestamp with time zone,
        delivered_at timestamp with time zone,
        status delivery_status,
        is_overdue boolean,
        delivered_on_time boolean,
        created_by uuid,
        creator_name text,
        created_at timestamp with time zone,
        updated_at timestamp with time zone
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $function$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid delivery date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT d.id,
    d.project_id,
    d.title,
    d.description,
    d.scheduled_at,
    d.delivered_at,
    d.status,
    (
        d.status IN ('pending', 'scheduled')
        AND d.scheduled_at IS NOT NULL
        AND d.scheduled_at < pg_catalog.statement_timestamp()
    ) AS is_overdue,
    CASE
        WHEN d.status = 'delivered' THEN d.delivered_at <= d.scheduled_at
        ELSE NULL::BOOLEAN
    END AS delivered_on_time,
    d.created_by,
    creator.full_name,
    d.created_at,
    d.updated_at
FROM public.deliveries AS d
    INNER JOIN public.profiles AS creator ON creator.id = d.created_by
WHERE d.project_id = p_project_id
    AND (
        p_status IS NULL
        OR d.status = p_status
    )
    AND (
        p_from IS NULL
        OR d.scheduled_at >= p_from
    )
    AND (
        p_to IS NULL
        OR d.scheduled_at <= p_to
    )
    AND (
        NOT COALESCE(p_overdue_only, FALSE)
        OR (
            d.status IN ('pending', 'scheduled')
            AND d.scheduled_at IS NOT NULL
            AND d.scheduled_at < pg_catalog.statement_timestamp()
        )
    )
ORDER BY d.scheduled_at ASC,
    d.id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_mark_delivery_delivered(p_delivery_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_delivery public.deliveries %ROWTYPE;
BEGIN v_delivery := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v_delivery.status = 'delivered' THEN RETURN p_delivery_id;
END IF;
IF v_delivery.status <> 'scheduled'
OR v_delivery.scheduled_at IS NULL THEN RAISE EXCEPTION 'Delivery must be scheduled before completion' USING ERRCODE = '23514';
END IF;
UPDATE public.deliveries
SET status = 'delivered',
    delivered_at = pg_catalog.clock_timestamp()
WHERE id = p_delivery_id;
RETURN p_delivery_id;
END;
$function$;
COMMIT;