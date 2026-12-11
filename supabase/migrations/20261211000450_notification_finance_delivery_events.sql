BEGIN;
CREATE OR REPLACE FUNCTION public.ds_notify_payment_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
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
    CASE
        WHEN OLD.status = 'voided'
        AND NEW.status = 'recorded' THEN 'payment.restored'
        WHEN NEW.status = 'voided' THEN 'payment.voided_updated'
        ELSE 'payment.updated'
    END,
    'payment',
    NEW.id,
    v_metadata
);
RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_notify_service_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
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
v_event_type := CASE
    WHEN OLD.status = 'cancelled'
    AND NEW.status = 'active' THEN 'service.reactivated'
    WHEN NEW.status = 'cancelled' THEN 'service.cancelled_updated'
    ELSE 'service.updated'
END;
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
WHEN 'cancelled' THEN v_event_type := 'meeting.withdrawn';
WHEN 'completed' THEN v_event_type := 'meeting.completed';
WHEN 'no_show' THEN v_event_type := 'meeting.no_show';
WHEN 'analyzed' THEN v_event_type := NULL;
ELSE v_event_type := NULL;
END CASE
;
IF OLD.status IN ('completed', 'no_show')
AND NEW.status IN ('completed', 'no_show') THEN v_event_type := 'meeting.outcome_corrected';
END IF;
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
CREATE OR REPLACE FUNCTION public.ds_notify_delivery_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_event_type TEXT;
v_changed_fields TEXT [] := ARRAY []::TEXT [];
BEGIN -- New delivery.
IF TG_OP = 'INSERT' THEN PERFORM public.ds_emit_notification(
    NEW.project_id,
    'delivery.created',
    'delivery',
    NEW.id,
    'delivery.created:' || NEW.id::TEXT,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'status',
        NEW.status,
        'scheduled_at',
        NEW.scheduled_at
    )
);
RETURN NEW;
END IF;
-- One event per meaningful update. Closed-state corrections take precedence.
IF OLD.status IS DISTINCT
FROM NEW.status
    OR OLD.scheduled_at IS DISTINCT
FROM NEW.scheduled_at
    OR OLD.delivered_at IS DISTINCT
FROM NEW.delivered_at
    OR OLD.title IS DISTINCT
FROM NEW.title
    OR OLD.description IS DISTINCT
FROM NEW.description THEN v_event_type := CASE
        WHEN OLD.status IN ('delivered', 'cancelled') THEN 'delivery.closed_corrected'
        WHEN NEW.status = 'cancelled' THEN 'delivery.cancelled'
        WHEN NEW.status = 'delivered'
        AND OLD.status IS DISTINCT
        FROM NEW.status THEN 'delivery.delivered'
            WHEN NEW.status = 'scheduled'
            AND OLD.status IS DISTINCT
        FROM NEW.status THEN 'delivery.scheduled'
            WHEN OLD.scheduled_at IS DISTINCT
        FROM NEW.scheduled_at THEN 'delivery.rescheduled'
            ELSE 'delivery.updated'
    END;
PERFORM public.ds_emit_business_event(
    NEW.project_id,
    v_event_type,
    'delivery',
    NEW.id,
    pg_catalog.jsonb_build_object(
        'title',
        NEW.title,
        'previous_status',
        OLD.status,
        'new_status',
        NEW.status,
        'previous_scheduled_at',
        OLD.scheduled_at,
        'scheduled_at',
        NEW.scheduled_at,
        'delivered_at',
        NEW.delivered_at
    )
);
END IF;
RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.ds_should_send_notification_email(
        p_event_type text,
        p_role studio_role,
        p_metadata jsonb
    ) RETURNS boolean LANGUAGE sql IMMUTABLE
