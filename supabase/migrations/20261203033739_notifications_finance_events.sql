-- ============================================================
-- D/S STUDIO
-- Migration: Notifications Finance Events
-- Phase: 6.4
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. PROJECT SERVICE EVENTS
-- ============================================================
-- Handles:
--   - Initial services
--   - Additional services
--   - Service updates
--   - Service cancellations
--
-- Currency is inherited from the associated project.
-- No financial records are modified by this trigger.
-- ============================================================
CREATE FUNCTION public.ds_notify_service_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_currency public.project_currency;
v_event_type TEXT;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
v_metadata JSONB;
BEGIN -- ========================================================
-- PROJECT CURRENCY
-- ========================================================
SELECT p.currency INTO STRICT v_currency
FROM public.projects AS p
WHERE p.id = NEW.project_id;
-- ========================================================
-- NEW SERVICE
-- ========================================================
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'service.created',
    'project_service',
    NEW.id,
    'service.created:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'name',
        NEW.name,
        'type',
        NEW.type,
        'amount',
        NEW.amount,
        'currency',
        v_currency,
        'status',
        NEW.status
    )
);
RETURN NEW;
END IF;
-- ========================================================
-- SERVICE CANCELLATION
-- ========================================================
IF OLD.status IS DISTINCT
FROM NEW.status
    AND NEW.status = 'cancelled' THEN PERFORM public.ds_emit_business_event(
        NEW.project_id,
        'service.cancelled',
        'project_service',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'name',
            NEW.name,
            'type',
            NEW.type,
            'amount',
            NEW.amount,
            'currency',
            v_currency,
            'previous_status',
            OLD.status,
            'new_status',
            NEW.status
        )
    );
RETURN NEW;
END IF;
-- ========================================================
-- DETECT MEANINGFUL CHANGES
-- ========================================================
IF OLD.name IS DISTINCT
FROM NEW.name THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'name'
    );
END IF;
IF OLD.description IS DISTINCT
FROM NEW.description THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'description'
    );
END IF;
IF OLD.amount IS DISTINCT
FROM NEW.amount THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'amount'
    );
END IF;
IF OLD.type IS DISTINCT
FROM NEW.type THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'type'
    );
END IF;
IF OLD.status IS DISTINCT
FROM NEW.status THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'status'
    );
END IF;
-- ========================================================
-- NO-OP PROTECTION
-- ========================================================
IF pg_catalog.cardinality(v_changed_fields) = 0 THEN RETURN NEW;
END IF;
-- ========================================================
-- SHARED METADATA
-- ========================================================
v_event_type := 'service.updated';
v_metadata := pg_catalog.jsonb_build_object(
    'name',
    NEW.name,
    'type',
    NEW.type,
    'currency',
    v_currency,
    'status',
    NEW.status,
    'changed_fields',
    v_changed_fields
);
-- Include previous and new amounts only when changed.
IF OLD.amount IS DISTINCT
FROM NEW.amount THEN v_metadata := v_metadata || pg_catalog.jsonb_build_object(
        'previous_amount',
        OLD.amount,
        'new_amount',
        NEW.amount
    );
END IF;
IF OLD.status IS DISTINCT
FROM NEW.status THEN v_metadata := v_metadata || pg_catalog.jsonb_build_object(
        'previous_status',
        OLD.status,
        'new_status',
        NEW.status
    );
