-- ============================================================
-- D/S STUDIO
-- Migration: Constraints & Indexes
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. TIME ENTRIES — DATA INTEGRITY
-- ============================================================
-- Manual entries must always be completed.
ALTER TABLE public.time_entries
ADD CONSTRAINT time_entries_manual_status_check CHECK (
        source <> 'manual'
        OR status = 'completed'
    );
-- Completed entries must contain positive worked time.
ALTER TABLE public.time_entries
ADD CONSTRAINT time_entries_completed_duration_check CHECK (
        status <> 'completed'
        OR duration_seconds > 0
    );
-- Validate timestamps according to timer state.
--
-- running: started and resumed timestamps required.
-- paused: accumulated duration, no active resumed timestamp.
-- completed: ended timestamp required, no active resumed timestamp.
-- manual: timestamps are optional, but resumed_at must be null.
ALTER TABLE public.time_entries
ADD CONSTRAINT time_entries_state_check CHECK (
        (
            source = 'manual'
            AND status = 'completed'
            AND resumed_at IS NULL
        )
        OR (
            source = 'timer'
            AND started_at IS NOT NULL
            AND (
                (
                    status = 'running'
                    AND resumed_at IS NOT NULL
                    AND ended_at IS NULL
                )
                OR (
                    status = 'paused'
                    AND resumed_at IS NULL
                    AND ended_at IS NULL
                )
                OR (
                    status = 'completed'
                    AND resumed_at IS NULL
                    AND ended_at IS NOT NULL
                )
            )
        )
    );
-- Validate chronological consistency.
ALTER TABLE public.time_entries
ADD CONSTRAINT time_entries_timestamp_order_check CHECK (
        (
            resumed_at IS NULL
            OR (
                started_at IS NOT NULL
                AND resumed_at >= started_at
            )
        )
        AND (
            ended_at IS NULL
            OR (
                started_at IS NOT NULL
                AND ended_at >= started_at
            )
        )
    );
-- Only one running or paused timer per user.
CREATE UNIQUE INDEX time_entries_one_open_timer_per_user ON public.time_entries (user_id)
WHERE status IN ('running', 'paused');
-- ============================================================
-- 02. MEETINGS — DATA INTEGRITY
-- ============================================================
-- Response user and response timestamp must coexist.
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_response_pair_check CHECK (
        (
            responded_by IS NULL
            AND responded_at IS NULL
        )
        OR (
            responded_by IS NOT NULL
            AND responded_at IS NOT NULL
        )
    );
-- Responses cannot predate the meeting record.
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_response_date_check CHECK (
        responded_at IS NULL
        OR responded_at >= created_at
    );
-- Pending meetings must not have an existing response.
-- Confirmed and rejected meetings require a response.
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_response_status_check CHECK (
        (
            status = 'pending'
            AND responded_by IS NULL
            AND responded_at IS NULL
        )
        OR (
            status IN ('confirmed', 'rejected')
            AND responded_by IS NOT NULL
            AND responded_at IS NOT NULL
        )
        OR status IN (
            'cancelled',
            'completed',
            'no_show',
            'analyzed'
        )
    );
-- The creator cannot respond to their own proposal.
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_no_self_response_check CHECK (
        responded_by IS NULL
        OR responded_by <> created_by
    );
-- ============================================================
-- 03. MEETING CHANGE REQUESTS — DATA INTEGRITY
-- ============================================================
-- Review user and review timestamp must coexist.
ALTER TABLE public.meeting_change_requests
ADD CONSTRAINT meeting_change_requests_review_pair_check CHECK (
        (
            reviewed_by IS NULL
            AND reviewed_at IS NULL
        )
        OR (
            reviewed_by IS NOT NULL
            AND reviewed_at IS NOT NULL
        )
    );
-- Validate review state.
-- Cancelled requests may be withdrawn without a reviewer.
ALTER TABLE public.meeting_change_requests
ADD CONSTRAINT meeting_change_requests_review_status_check CHECK (
        (
            status = 'pending'
            AND reviewed_by IS NULL
            AND reviewed_at IS NULL
        )
        OR (
            status IN ('approved', 'rejected')
            AND reviewed_by IS NOT NULL
            AND reviewed_at IS NOT NULL
        )
        OR status = 'cancelled'
    );
