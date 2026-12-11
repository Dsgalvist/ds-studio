BEGIN;
CREATE OR REPLACE FUNCTION public.ds_update_payment(
        p_payment_id uuid,
        p_amount numeric,
        p_paid_on date,
        p_method text,
        p_reference text,
        p_notes text
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_payment public.payments %ROWTYPE;
BEGIN v_payment := public.ds_lock_payment_for_admin(p_payment_id);
PERFORM public.ds_validate_financial_amount(p_amount, FALSE);
IF p_paid_on IS NULL
OR NOT pg_catalog.isfinite(p_paid_on)
OR p_paid_on > (
    pg_catalog.clock_timestamp() AT TIME ZONE 'UTC'
)::DATE THEN RAISE EXCEPTION 'Payment date must be valid and cannot be in the future' USING ERRCODE = '22023';
END IF;
UPDATE public.payments AS p
SET amount = p_amount,
    paid_on = p_paid_on,
    method = NULLIF(
        pg_catalog.btrim(p_method),
        ''
    ),
    reference = NULLIF(
        pg_catalog.btrim(p_reference),
        ''
    ),
    notes = NULLIF(
        pg_catalog.btrim(p_notes),
        ''
    ),
    updated_by = auth.uid()
WHERE p.id = p_payment_id
    AND (
        p.amount IS DISTINCT
        FROM p_amount
            OR p.paid_on IS DISTINCT
        FROM p_paid_on
            OR p.method IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_method),
                ''
            )
            OR p.reference IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_reference),
                ''
            )
            OR p.notes IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_notes),
                ''
            )
    );
RETURN p_payment_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_restore_payment(p_payment_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_row public.payments %ROWTYPE;
BEGIN v_row := public.ds_lock_payment_for_admin(p_payment_id);
IF v_row.status <> 'voided' THEN RAISE EXCEPTION 'Invalid recovery status' USING ERRCODE = '23514';
END IF;
UPDATE public.payments
SET status = 'recorded',
    updated_by = auth.uid()
WHERE id = p_payment_id;
RETURN p_payment_id;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_restore_payment(uuid)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_restore_payment(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.ds_update_project_service(
        p_service_id uuid,
        p_name text,
        p_amount numeric,
        p_description text
    ) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_service public.project_services %ROWTYPE;
BEGIN v_service := public.ds_lock_service_for_admin(p_service_id);
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = ''
OR pg_catalog.char_length(pg_catalog.btrim(p_name)) > 200 THEN RAISE EXCEPTION 'Service name must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
PERFORM public.ds_validate_financial_amount(p_amount, TRUE);
UPDATE public.project_services AS s
SET name = pg_catalog.btrim(p_name),
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    ),
    amount = p_amount,
    updated_by = auth.uid()
WHERE s.id = p_service_id
    AND (
        s.name IS DISTINCT
        FROM pg_catalog.btrim(p_name)
            OR s.description IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_description),
                ''
            )
            OR s.amount IS DISTINCT
        FROM p_amount
    );
RETURN p_service_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_reactivate_project_service(p_service_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_row public.project_services %ROWTYPE;
BEGIN v_row := public.ds_lock_service_for_admin(p_service_id);
IF v_row.status <> 'cancelled' THEN RAISE EXCEPTION 'Invalid recovery status' USING ERRCODE = '23514';
END IF;
UPDATE public.project_services
SET status = 'active',
    updated_by = auth.uid()
WHERE id = p_service_id;
RETURN p_service_id;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_reactivate_project_service(uuid)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_reactivate_project_service(uuid) TO authenticated;
COMMIT;