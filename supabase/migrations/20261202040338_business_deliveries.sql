-- ============================================================
-- D/S STUDIO
-- Migration: Business Deliveries
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. INTERNAL DELIVERY LOCK
-- ============================================================
-- Lock order:
-- Project -> Delivery
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_delivery_for_admin(p_delivery_id UUID) RETURNS public.deliveries LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_delivery public.deliveries %ROWTYPE;
BEGIN
SELECT d.project_id INTO v_project_id
FROM public.deliveries AS d
WHERE d.id = p_delivery_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_project_for_admin(v_project_id);
SELECT d.* INTO v_delivery
FROM public.deliveries AS d
WHERE d.id = p_delivery_id
    AND d.project_id = v_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_delivery;
END;
$$;
-- ============================================================
-- 02. CREATE DELIVERY
-- ============================================================
-- Deliveries are initially created as pending.
-- A target date is required by the existing schema.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_delivery(
        p_project_id UUID,
        p_title TEXT,
        p_scheduled_at TIMESTAMPTZ,
        p_description TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_delivery_id UUID;
BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
IF p_title IS NULL
OR pg_catalog.btrim(p_title) = ''
OR pg_catalog.char_length(pg_catalog.btrim(p_title)) > 200 THEN RAISE EXCEPTION 'Delivery title must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
IF p_scheduled_at IS NULL
OR NOT pg_catalog.isfinite(p_scheduled_at)
OR p_scheduled_at <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Delivery target date must be in the future' USING ERRCODE = '22023';
END IF;
INSERT INTO public.deliveries (
        project_id,
        title,
        description,
        scheduled_at,
        status,
        created_by
    )
VALUES (
        p_project_id,
        pg_catalog.btrim(p_title),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_scheduled_at,
        'pending',
        auth.uid()
    )
RETURNING id INTO v_delivery_id;
RETURN v_delivery_id;
END;
$$;
-- ============================================================
-- 03. UPDATE DELIVERY INFORMATION
-- ============================================================
-- Scheduling is managed separately.
-- Finalized deliveries cannot be edited.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_delivery(
        p_delivery_id UUID,
        p_title TEXT,
        p_description TEXT
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_delivery public.deliveries %ROWTYPE;
BEGIN v_delivery := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v_delivery.status NOT IN ('pending', 'scheduled') THEN RAISE EXCEPTION 'Finalized deliveries cannot be edited' USING ERRCODE = '23514';
END IF;
IF p_title IS NULL
OR pg_catalog.btrim(p_title) = ''
OR pg_catalog.char_length(pg_catalog.btrim(p_title)) > 200 THEN RAISE EXCEPTION 'Delivery title must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
UPDATE public.deliveries AS d
SET title = pg_catalog.btrim(p_title),
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    )
WHERE d.id = p_delivery_id
    AND (
        d.title IS DISTINCT
        FROM pg_catalog.btrim(p_title)
            OR d.description IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_description),
                ''
            )
    );