SET search_path TO '' AS $function$
SELECT COALESCE(
        CASE
            WHEN p_role NOT IN ('admin', 'client') THEN false -- Events enabled for both roles.
            WHEN p_event_type IN (
                'project.created',
                'project.completed',
                'member.invited',
                'member.assigned',
                'delivery.created',
                'meeting.created',
                'meeting.confirmed',
                'meeting.rejected',
                'meeting.rescheduled',
                'meeting.change_rejected',
                'meeting.reminder',
                'meeting.completed',
                'payment.recorded',
                'finance.fully_paid',
                'finance.credit_generated'
            ) THEN true -- Project status changes.
            WHEN p_event_type = 'meeting.cancelled' THEN p_metadata->>'action' = 'cancel'
            AND p_metadata->>'request_status' = 'approved'
            WHEN p_event_type = 'project.status_changed' THEN CASE
                WHEN p_metadata->>'new_status' = 'completed' THEN true
                ELSE p_role = 'client'
            END -- Client-only emails.
            WHEN p_event_type IN (
                'project.progress_updated',
                'delivery.updated',
                'delivery.rescheduled'
            ) THEN p_role = 'client' -- Administrator-only emails.
            WHEN p_event_type IN (
                'task.assigned',
                'task.reassigned',
                'delivery.approved',
                'delivery.rejected',
                'meeting.reschedule_requested'
            ) THEN p_role = 'admin' -- Additional services only.
            WHEN p_event_type = 'service.created' THEN p_metadata->>'type' = 'additional' -- Everything else is portal-only.
            ELSE false
        END,
        false
    );
$function$;
CREATE OR REPLACE FUNCTION public.ds_notify_finance_transition() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_fin record;
v_old_agreed numeric;
v_old_received numeric;
v_old_contribution numeric := 0;
v_new_contribution numeric := 0;
BEGIN
SELECT * INTO STRICT v_fin
FROM public.ds_calculate_project_finances(NEW.project_id);
v_old_agreed := v_fin.agreed_amount;
v_old_received := v_fin.received_amount;
IF TG_TABLE_NAME = 'payments' THEN IF TG_OP = 'UPDATE' THEN IF OLD.status = 'recorded' THEN v_old_contribution := OLD.amount;
END IF;
END IF;
IF NEW.status = 'recorded' THEN v_new_contribution := NEW.amount;
END IF;
v_old_received := v_old_received - v_new_contribution + v_old_contribution;
ELSE IF TG_OP = 'UPDATE' THEN IF OLD.status = 'active' THEN v_old_contribution := OLD.amount;
END IF;
END IF;
IF NEW.status = 'active' THEN v_new_contribution := NEW.amount;
END IF;
v_old_agreed := v_old_agreed - v_new_contribution + v_old_contribution;
END IF;
IF v_fin.agreed_amount > 0
AND v_fin.received_amount >= v_fin.agreed_amount
AND (
    v_old_agreed <= 0
    OR v_old_received < v_old_agreed
) THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'finance.fully_paid',
    'project',
    NEW.project_id,
    pg_catalog.jsonb_build_object(
        'currency',
        v_fin.currency,
        'agreed_amount',
        v_fin.agreed_amount,
        'received_amount',
        v_fin.received_amount,
        'outstanding_amount',
        v_fin.outstanding_amount
    )
);
END IF;
IF v_fin.credit_amount > 0
AND v_old_received <= v_old_agreed THEN PERFORM public.ds_emit_business_event(
    NEW.project_id,
    'finance.credit_generated',
    'project',
    NEW.project_id,
    pg_catalog.jsonb_build_object(
        'currency',
        v_fin.currency,
        'credit_amount',
        v_fin.credit_amount
    )
);
END IF;
RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.ds_notify_finance_transition()
FROM PUBLIC,
    anon,
    authenticated;
DROP TRIGGER IF EXISTS payments_notify_finance_transition ON public.payments;
CREATE TRIGGER payments_notify_finance_transition
AFTER
INSERT
    OR
UPDATE OF amount,
    status ON public.payments FOR EACH ROW EXECUTE FUNCTION public.ds_notify_finance_transition();
DROP TRIGGER IF EXISTS services_notify_finance_transition ON public.project_services;
CREATE TRIGGER services_notify_finance_transition
AFTER
INSERT
    OR
UPDATE OF amount,
    status ON public.project_services FOR EACH ROW EXECUTE FUNCTION public.ds_notify_finance_transition();
COMMIT;