END IF;
-- ========================================================
-- EMIT SERVICE UPDATE
-- ========================================================
PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'project_service',
    NEW.id,
    v_metadata
);
RETURN NEW;
END;
$$;
-- ============================================================
-- 02. PAYMENT EVENTS
-- ============================================================
-- Handles:
--   - Payment recording
--   - Payment corrections
--   - Payment voiding
--
-- Excludes:
--   - Private notes
--   - Payment reference
--   - Payment method
--   - Banking information
--
-- A voided payment is not a refund.
-- ============================================================
CREATE FUNCTION public.ds_notify_payment_changes() RETURNS TRIGGER LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_currency public.project_currency;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
v_metadata JSONB;
BEGIN -- ========================================================
-- PROJECT CURRENCY
-- ========================================================
SELECT p.currency INTO STRICT v_currency
FROM public.projects AS p
WHERE p.id = NEW.project_id;
-- ========================================================
-- NEW PAYMENT
-- ========================================================
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'payment.recorded',
    'payment',
    NEW.id,
    'payment.recorded:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'amount',
        NEW.amount,
        'currency',
        v_currency,
        'paid_on',
        NEW.paid_on,
        'status',
        NEW.status
    )
);
RETURN NEW;
END IF;
-- ========================================================
-- PAYMENT VOIDING
-- ========================================================
IF OLD.status IS DISTINCT
FROM NEW.status
    AND NEW.status = 'voided' THEN PERFORM public.ds_emit_business_event(
        NEW.project_id,
        'payment.voided',
        'payment',
        NEW.id,
        pg_catalog.jsonb_build_object(
            'amount',
            NEW.amount,
            'currency',
            v_currency,
            'paid_on',
            NEW.paid_on,
            'previous_status',
            OLD.status,
            'new_status',
            NEW.status
        )
    );
RETURN NEW;
END IF;
-- ========================================================
-- PAYMENT AMOUNT
-- ========================================================
IF OLD.amount IS DISTINCT
FROM NEW.amount THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'amount'
    );
END IF;
-- ========================================================
-- PAYMENT DATE
-- ========================================================
IF OLD.paid_on IS DISTINCT
FROM NEW.paid_on THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'paid_on'
    );
END IF;
-- ========================================================
-- PAYMENT METHOD
-- ========================================================
-- Notify that the method changed, without including
-- its previous or new value.
-- ========================================================
IF OLD.method IS DISTINCT
FROM NEW.method THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'method'
    );
END IF;
-- ========================================================
-- PAYMENT REFERENCE
-- ========================================================
IF OLD.reference IS DISTINCT
FROM NEW.reference THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'reference'
    );
END IF;
-- ========================================================
-- PAYMENT STATUS
-- ========================================================
IF OLD.status IS DISTINCT
FROM NEW.status THEN v_changed_fields := pg_catalog.array_append(
        v_changed_fields,
        'status'
    );
END IF;
-- ========================================================
-- PRIVATE NOTES / NO-OP PROTECTION
-- ========================================================
-- Changes to notes, updated_by or updated_at alone
-- do not generate shared notifications.
-- ========================================================
IF pg_catalog.cardinality(v_changed_fields) = 0 THEN RETURN NEW;
END IF;
-- ========================================================
-- SHARED METADATA
-- ========================================================
v_metadata := pg_catalog.jsonb_build_object(
    'currency',
    v_currency,
    'status',
    NEW.status,
    'changed_fields',
    v_changed_fields
);
IF OLD.amount IS DISTINCT
FROM NEW.amount THEN v_metadata := v_metadata || pg_catalog.jsonb_build_object(
        'previous_amount',
        OLD.amount,
        'new_amount',
        NEW.amount
    );
END IF;
IF OLD.paid_on IS DISTINCT
FROM NEW.paid_on THEN v_metadata := v_metadata || pg_catalog.jsonb_build_object(
        'previous_paid_on',
        OLD.paid_on,
        'new_paid_on',
        NEW.paid_on
    );
END IF;
IF OLD.status IS DISTINCT
FROM NEW.status THEN v_metadata := v_metadata || pg_catalog.jsonb_build_object(
        'previous_status',
        OLD.status,
        'new_status',
        NEW.status
    );
END IF;
-- ========================================================
-- EMIT PAYMENT UPDATE
-- ========================================================
PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'payment.updated',
    'payment',
    NEW.id,
    v_metadata
);
RETURN NEW;
END;
$$;
-- ============================================================
-- 03. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_notify_service_changes() OWNER TO postgres;
ALTER FUNCTION public.ds_notify_payment_changes() OWNER TO postgres;
-- ============================================================
-- 04. FUNCTION PRIVILEGES
-- ============================================================
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_notify_service_changes()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.ds_notify_payment_changes()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
-- ============================================================
-- 05. PROJECT SERVICES TRIGGER
-- ============================================================
CREATE TRIGGER project_services_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.project_services FOR EACH ROW EXECUTE FUNCTION public.ds_notify_service_changes();
-- ============================================================
-- 06. PAYMENTS TRIGGER
-- ============================================================
CREATE TRIGGER payments_notify_changes
AFTER
INSERT
    OR
UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.ds_notify_payment_changes();
-- ============================================================
-- 07. FUNCTION DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_notify_service_changes() IS 'Emits project service creation, update and cancellation events using the project currency.';
COMMENT ON FUNCTION public.ds_notify_payment_changes() IS 'Emits payment recording, correction and voiding events without exposing private financial notes or payment reference values.';
-- ============================================================
-- 08. FINAL SECURITY ASSERTIONS
-- ============================================================
DO $$
DECLARE v_function_count INTEGER;
v_unsafe_functions INTEGER;
v_trigger_count INTEGER;
BEGIN
SELECT COUNT(*) INTO v_function_count
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND p.proname IN (
        'ds_notify_service_changes',
        'ds_notify_payment_changes'
    );
IF v_function_count <> 2 THEN RAISE EXCEPTION 'Expected 2 finance event functions, found %',
v_function_count;
END IF;
-- ========================================================
-- GLOBAL DS FUNCTION SECURITY AUDIT
-- ========================================================
SELECT COUNT(*) INTO v_unsafe_functions
FROM pg_catalog.pg_proc AS p
WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
    AND pg_catalog.left(p.proname, 3) = 'ds_'
    AND (
        NOT p.prosecdef
        OR pg_catalog.pg_get_userbyid(p.proowner) <> 'postgres'
        OR pg_catalog.has_function_privilege(
            'anon',
            p.oid,
            'EXECUTE'
        )
        OR pg_catalog.has_function_privilege(
            'service_role',
            p.oid,
            'EXECUTE'
        )
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.unnest(p.proconfig) AS cfg(setting)
            WHERE cfg.setting IN (
                    'search_path=',
                    'search_path=""'
                )
        )
        OR EXISTS (
            SELECT 1
            FROM pg_catalog.aclexplode(
                    COALESCE(
                        p.proacl,
                        pg_catalog.acldefault(
                            'f',
                            p.proowner
                        )
                    )
                ) AS acl
            WHERE acl.grantee = 0
                AND acl.privilege_type = 'EXECUTE'
        )
    );
IF v_unsafe_functions > 0 THEN RAISE EXCEPTION 'Finance event security audit failed: %',
v_unsafe_functions;
END IF;
-- ========================================================
-- INTERNAL FUNCTION ACCESS
-- ========================================================
IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    WHERE p.pronamespace = 'public'::pg_catalog.regnamespace
        AND p.proname IN (
            'ds_notify_service_changes',
            'ds_notify_payment_changes'
        )
        AND pg_catalog.has_function_privilege(
            'authenticated',
            p.oid,
            'EXECUTE'
        )
) THEN RAISE EXCEPTION 'Finance event functions must be internal';
END IF;
-- ========================================================
-- TRIGGER AUDIT
-- ========================================================
SELECT COUNT(*) INTO v_trigger_count
FROM pg_catalog.pg_trigger AS t
    INNER JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND NOT t.tgisinternal
    AND t.tgenabled = 'O'
    AND (
        (
            c.relname = 'project_services'
            AND t.tgname = 'project_services_notify_changes'
            AND t.tgfoid = 'public.ds_notify_service_changes()'::pg_catalog.regprocedure
        )
        OR (
            c.relname = 'payments'
            AND t.tgname = 'payments_notify_changes'
            AND t.tgfoid = 'public.ds_notify_payment_changes()'::pg_catalog.regprocedure
        )
    );
IF v_trigger_count <> 2 THEN RAISE EXCEPTION 'Expected 2 finance event triggers, found %',
v_trigger_count;
END IF;
RAISE NOTICE 'Finance event functions secured: %',
v_function_count;
RAISE NOTICE 'Finance event triggers installed: %',
v_trigger_count;
RAISE NOTICE 'Finance events security assertions passed.';
END;
$$;
COMMIT;
-- ============================================================
-- END OF NOTIFICATIONS FINANCE EVENTS
-- ============================================================