RETURN p_delivery_id;
END;
$$;
-- ============================================================
-- 04. SCHEDULE OR RESCHEDULE DELIVERY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_schedule_delivery(
        p_delivery_id UUID,
        p_scheduled_at TIMESTAMPTZ
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_delivery public.deliveries %ROWTYPE;
BEGIN v_delivery := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v_delivery.status NOT IN ('pending', 'scheduled') THEN RAISE EXCEPTION 'Finalized deliveries cannot be scheduled' USING ERRCODE = '23514';
END IF;
IF p_scheduled_at IS NULL
OR NOT pg_catalog.isfinite(p_scheduled_at)
OR p_scheduled_at <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'Delivery must be scheduled in the future' USING ERRCODE = '22023';
END IF;
UPDATE public.deliveries AS d
SET scheduled_at = p_scheduled_at,
    status = 'scheduled'
WHERE d.id = p_delivery_id
    AND (
        d.scheduled_at IS DISTINCT
        FROM p_scheduled_at
            OR d.status <> 'scheduled'
    );
RETURN p_delivery_id;
END;
$$;
-- ============================================================
-- 05. MARK DELIVERY AS DELIVERED
-- ============================================================
-- Early and late deliveries are allowed.
-- delivered_at is generated by the database.
-- Repeated calls preserve the original completion timestamp.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_mark_delivery_delivered(p_delivery_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_delivery public.deliveries %ROWTYPE;
BEGIN v_delivery := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v_delivery.status = 'delivered' THEN RETURN p_delivery_id;
END IF;
IF v_delivery.status NOT IN ('pending', 'scheduled') THEN RAISE EXCEPTION 'Cancelled deliveries cannot be marked as delivered' USING ERRCODE = '23514';
END IF;
UPDATE public.deliveries
SET status = 'delivered',
    delivered_at = pg_catalog.clock_timestamp()
WHERE id = p_delivery_id;
RETURN p_delivery_id;
END;
$$;
-- ============================================================
-- 06. CANCEL DELIVERY
-- ============================================================
-- Cancellation preserves the existing record.
-- Delivered records cannot be cancelled.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_cancel_delivery(p_delivery_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_delivery public.deliveries %ROWTYPE;
BEGIN v_delivery := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v_delivery.status = 'cancelled' THEN RETURN p_delivery_id;
END IF;
IF v_delivery.status NOT IN ('pending', 'scheduled') THEN RAISE EXCEPTION 'Delivered records cannot be cancelled' USING ERRCODE = '23514';
END IF;
UPDATE public.deliveries
SET status = 'cancelled',
    delivered_at = NULL
WHERE id = p_delivery_id;
RETURN p_delivery_id;
END;
$$;
-- ============================================================
-- 07. GET PROJECT DELIVERIES
-- ============================================================
-- Available to active project administrators and clients.
-- Optional filters:
-- Status, target date range and overdue deliveries.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_deliveries(
        p_project_id UUID,
        p_status public.delivery_status DEFAULT NULL,
        p_from TIMESTAMPTZ DEFAULT NULL,
        p_to TIMESTAMPTZ DEFAULT NULL,
        p_overdue_only BOOLEAN DEFAULT FALSE
    ) RETURNS TABLE (
        delivery_id UUID,
        project_id UUID,
        title TEXT,
        description TEXT,
        scheduled_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ,
        status public.delivery_status,
        is_overdue BOOLEAN,
        delivered_on_time BOOLEAN,
        created_by UUID,
        creator_name TEXT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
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
            AND d.scheduled_at < pg_catalog.statement_timestamp()
        )
    )
ORDER BY d.scheduled_at ASC,
    d.id;
END;
$$;
-- ============================================================
-- 08. GET GLOBAL AUTHORIZED DELIVERIES
-- ============================================================
-- Returns deliveries across all projects accessible
-- to the authenticated user.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_my_deliveries(
        p_status public.delivery_status DEFAULT NULL,
        p_from TIMESTAMPTZ DEFAULT NULL,
        p_to TIMESTAMPTZ DEFAULT NULL,
        p_overdue_only BOOLEAN DEFAULT FALSE
    ) RETURNS TABLE (
        delivery_id UUID,
        project_id UUID,
        project_name TEXT,
        company_name TEXT,
        title TEXT,
        scheduled_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ,
        status public.delivery_status,
        is_overdue BOOLEAN,
        delivered_on_time BOOLEAN,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified user access required' USING ERRCODE = '42501';
END IF;
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid delivery date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT d.id,
    d.project_id,
    p.name,
    c.name,
    d.title,
    d.scheduled_at,
    d.delivered_at,
    d.status,
    (
        d.status IN ('pending', 'scheduled')
        AND d.scheduled_at < pg_catalog.statement_timestamp()
    ) AS is_overdue,
    CASE
        WHEN d.status = 'delivered' THEN d.delivered_at <= d.scheduled_at
        ELSE NULL::BOOLEAN
    END AS delivered_on_time,
    d.updated_at
FROM public.deliveries AS d
    INNER JOIN public.projects AS p ON p.id = d.project_id
    INNER JOIN public.companies AS c ON c.id = p.company_id
WHERE public.ds_is_project_member(d.project_id)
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
            AND d.scheduled_at < pg_catalog.statement_timestamp()
        )
    )
ORDER BY d.scheduled_at ASC,
    d.id;
END;
$$;
-- ============================================================
-- 09. GET PROJECT DELIVERY SUMMARY
-- ============================================================
-- Cancelled deliveries are excluded from the completion
-- percentage denominator.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_delivery_summary(p_project_id UUID) RETURNS TABLE (
        total_deliveries BIGINT,
        pending_deliveries BIGINT,
        scheduled_deliveries BIGINT,
        delivered_deliveries BIGINT,
        cancelled_deliveries BIGINT,
        remaining_deliveries BIGINT,
        overdue_deliveries BIGINT,
        on_time_deliveries BIGINT,
        late_deliveries BIGINT,
        completion_percentage NUMERIC
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
RETURN QUERY WITH delivery_counts AS (
    SELECT COUNT(*) AS total_count,
        COUNT(*) FILTER (
            WHERE d.status = 'pending'
        ) AS pending_count,
        COUNT(*) FILTER (
            WHERE d.status = 'scheduled'
        ) AS scheduled_count,
        COUNT(*) FILTER (
            WHERE d.status = 'delivered'
        ) AS delivered_count,
        COUNT(*) FILTER (
            WHERE d.status = 'cancelled'
        ) AS cancelled_count,
        COUNT(*) FILTER (
            WHERE d.status IN (
                    'pending',
                    'scheduled'
                )
        ) AS remaining_count,
        COUNT(*) FILTER (
            WHERE d.status IN (
                    'pending',
                    'scheduled'
                )
                AND d.scheduled_at < pg_catalog.statement_timestamp()
        ) AS overdue_count,
        COUNT(*) FILTER (
            WHERE d.status = 'delivered'
                AND d.delivered_at <= d.scheduled_at
        ) AS on_time_count,
        COUNT(*) FILTER (
            WHERE d.status = 'delivered'
                AND d.delivered_at > d.scheduled_at
        ) AS late_count
    FROM public.deliveries AS d
    WHERE d.project_id = p_project_id
)
SELECT dc.total_count,
    dc.pending_count,
    dc.scheduled_count,
    dc.delivered_count,
    dc.cancelled_count,
    dc.remaining_count,
    dc.overdue_count,
    dc.on_time_count,
    dc.late_count,
    CASE
        WHEN (
            dc.total_count - dc.cancelled_count
        ) = 0 THEN 0.00::NUMERIC
        ELSE pg_catalog.round(
            (
                dc.delivered_count::NUMERIC * 100
            ) / (
                dc.total_count - dc.cancelled_count
            ),
            2
        )
    END
FROM delivery_counts AS dc;
END;
$$;
-- ============================================================
-- 10. OWNERSHIP AND EXECUTION PRIVILEGES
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
        'ds_lock_delivery_for_admin',
        'ds_create_delivery',
        'ds_update_delivery',
        'ds_schedule_delivery',
        'ds_mark_delivery_delivered',
        'ds_cancel_delivery',
        'ds_get_project_deliveries',
        'ds_get_my_deliveries',
        'ds_get_project_delivery_summary'
    ) LOOP EXECUTE pg_catalog.format(
        'ALTER FUNCTION %s OWNER TO postgres',
        v_function.signature
    );
EXECUTE pg_catalog.format(
    'REVOKE ALL ON FUNCTION %s
             FROM PUBLIC, anon, authenticated, service_role',
    v_function.signature
);
IF v_function.proname <> 'ds_lock_delivery_for_admin' THEN EXECUTE pg_catalog.format(
    'GRANT EXECUTE ON FUNCTION %s
                 TO authenticated',
    v_function.signature
);
END IF;
END LOOP;
END;
$$;
-- ============================================================
-- 11. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_lock_delivery_for_admin(UUID) IS 'Internal delivery lock with active project administrator authorization.';
COMMENT ON FUNCTION public.ds_create_delivery(UUID, TEXT, TIMESTAMPTZ, TEXT) IS 'Creates a pending delivery with a future target date.';
COMMENT ON FUNCTION public.ds_update_delivery(UUID, TEXT, TEXT) IS 'Updates the title and description of a non-finalized delivery.';
COMMENT ON FUNCTION public.ds_schedule_delivery(UUID, TIMESTAMPTZ) IS 'Schedules or reschedules an existing non-finalized delivery.';
COMMENT ON FUNCTION public.ds_mark_delivery_delivered(UUID) IS 'Marks a delivery as delivered using the database clock.';
COMMENT ON FUNCTION public.ds_cancel_delivery(UUID) IS 'Cancels a non-delivered delivery while preserving its record.';
COMMENT ON FUNCTION public.ds_get_project_deliveries(
    UUID,
    public.delivery_status,
    TIMESTAMPTZ,
    TIMESTAMPTZ,
    BOOLEAN
) IS 'Returns authorized project deliveries with optional status, date and overdue filters.';
COMMENT ON FUNCTION public.ds_get_my_deliveries(
    public.delivery_status,
    TIMESTAMPTZ,
    TIMESTAMPTZ,
    BOOLEAN
) IS 'Returns deliveries across all currently authorized projects.';
COMMENT ON FUNCTION public.ds_get_project_delivery_summary(UUID) IS 'Returns project delivery statistics excluding cancelled records from completion percentage.';
COMMIT;
-- ============================================================
-- END OF BUSINESS DELIVERIES
-- ============================================================