-- Users cannot review their own change requests.
ALTER TABLE public.meeting_change_requests
ADD CONSTRAINT meeting_change_requests_no_self_review_check CHECK (
        reviewed_by IS NULL
        OR reviewed_by <> requested_by
    );
-- Reviews cannot predate the original request.
ALTER TABLE public.meeting_change_requests
ADD CONSTRAINT meeting_change_requests_review_date_check CHECK (
        reviewed_at IS NULL
        OR reviewed_at >= created_at
    );
-- Only one pending change request per meeting.
CREATE UNIQUE INDEX meeting_change_requests_one_pending ON public.meeting_change_requests (meeting_id)
WHERE status = 'pending';
-- ============================================================
-- 04. DELIVERIES — DATA INTEGRITY
-- ============================================================
-- Only delivered records may contain delivered_at.
ALTER TABLE public.deliveries
ADD CONSTRAINT deliveries_status_date_check CHECK (
        (
            status = 'delivered'
            AND delivered_at IS NOT NULL
        )
        OR (
            status <> 'delivered'
            AND delivered_at IS NULL
        )
    );
-- ============================================================
-- 05. NOTIFICATION RECIPIENTS — DATA INTEGRITY
-- ============================================================
-- Notifications cannot be read before their creation.
ALTER TABLE public.notification_recipients
ADD CONSTRAINT notification_recipients_read_date_check CHECK (
        read_at IS NULL
        OR read_at >= created_at
    );
