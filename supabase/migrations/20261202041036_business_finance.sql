-- ============================================================
-- D/S STUDIO
-- Migration: Business Finance
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. VALIDATE FINANCIAL AMOUNT
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_validate_financial_amount(
        p_amount NUMERIC,
        p_allow_zero BOOLEAN
    ) RETURNS VOID LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF p_amount IS NULL
    OR p_amount = 'NaN'::NUMERIC
    OR p_amount = 'Infinity'::NUMERIC
    OR p_amount = '-Infinity'::NUMERIC
    OR p_amount < 0
    OR p_amount > 9999999999999.99
    OR p_amount <> pg_catalog.round(p_amount, 2)
    OR (
        NOT COALESCE(p_allow_zero, FALSE)
        AND p_amount = 0
    ) THEN RAISE EXCEPTION 'Invalid financial amount' USING ERRCODE = '22023';
END IF;
END;
$$;
-- ============================================================
-- 02. INTERNAL SERVICE LOCK
-- ============================================================
-- Lock order: Project -> Service
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_service_for_admin(p_service_id UUID) RETURNS public.project_services LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_service public.project_services %ROWTYPE;
BEGIN
SELECT s.project_id INTO v_project_id
FROM public.project_services AS s
WHERE s.id = p_service_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Service not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_project_for_admin(v_project_id);
SELECT s.* INTO v_service
FROM public.project_services AS s
WHERE s.id = p_service_id
    AND s.project_id = v_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Service not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_service;
END;
$$;
-- ============================================================
-- 03. INTERNAL PAYMENT LOCK
-- ============================================================
-- Lock order: Project -> Payment
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_lock_payment_for_admin(p_payment_id UUID) RETURNS public.payments LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_payment public.payments %ROWTYPE;
BEGIN
SELECT p.project_id INTO v_project_id
FROM public.payments AS p
WHERE p.id = p_payment_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found or access denied' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_lock_project_for_admin(v_project_id);
SELECT p.* INTO v_payment
FROM public.payments AS p
WHERE p.id = p_payment_id
    AND p.project_id = v_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found or access denied' USING ERRCODE = '42501';
