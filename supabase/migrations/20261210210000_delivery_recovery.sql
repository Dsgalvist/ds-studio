BEGIN;
CREATE FUNCTION public.ds_reopen_delivery(
    p_project_id uuid,
    p_delivery_id uuid,
    p_expected_status public.delivery_status,
    p_new_status public.delivery_status,
    p_scheduled_at timestamptz DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v public.deliveries %ROWTYPE;
BEGIN v := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v.project_id IS DISTINCT
FROM p_project_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
END IF;
IF v.status IS DISTINCT
FROM p_expected_status
    OR v.status NOT IN ('cancelled', 'delivered') THEN RAISE EXCEPTION 'Delivery state changed' USING ERRCODE = '23514';
END IF;
IF p_new_status IS NULL
OR NOT (
    p_new_status IN ('pending', 'scheduled')
    OR (
        v.status = 'delivered'
        AND p_new_status = 'cancelled'
    )
) THEN RAISE EXCEPTION 'Invalid transition' USING ERRCODE = '22023';
END IF;
IF p_new_status = 'scheduled'
AND (
    p_scheduled_at IS NULL
    OR NOT pg_catalog.isfinite(p_scheduled_at)
    OR p_scheduled_at <= pg_catalog.clock_timestamp()
) THEN RAISE EXCEPTION 'Future date required' USING ERRCODE = '22023';
END IF;
UPDATE public.deliveries
SET status = p_new_status,
    delivered_at = NULL,
    scheduled_at =CASE
        WHEN p_new_status = 'pending' THEN NULL
        WHEN p_new_status = 'scheduled' THEN p_scheduled_at
        ELSE v.scheduled_at
    END
WHERE id = p_delivery_id;
RETURN p_delivery_id;
END;
$$;
CREATE FUNCTION public.ds_delete_delivery(p_project_id uuid, p_delivery_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v public.deliveries %ROWTYPE;
BEGIN v := public.ds_lock_delivery_for_admin(p_delivery_id);
IF v.project_id IS DISTINCT
FROM p_project_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
END IF;
IF v.status <> 'cancelled' THEN RAISE EXCEPTION 'Only cancelled deliveries can be deleted' USING ERRCODE = '23514';
END IF;
DELETE FROM public.deliveries
WHERE id = p_delivery_id;
RETURN p_delivery_id;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_reopen_delivery(
    uuid,
    uuid,
    public.delivery_status,
    public.delivery_status,
    timestamptz
)
FROM PUBLIC,
    anon,
    authenticated;
REVOKE ALL ON FUNCTION public.ds_delete_delivery(uuid, uuid)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_reopen_delivery(
        uuid,
        uuid,
        public.delivery_status,
        public.delivery_status,
        timestamptz
    ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ds_delete_delivery(uuid, uuid) TO authenticated;
COMMIT;