-- ============================================================
-- 06. UPDATED_AT CONSISTENCY
-- ============================================================
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.companies
ADD CONSTRAINT companies_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.projects
ADD CONSTRAINT projects_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.project_members
ADD CONSTRAINT project_members_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.tasks
ADD CONSTRAINT tasks_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.time_entries
ADD CONSTRAINT time_entries_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.meetings
ADD CONSTRAINT meetings_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.deliveries
ADD CONSTRAINT deliveries_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.project_services
ADD CONSTRAINT project_services_updated_at_check CHECK (updated_at >= created_at);
ALTER TABLE public.payments
ADD CONSTRAINT payments_updated_at_check CHECK (updated_at >= created_at);
-- ============================================================
-- 07. PROFILES — INDEXES
-- ============================================================
CREATE INDEX profiles_role_idx ON public.profiles (role);
-- ============================================================
-- 08. PROJECTS — INDEXES
-- ============================================================
CREATE INDEX projects_company_id_idx ON public.projects (company_id);
CREATE INDEX projects_status_idx ON public.projects (status);
CREATE INDEX projects_created_by_idx ON public.projects (created_by);
-- ============================================================
-- 09. PROJECT MEMBERS — INDEXES
-- ============================================================
-- Active projects assigned to a user.
CREATE INDEX project_members_active_user_idx ON public.project_members (user_id, project_id)
WHERE is_active = true;
-- All memberships, including revoked access.
CREATE INDEX project_members_user_id_idx ON public.project_members (user_id);
-- Active members assigned to a project.
CREATE INDEX project_members_active_project_idx ON public.project_members (project_id, user_id)
WHERE is_active = true;
-- Membership audit reference.
CREATE INDEX project_members_assigned_by_idx ON public.project_members (assigned_by);
-- ============================================================
-- 10. TASKS — INDEXES
-- ============================================================
CREATE INDEX tasks_project_status_idx ON public.tasks (project_id, status);
CREATE INDEX tasks_project_priority_idx ON public.tasks (project_id, priority);
CREATE INDEX tasks_assigned_to_idx ON public.tasks (assigned_to);
CREATE INDEX tasks_created_by_idx ON public.tasks (created_by);
-- ============================================================
-- 11. TIME ENTRIES — INDEXES
-- ============================================================
CREATE INDEX time_entries_task_id_idx ON public.time_entries (task_id);
CREATE INDEX time_entries_user_worked_on_idx ON public.time_entries (user_id, worked_on DESC);
CREATE INDEX time_entries_task_worked_on_idx ON public.time_entries (task_id, worked_on DESC);
-- Completed entries used in worked-hours reports.
CREATE INDEX time_entries_completed_user_date_idx ON public.time_entries (user_id, worked_on DESC)
WHERE status = 'completed';
-- ============================================================
-- 12. MEETINGS — INDEXES
-- ============================================================
CREATE INDEX meetings_project_scheduled_at_idx ON public.meetings (project_id, scheduled_at);
CREATE INDEX meetings_status_scheduled_at_idx ON public.meetings (status, scheduled_at);
CREATE INDEX meetings_created_by_idx ON public.meetings (created_by);
CREATE INDEX meetings_responded_by_idx ON public.meetings (responded_by);
-- ============================================================
-- 13. MEETING CHANGE REQUESTS — INDEXES
-- ============================================================
CREATE INDEX meeting_change_requests_meeting_date_idx ON public.meeting_change_requests (meeting_id, created_at DESC);
CREATE INDEX meeting_change_requests_requested_by_idx ON public.meeting_change_requests (requested_by);
CREATE INDEX meeting_change_requests_reviewed_by_idx ON public.meeting_change_requests (reviewed_by);
-- ============================================================
-- 14. DELIVERIES — INDEXES
-- ============================================================
CREATE INDEX deliveries_project_scheduled_at_idx ON public.deliveries (project_id, scheduled_at);
CREATE INDEX deliveries_status_scheduled_at_idx ON public.deliveries (status, scheduled_at);
CREATE INDEX deliveries_created_by_idx ON public.deliveries (created_by);
-- ============================================================
-- 15. PROJECT SERVICES — INDEXES
-- ============================================================
CREATE INDEX project_services_project_status_idx ON public.project_services (project_id, status);
CREATE INDEX project_services_project_type_idx ON public.project_services (project_id, type);
CREATE INDEX project_services_created_by_idx ON public.project_services (created_by);
CREATE INDEX project_services_updated_by_idx ON public.project_services (updated_by);
-- ============================================================
-- 16. PAYMENTS — INDEXES
-- ============================================================
CREATE INDEX payments_project_paid_on_idx ON public.payments (project_id, paid_on DESC);
CREATE INDEX payments_project_status_idx ON public.payments (project_id, status);
CREATE INDEX payments_recorded_by_idx ON public.payments (recorded_by);
CREATE INDEX payments_updated_by_idx ON public.payments (updated_by);
-- ============================================================
-- 17. NOTIFICATIONS — INDEXES
-- ============================================================
CREATE INDEX notifications_project_created_at_idx ON public.notifications (project_id, created_at DESC);
CREATE INDEX notifications_actor_id_idx ON public.notifications (actor_id);
CREATE INDEX notifications_entity_idx ON public.notifications (entity_type, entity_id);
-- ============================================================
-- 18. NOTIFICATION RECIPIENTS — INDEXES
-- ============================================================
-- Notification inbox.
CREATE INDEX notification_recipients_user_created_at_idx ON public.notification_recipients (user_id, created_at DESC);
-- Unread notifications.
CREATE INDEX notification_recipients_unread_idx ON public.notification_recipients (user_id, created_at DESC)
WHERE read_at IS NULL;
-- ============================================================
-- 19. AUTOMATIC UPDATED_AT FUNCTION
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET search_path = '' AS $$ BEGIN NEW.updated_at := pg_catalog.now();
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_updated_at()
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 20. AUTOMATIC UPDATED_AT TRIGGERS
-- ============================================================
CREATE TRIGGER profiles_set_updated_at BEFORE
UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER companies_set_updated_at BEFORE
UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER projects_set_updated_at BEFORE
UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER project_members_set_updated_at BEFORE
UPDATE ON public.project_members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER tasks_set_updated_at BEFORE
UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER time_entries_set_updated_at BEFORE
UPDATE ON public.time_entries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER meetings_set_updated_at BEFORE
UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER deliveries_set_updated_at BEFORE
UPDATE ON public.deliveries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER project_services_set_updated_at BEFORE
UPDATE ON public.project_services FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER payments_set_updated_at BEFORE
UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
COMMIT;
-- ============================================================
-- END OF CONSTRAINTS & INDEXES
-- ============================================================