END IF;
RETURN v_payment;
END;
$$;
-- ============================================================
-- 04. CREATE PROJECT SERVICE
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_project_service(
        p_project_id UUID,
        p_name TEXT,
        p_amount NUMERIC,
        p_type public.project_service_type,
        p_description TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_service_id UUID;
BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = ''
OR pg_catalog.char_length(pg_catalog.btrim(p_name)) > 200 THEN RAISE EXCEPTION 'Service name must contain between 1 and 200 characters' USING ERRCODE = '22023';
END IF;
IF p_type IS NULL THEN RAISE EXCEPTION 'Service type is required' USING ERRCODE = '22023';
END IF;
PERFORM public.ds_validate_financial_amount(p_amount, TRUE);
INSERT INTO public.project_services (
        project_id,
        name,
        description,
        amount,
        type,
        status,
        created_by
    )
VALUES (
        p_project_id,
        pg_catalog.btrim(p_name),
        NULLIF(pg_catalog.btrim(p_description), ''),
        p_amount,
        p_type,
        'active',
        auth.uid()
    )
RETURNING id INTO v_service_id;
RETURN v_service_id;
END;
$$;
-- ============================================================
-- 05. UPDATE PROJECT SERVICE
-- ============================================================
-- Service type remains immutable through ordinary RPCs.
-- Cancelled services cannot be edited.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_project_service(
        p_service_id UUID,
        p_name TEXT,
        p_amount NUMERIC,
        p_description TEXT
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_service public.project_services %ROWTYPE;
BEGIN v_service := public.ds_lock_service_for_admin(p_service_id);
IF v_service.status <> 'active' THEN RAISE EXCEPTION 'Cancelled services cannot be edited' USING ERRCODE = '23514';
END IF;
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
$$;
-- ============================================================
-- 06. CANCEL PROJECT SERVICE
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_cancel_project_service(p_service_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_service public.project_services %ROWTYPE;
BEGIN v_service := public.ds_lock_service_for_admin(p_service_id);
IF v_service.status = 'cancelled' THEN RETURN p_service_id;
END IF;
UPDATE public.project_services
SET status = 'cancelled',
    updated_by = auth.uid()
WHERE id = p_service_id;
RETURN p_service_id;
END;
$$;
-- ============================================================
-- 07. RECORD MANUAL PAYMENT
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_record_payment(
        p_project_id UUID,
        p_amount NUMERIC,
        p_paid_on DATE,
        p_method TEXT DEFAULT NULL,
        p_reference TEXT DEFAULT NULL,
        p_notes TEXT DEFAULT NULL
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_payment_id UUID;
BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
PERFORM public.ds_validate_financial_amount(p_amount, FALSE);
IF p_paid_on IS NULL
OR NOT pg_catalog.isfinite(p_paid_on)
OR p_paid_on > (
    pg_catalog.clock_timestamp() AT TIME ZONE 'UTC'
)::DATE THEN RAISE EXCEPTION 'Payment date must be valid and cannot be in the future' USING ERRCODE = '22023';
END IF;
INSERT INTO public.payments (
        project_id,
        amount,
        paid_on,
        method,
        reference,
        notes,
        status,
        recorded_by
    )
VALUES (
        p_project_id,
        p_amount,
        p_paid_on,
        NULLIF(pg_catalog.btrim(p_method), ''),
        NULLIF(pg_catalog.btrim(p_reference), ''),
        NULLIF(pg_catalog.btrim(p_notes), ''),
        'recorded',
        auth.uid()
    )
RETURNING id INTO v_payment_id;
RETURN v_payment_id;
END;
$$;
-- ============================================================
-- 08. UPDATE RECORDED PAYMENT
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_payment(
        p_payment_id UUID,
        p_amount NUMERIC,
        p_paid_on DATE,
        p_method TEXT,
        p_reference TEXT,
        p_notes TEXT
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_payment public.payments %ROWTYPE;
BEGIN v_payment := public.ds_lock_payment_for_admin(p_payment_id);
IF v_payment.status <> 'recorded' THEN RAISE EXCEPTION 'Voided payments cannot be edited' USING ERRCODE = '23514';
END IF;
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
$$;
-- ============================================================
-- 09. VOID PAYMENT
-- ============================================================
-- Voiding corrects a recorded payment.
-- It does not represent an actual refund transaction.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_void_payment(p_payment_id UUID) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_payment public.payments %ROWTYPE;
BEGIN v_payment := public.ds_lock_payment_for_admin(p_payment_id);
IF v_payment.status = 'voided' THEN RETURN p_payment_id;
END IF;
UPDATE public.payments
SET status = 'voided',
    updated_by = auth.uid()
WHERE id = p_payment_id;
RETURN p_payment_id;
END;
$$;
-- ============================================================
-- 10. GET PROJECT SERVICES
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_services(
        p_project_id UUID,
        p_type public.project_service_type DEFAULT NULL,
        p_status public.project_service_status DEFAULT NULL
    ) RETURNS TABLE (
        service_id UUID,
        project_id UUID,
        name TEXT,
        description TEXT,
        amount NUMERIC,
        currency public.project_currency,
        type public.project_service_type,
        status public.project_service_status,
        created_by UUID,
        creator_name TEXT,
        updated_by UUID,
        updater_name TEXT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT s.id,
    s.project_id,
    s.name,
    s.description,
    s.amount,
    p.currency,
    s.type,
    s.status,
    s.created_by,
    creator.full_name,
    s.updated_by,
    updater.full_name,
    s.created_at,
    s.updated_at
FROM public.project_services AS s
    INNER JOIN public.projects AS p ON p.id = s.project_id
    INNER JOIN public.profiles AS creator ON creator.id = s.created_by
    LEFT JOIN public.profiles AS updater ON updater.id = s.updated_by
WHERE s.project_id = p_project_id
    AND (
        p_type IS NULL
        OR s.type = p_type
    )
    AND (
        p_status IS NULL
        OR s.status = p_status
    )
ORDER BY CASE
        WHEN s.type = 'initial' THEN 0
        ELSE 1
    END,
    s.created_at,
    s.id;
END;
$$;
-- ============================================================
-- 11. GET PROJECT PAYMENTS
-- ============================================================
-- Payment notes are visible only to project administrators.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_payments(
        p_project_id UUID,
        p_status public.payment_status DEFAULT NULL,
        p_from DATE DEFAULT NULL,
        p_to DATE DEFAULT NULL
    ) RETURNS TABLE (
        payment_id UUID,
        project_id UUID,
        amount NUMERIC,
        currency public.project_currency,
        paid_on DATE,
        method TEXT,
        reference TEXT,
        notes TEXT,
        status public.payment_status,
        recorded_by UUID,
        recorder_name TEXT,
        updated_by UUID,
        updater_name TEXT,
        created_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_is_admin BOOLEAN;
BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
v_is_admin := public.ds_is_project_admin(p_project_id);
IF p_from IS NOT NULL
AND p_to IS NOT NULL
AND p_from > p_to THEN RAISE EXCEPTION 'Invalid payment date range' USING ERRCODE = '22023';
END IF;
RETURN QUERY
SELECT pay.id,
    pay.project_id,
    pay.amount,
    p.currency,
    pay.paid_on,
    pay.method,
    pay.reference,
    CASE
        WHEN v_is_admin THEN pay.notes
        ELSE NULL::TEXT
    END,
    pay.status,
    pay.recorded_by,
    recorder.full_name,
    pay.updated_by,
    updater.full_name,
    pay.created_at,
    pay.updated_at
FROM public.payments AS pay
    INNER JOIN public.projects AS p ON p.id = pay.project_id
    INNER JOIN public.profiles AS recorder ON recorder.id = pay.recorded_by
    LEFT JOIN public.profiles AS updater ON updater.id = pay.updated_by
WHERE pay.project_id = p_project_id
    AND (
        p_status IS NULL
        OR pay.status = p_status
    )
    AND (
        p_from IS NULL
        OR pay.paid_on >= p_from
    )
    AND (
        p_to IS NULL
        OR pay.paid_on <= p_to
    )
ORDER BY pay.paid_on DESC,
    pay.created_at DESC,
    pay.id;
END;
$$;
-- ============================================================
-- 12. INTERNAL FINANCIAL CALCULATION
-- ============================================================
-- Shared calculation for project and global dashboards.
-- No direct execution privileges for application users.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_calculate_project_finances(p_project_id UUID) RETURNS TABLE (
        project_id UUID,
        currency public.project_currency,
        initial_amount NUMERIC,
        additional_amount NUMERIC,
        agreed_amount NUMERIC,
        received_amount NUMERIC,
        balance NUMERIC,
        outstanding_amount NUMERIC,
        credit_amount NUMERIC,
        payment_percentage NUMERIC,
        collection_status TEXT,
        active_services BIGINT,
        recorded_payments BIGINT
    ) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$ WITH service_totals AS (
        SELECT COALESCE(
                SUM(s.amount) FILTER (
                    WHERE s.type = 'initial'
                ),
                0
            ) AS initial_total,
            COALESCE(
                SUM(s.amount) FILTER (
                    WHERE s.type = 'additional'
                ),
                0
            ) AS additional_total,
            COUNT(*) AS service_count
        FROM public.project_services AS s
        WHERE s.project_id = p_project_id
            AND s.status = 'active'
    ),
    payment_totals AS (
        SELECT COALESCE(
                SUM(pay.amount),
                0
            ) AS payment_total,
            COUNT(*) AS payment_count
        FROM public.payments AS pay
        WHERE pay.project_id = p_project_id
            AND pay.status = 'recorded'
    ),
    totals AS (
        SELECT p.id AS project_id,
            p.currency,
            st.initial_total,
            st.additional_total,
            (
                st.initial_total + st.additional_total
            ) AS agreed_total,
            pt.payment_total,
            st.service_count,
            pt.payment_count
        FROM public.projects AS p
            CROSS JOIN service_totals AS st
            CROSS JOIN payment_totals AS pt
        WHERE p.id = p_project_id
    )
SELECT t.project_id,
    t.currency,
    t.initial_total,
    t.additional_total,
    t.agreed_total,
    t.payment_total,
    t.agreed_total - t.payment_total,
    GREATEST(
        t.agreed_total - t.payment_total,
        0::NUMERIC
    ),
    GREATEST(
        t.payment_total - t.agreed_total,
        0::NUMERIC
    ),
    CASE
        WHEN t.agreed_total = 0 THEN NULL::NUMERIC
        ELSE pg_catalog.round(
            t.payment_total * 100 / t.agreed_total,
            2
        )
    END,
    CASE
        WHEN t.payment_total > t.agreed_total THEN 'overpaid'
        WHEN t.agreed_total = 0 THEN 'no_budget'
        WHEN t.payment_total = 0 THEN 'unpaid'
        WHEN t.payment_total = t.agreed_total THEN 'paid'
        ELSE 'partially_paid'
    END::TEXT,
    t.service_count,
    t.payment_count
FROM totals AS t;
$$;
-- ============================================================
-- 13. GET PROJECT FINANCE SUMMARY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_project_finance_summary(p_project_id UUID) RETURNS TABLE (
        project_id UUID,
        currency public.project_currency,
        initial_amount NUMERIC,
        additional_amount NUMERIC,
        agreed_amount NUMERIC,
        received_amount NUMERIC,
        balance NUMERIC,
        outstanding_amount NUMERIC,
        credit_amount NUMERIC,
        payment_percentage NUMERIC,
        collection_status TEXT,
        active_services BIGINT,
        recorded_payments BIGINT
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_member(p_project_id) THEN RAISE EXCEPTION 'Active project membership required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT f.*
FROM public.ds_calculate_project_finances(p_project_id) AS f;
END;
$$;
-- ============================================================
-- 14. GET AUTHORIZED PROJECT FINANCES
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_my_project_finances(
        p_currency public.project_currency DEFAULT NULL
    ) RETURNS TABLE (
        project_id UUID,
        project_name TEXT,
        company_name TEXT,
        currency public.project_currency,
        initial_amount NUMERIC,
        additional_amount NUMERIC,
        agreed_amount NUMERIC,
        received_amount NUMERIC,
        balance NUMERIC,
        outstanding_amount NUMERIC,
        credit_amount NUMERIC,
        payment_percentage NUMERIC,
        collection_status TEXT
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified user access required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT p.id,
    p.name,
    c.name,
    f.currency,
    f.initial_amount,
    f.additional_amount,
    f.agreed_amount,
    f.received_amount,
    f.balance,
    f.outstanding_amount,
    f.credit_amount,
    f.payment_percentage,
    f.collection_status
FROM public.project_members AS pm
    INNER JOIN public.projects AS p ON p.id = pm.project_id
    INNER JOIN public.companies AS c ON c.id = p.company_id
    CROSS JOIN LATERAL public.ds_calculate_project_finances(p.id) AS f
WHERE pm.user_id = auth.uid()
    AND pm.is_active = TRUE
    AND (
        p_currency IS NULL
        OR p.currency = p_currency
    )
ORDER BY p.currency,
    c.name,
    p.name,
    p.id;
END;
$$;
-- ============================================================
-- 15. GLOBAL FINANCIAL SUMMARY BY CURRENCY
-- ============================================================
-- Outstanding balances and credits are aggregated separately.
-- Credits from one project do not erase another project's debt.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_get_my_finance_summary() RETURNS TABLE (
        currency public.project_currency,
        total_projects BIGINT,
        initial_amount NUMERIC,
        additional_amount NUMERIC,
        agreed_amount NUMERIC,
        received_amount NUMERIC,
        net_balance NUMERIC,
        outstanding_amount NUMERIC,
        credit_amount NUMERIC,
        collection_percentage NUMERIC,
        unpaid_projects BIGINT,
        partially_paid_projects BIGINT,
        paid_projects BIGINT,
        overpaid_projects BIGINT,
        no_budget_projects BIGINT
    ) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_verified_user() THEN RAISE EXCEPTION 'Verified user access required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT f.currency,
    COUNT(*),
    SUM(f.initial_amount),
    SUM(f.additional_amount),
    SUM(f.agreed_amount),
    SUM(f.received_amount),
    SUM(f.balance),
    SUM(f.outstanding_amount),
    SUM(f.credit_amount),
    CASE
        WHEN SUM(f.agreed_amount) = 0 THEN NULL::NUMERIC
        ELSE pg_catalog.round(
            SUM(f.received_amount) * 100 / SUM(f.agreed_amount),
            2
        )
    END,
    COUNT(*) FILTER (
        WHERE f.collection_status = 'unpaid'
    ),
    COUNT(*) FILTER (
        WHERE f.collection_status = 'partially_paid'
    ),
    COUNT(*) FILTER (
        WHERE f.collection_status = 'paid'
    ),
    COUNT(*) FILTER (
        WHERE f.collection_status = 'overpaid'
    ),
    COUNT(*) FILTER (
        WHERE f.collection_status = 'no_budget'
    )
FROM public.ds_get_my_project_finances() AS f
GROUP BY f.currency
ORDER BY f.currency;
END;
$$;
-- ============================================================
-- 16. CREATE COMPANY AND PROJECT WITH INITIAL BUDGET
-- ============================================================
-- Reuses the existing company/project creation function.
-- All operations execute within the same transaction.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_company_with_budget(
        p_company_name TEXT,
        p_project_name TEXT,
        p_service_type TEXT,
        p_currency public.project_currency,
        p_initial_amount NUMERIC,
        p_company_logo_url TEXT DEFAULT NULL,
        p_company_address TEXT DEFAULT NULL,
        p_company_city TEXT DEFAULT NULL,
        p_project_description TEXT DEFAULT NULL,
        p_included_scope TEXT DEFAULT NULL,
        p_excluded_scope TEXT DEFAULT NULL,
        p_status public.project_status DEFAULT 'pending'
    ) RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_result JSONB;
v_project_id UUID;
v_service_id UUID;
BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_validate_financial_amount(p_initial_amount, TRUE);
v_result := public.ds_create_company(
    p_company_name,
    p_project_name,
    p_service_type,
    p_currency,
    p_company_logo_url,
    p_company_address,
    p_company_city,
    p_project_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
v_project_id := (v_result->>'project_id')::UUID;
v_service_id := public.ds_create_project_service(
    v_project_id,
    'Initial project budget',
    p_initial_amount,
    'initial',
    NULL
);
RETURN v_result || pg_catalog.jsonb_build_object(
    'initial_service_id',
    v_service_id
);
END;
$$;
-- ============================================================
-- 17. CREATE PROJECT WITH INITIAL BUDGET
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_project_with_budget(
        p_company_id UUID,
        p_name TEXT,
        p_service_type TEXT,
        p_currency public.project_currency,
        p_initial_amount NUMERIC,
        p_description TEXT DEFAULT NULL,
        p_included_scope TEXT DEFAULT NULL,
        p_excluded_scope TEXT DEFAULT NULL,
        p_status public.project_status DEFAULT 'pending'
    ) RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_project_id UUID;
v_service_id UUID;
BEGIN IF NOT public.ds_is_company_admin(p_company_id) THEN RAISE EXCEPTION 'Company administration access required' USING ERRCODE = '42501';
END IF;
PERFORM public.ds_validate_financial_amount(p_initial_amount, TRUE);
v_project_id := public.ds_create_project(
    p_company_id,
    p_name,
    p_service_type,
    p_currency,
    p_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
v_service_id := public.ds_create_project_service(
    v_project_id,
    'Initial project budget',
    p_initial_amount,
    'initial',
    NULL
);
RETURN pg_catalog.jsonb_build_object(
    'project_id',
    v_project_id,
    'initial_service_id',
    v_service_id
);
END;
$$;
-- ============================================================
-- 18. UPDATE EXISTING PROJECT FUNCTION
-- ============================================================
-- Integrates the common project lock.
-- Prevents currency changes after financial records exist.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_project(
        p_project_id UUID,
        p_name TEXT,
        p_service_type TEXT,
        p_description TEXT,
        p_included_scope TEXT,
        p_excluded_scope TEXT,
        p_currency public.project_currency
    ) RETURNS UUID LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_currency public.project_currency;
BEGIN PERFORM public.ds_lock_project_for_admin(p_project_id);
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = ''
OR p_service_type IS NULL
OR pg_catalog.btrim(p_service_type) = ''
OR p_currency IS NULL THEN RAISE EXCEPTION 'Project name, service type and currency are required' USING ERRCODE = '22023';
END IF;
SELECT p.currency INTO v_currency
FROM public.projects AS p
WHERE p.id = p_project_id;
IF v_currency IS DISTINCT
FROM p_currency THEN IF EXISTS (
        SELECT 1
        FROM public.project_services AS s
        WHERE s.project_id = p_project_id
    )
    OR EXISTS (
        SELECT 1
        FROM public.payments AS pay
        WHERE pay.project_id = p_project_id
    ) THEN RAISE EXCEPTION 'Project currency cannot be changed after financial records exist' USING ERRCODE = '23514';
END IF;
END IF;
UPDATE public.projects AS p
SET name = pg_catalog.btrim(p_name),
    service_type = pg_catalog.btrim(p_service_type),
    description = NULLIF(
        pg_catalog.btrim(p_description),
        ''
    ),
    included_scope = NULLIF(
        pg_catalog.btrim(p_included_scope),
        ''
    ),
    excluded_scope = NULLIF(
        pg_catalog.btrim(p_excluded_scope),
        ''
    ),
    currency = p_currency
WHERE p.id = p_project_id
    AND (
        p.name IS DISTINCT
        FROM pg_catalog.btrim(p_name)
            OR p.service_type IS DISTINCT
        FROM pg_catalog.btrim(p_service_type)
            OR p.description IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_description),
                ''
            )
            OR p.included_scope IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_included_scope),
                ''
            )
            OR p.excluded_scope IS DISTINCT
        FROM NULLIF(
                pg_catalog.btrim(p_excluded_scope),
                ''
            )
            OR p.currency IS DISTINCT
        FROM p_currency
    );
RETURN p_project_id;
END;
$$;
-- ============================================================
-- 19. OWNERSHIP AND EXECUTION PRIVILEGES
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
        'ds_validate_financial_amount',
        'ds_lock_service_for_admin',
        'ds_lock_payment_for_admin',
        'ds_create_project_service',
        'ds_update_project_service',
        'ds_cancel_project_service',
        'ds_record_payment',
        'ds_update_payment',
        'ds_void_payment',
        'ds_get_project_services',
        'ds_get_project_payments',
        'ds_calculate_project_finances',
        'ds_get_project_finance_summary',
        'ds_get_my_project_finances',
        'ds_get_my_finance_summary',
        'ds_create_company_with_budget',
        'ds_create_project_with_budget',
        'ds_update_project'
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
    'ds_validate_financial_amount',
    'ds_lock_service_for_admin',
    'ds_lock_payment_for_admin',
    'ds_calculate_project_finances'
) THEN EXECUTE pg_catalog.format(
    'GRANT EXECUTE ON FUNCTION %s
                 TO authenticated',
    v_function.signature
);
END IF;
END LOOP;
END;
$$;
-- ============================================================
-- 20. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_validate_financial_amount(NUMERIC, BOOLEAN) IS 'Internal validation of finite monetary amounts with a maximum of two decimal places.';
COMMENT ON FUNCTION public.ds_lock_service_for_admin(UUID) IS 'Internal service lock using project-level administrator authorization.';
COMMENT ON FUNCTION public.ds_lock_payment_for_admin(UUID) IS 'Internal payment lock using project-level administrator authorization.';
COMMENT ON FUNCTION public.ds_create_project_service(
    UUID,
    TEXT,
    NUMERIC,
    public.project_service_type,
    TEXT
) IS 'Creates an initial or additional financial service for an authorized project.';
COMMENT ON FUNCTION public.ds_update_project_service(UUID, TEXT, NUMERIC, TEXT) IS 'Updates an active project service without changing its original classification.';
COMMENT ON FUNCTION public.ds_cancel_project_service(UUID) IS 'Cancels a project service without deleting its historical record.';
COMMENT ON FUNCTION public.ds_record_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) IS 'Records a manual payment in the currency of its associated project.';
COMMENT ON FUNCTION public.ds_update_payment(UUID, NUMERIC, DATE, TEXT, TEXT, TEXT) IS 'Corrects an existing recorded payment.';
COMMENT ON FUNCTION public.ds_void_payment(UUID) IS 'Voids a payment while preserving its historical record.';
COMMENT ON FUNCTION public.ds_get_project_services(
    UUID,
    public.project_service_type,
    public.project_service_status
) IS 'Returns financial services for authorized project members.';
COMMENT ON FUNCTION public.ds_get_project_payments(
    UUID,
    public.payment_status,
    DATE,
    DATE
) IS 'Returns payment history while restricting internal notes to project administrators.';
COMMENT ON FUNCTION public.ds_calculate_project_finances(UUID) IS 'Internal shared calculation of active service totals, recorded payments, outstanding balances and credits.';
COMMENT ON FUNCTION public.ds_get_project_finance_summary(UUID) IS 'Returns calculated financial indicators for an authorized project.';
COMMENT ON FUNCTION public.ds_get_my_project_finances(public.project_currency) IS 'Returns financial summaries for all projects accessible to the authenticated user.';
COMMENT ON FUNCTION public.ds_get_my_finance_summary() IS 'Returns global financial indicators grouped by project currency.';
COMMENT ON FUNCTION public.ds_create_company_with_budget(
    TEXT,
    TEXT,
    TEXT,
    public.project_currency,
    NUMERIC,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) IS 'Atomically creates a company, project, administrator membership and initial budget.';
COMMENT ON FUNCTION public.ds_create_project_with_budget(
    UUID,
    TEXT,
    TEXT,
    public.project_currency,
    NUMERIC,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) IS 'Atomically creates a project, administrator membership and initial budget.';
COMMENT ON FUNCTION public.ds_update_project(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_currency
) IS 'Updates project information using a project-level lock and protects the currency after financial records exist.';
COMMIT;
-- ============================================================
-- END OF BUSINESS FINANCE
-- ============================================================