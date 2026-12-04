-- ============================================================
-- D/S STUDIO
-- Migration: Core Schema
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- Application tables: 13
-- External entity: auth.users
-- ============================================================
BEGIN;
-- ============================================================
-- 01. ENUM TYPES
-- ============================================================
CREATE TYPE public.studio_role AS ENUM ('admin', 'client');
CREATE TYPE public.project_currency AS ENUM ('CAD', 'COP');
CREATE TYPE public.project_status AS ENUM (
    'lead',
    'pending',
    'active',
    'on_hold',
    'completed',
    'cancelled'
);
CREATE TYPE public.task_status AS ENUM (
    'todo',
    'in_progress',
    'blocked',
    'done'
);
CREATE TYPE public.task_priority AS ENUM (
    'low',
    'medium',
    'high',
    'urgent'
);
CREATE TYPE public.time_entry_source AS ENUM ('timer', 'manual');
CREATE TYPE public.time_entry_status AS ENUM (
    'running',
    'paused',
    'completed'
);
CREATE TYPE public.meeting_status AS ENUM (
    'pending',
    'confirmed',
    'rejected',
    'cancelled',
    'completed',
    'no_show',
    'analyzed'
);
CREATE TYPE public.meeting_change_status AS ENUM (
    'pending',
    'approved',
    'rejected',
    'cancelled'
);
CREATE TYPE public.delivery_status AS ENUM (
    'pending',
    'scheduled',
    'delivered',
    'cancelled'
);
CREATE TYPE public.project_service_type AS ENUM ('initial', 'additional');
CREATE TYPE public.project_service_status AS ENUM ('active', 'cancelled');
CREATE TYPE public.payment_status AS ENUM ('recorded', 'voided');
-- ============================================================
-- 02. PROFILES
-- ============================================================
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY,
    full_name TEXT NOT NULL,
    role public.studio_role NOT NULL DEFAULT 'client',
    phone TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    address TEXT,
    city TEXT,
    CONSTRAINT profiles_auth_user_fk FOREIGN KEY (id) REFERENCES auth.users (id) ON DELETE RESTRICT,
    CONSTRAINT profiles_full_name_check CHECK (length(btrim(full_name)) > 0)
);
-- ============================================================
-- 03. COMPANIES
-- ============================================================
CREATE TABLE public.companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    logo_url TEXT,
    address TEXT,
    city TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT companies_name_check CHECK (length(btrim(name)) > 0)
);
-- ============================================================
-- 04. PROJECTS
-- ============================================================
CREATE TABLE public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    name TEXT NOT NULL,
    service_type TEXT NOT NULL,
    description TEXT,
    included_scope TEXT,
    excluded_scope TEXT,
    currency public.project_currency NOT NULL,
    status public.project_status NOT NULL DEFAULT 'pending',
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT projects_company_fk FOREIGN KEY (company_id) REFERENCES public.companies (id) ON DELETE RESTRICT,
    CONSTRAINT projects_created_by_fk FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT projects_name_check CHECK (length(btrim(name)) > 0),
    CONSTRAINT projects_service_type_check CHECK (length(btrim(service_type)) > 0)
);
-- ============================================================
-- 05. PROJECT MEMBERS
-- ============================================================
CREATE TABLE public.project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    user_id UUID NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    assigned_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT project_members_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT project_members_user_fk FOREIGN KEY (user_id) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT project_members_assigned_by_fk FOREIGN KEY (assigned_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT project_members_project_user_unique UNIQUE (project_id, user_id)
);
-- ============================================================
-- 06. TASKS
-- ============================================================
CREATE TABLE public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    assigned_to UUID,
    title TEXT NOT NULL,
    description TEXT,
    status public.task_status NOT NULL DEFAULT 'todo',
    priority public.task_priority NOT NULL DEFAULT 'medium',
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT tasks_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT tasks_assigned_to_fk FOREIGN KEY (assigned_to) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT tasks_created_by_fk FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT tasks_title_check CHECK (length(btrim(title)) > 0)
);
-- ============================================================
-- 07. TIME ENTRIES
-- ============================================================
CREATE TABLE public.time_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL,
    user_id UUID NOT NULL,
    description TEXT,
    duration_seconds BIGINT NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ,
    resumed_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    worked_on DATE NOT NULL,
    source public.time_entry_source NOT NULL,
    status public.time_entry_status NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT time_entries_task_fk FOREIGN KEY (task_id) REFERENCES public.tasks (id) ON DELETE RESTRICT,
    CONSTRAINT time_entries_user_fk FOREIGN KEY (user_id) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT time_entries_duration_check CHECK (duration_seconds >= 0)
);
-- ============================================================
-- 08. MEETINGS
-- ============================================================
CREATE TABLE public.meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    scheduled_at TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL,
    meeting_url TEXT,
    status public.meeting_status NOT NULL DEFAULT 'pending',
    notes TEXT,
    created_by UUID NOT NULL,
    responded_by UUID,
    responded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT meetings_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT meetings_created_by_fk FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT meetings_responded_by_fk FOREIGN KEY (responded_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT meetings_title_check CHECK (length(btrim(title)) > 0),
    CONSTRAINT meetings_duration_check CHECK (duration_minutes > 0)
);
-- ============================================================
-- 09. MEETING CHANGE REQUESTS
-- ============================================================
CREATE TABLE public.meeting_change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL,
    requested_by UUID NOT NULL,
    proposed_changes JSONB NOT NULL,
    reason TEXT,
    status public.meeting_change_status NOT NULL DEFAULT 'pending',
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT meeting_change_requests_meeting_fk FOREIGN KEY (meeting_id) REFERENCES public.meetings (id) ON DELETE RESTRICT,
    CONSTRAINT meeting_change_requests_requested_by_fk FOREIGN KEY (requested_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT meeting_change_requests_reviewed_by_fk FOREIGN KEY (reviewed_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT meeting_change_requests_json_check CHECK (
        jsonb_typeof(proposed_changes) = 'object'
        AND proposed_changes <> '{}'::jsonb
    )
);
-- ============================================================
-- 10. DELIVERIES
-- ============================================================
CREATE TABLE public.deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    scheduled_at TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    status public.delivery_status NOT NULL DEFAULT 'pending',
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT deliveries_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT deliveries_created_by_fk FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT deliveries_title_check CHECK (length(btrim(title)) > 0)
);
-- ============================================================
-- 11. PROJECT SERVICES
-- ============================================================
CREATE TABLE public.project_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    amount NUMERIC(15, 2) NOT NULL,
    type public.project_service_type NOT NULL,
    status public.project_service_status NOT NULL DEFAULT 'active',
    created_by UUID NOT NULL,
    updated_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT project_services_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT project_services_created_by_fk FOREIGN KEY (created_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT project_services_updated_by_fk FOREIGN KEY (updated_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT project_services_name_check CHECK (length(btrim(name)) > 0),
    CONSTRAINT project_services_amount_check CHECK (
        amount >= 0
        AND amount <> 'NaN'::numeric
    )
);
-- ============================================================
-- 12. PAYMENTS
-- ============================================================
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    amount NUMERIC(15, 2) NOT NULL,
    paid_on DATE NOT NULL,
    method TEXT,
    reference TEXT,
    notes TEXT,
    status public.payment_status NOT NULL DEFAULT 'recorded',
    recorded_by UUID NOT NULL,
    updated_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT payments_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT payments_recorded_by_fk FOREIGN KEY (recorded_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT payments_updated_by_fk FOREIGN KEY (updated_by) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT payments_amount_check CHECK (
        amount > 0
        AND amount <> 'NaN'::numeric
    )
);
-- ============================================================
-- 13. NOTIFICATIONS
-- ============================================================
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    actor_id UUID,
    event_type TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    event_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT notifications_project_fk FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE RESTRICT,
    CONSTRAINT notifications_actor_fk FOREIGN KEY (actor_id) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT notifications_event_key_unique UNIQUE (event_key),
    CONSTRAINT notifications_event_type_check CHECK (length(btrim(event_type)) > 0),
    CONSTRAINT notifications_entity_type_check CHECK (length(btrim(entity_type)) > 0),
    CONSTRAINT notifications_event_key_check CHECK (length(btrim(event_key)) > 0),
    CONSTRAINT notifications_metadata_check CHECK (jsonb_typeof(metadata) = 'object')
);
-- ============================================================
-- 14. NOTIFICATION RECIPIENTS
-- ============================================================
CREATE TABLE public.notification_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL,
    user_id UUID NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT notification_recipients_notification_fk FOREIGN KEY (notification_id) REFERENCES public.notifications (id) ON DELETE CASCADE,
    CONSTRAINT notification_recipients_user_fk FOREIGN KEY (user_id) REFERENCES public.profiles (id) ON DELETE RESTRICT,
    CONSTRAINT notification_recipients_unique UNIQUE (notification_id, user_id)
);
-- ============================================================
-- 15. ENABLE ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_recipients ENABLE ROW LEVEL SECURITY;
-- ============================================================
-- 16. INITIAL SECURITY BASELINE
-- ============================================================
-- No direct application access until explicit permissions
-- and RLS policies are implemented in subsequent migrations.
-- ============================================================
REVOKE ALL PRIVILEGES ON TABLE public.profiles,
public.companies,
public.projects,
public.project_members,
public.tasks,
public.time_entries,
public.meetings,
public.meeting_change_requests,
public.deliveries,
public.project_services,
public.payments,
public.notifications,
public.notification_recipients
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 17. TABLE DOCUMENTATION
-- ============================================================
COMMENT ON TABLE public.profiles IS 'Application profiles linked to Supabase Auth identities.';
COMMENT ON TABLE public.companies IS 'Companies associated with studio projects.';
COMMENT ON TABLE public.projects IS 'Central project entity containing scope, service, currency and status.';
COMMENT ON TABLE public.project_members IS 'Project membership and access assignments for admins and clients.';
COMMENT ON TABLE public.tasks IS 'Project tasks, assignments, priorities and progress.';
COMMENT ON TABLE public.time_entries IS 'Manual and timer-based work records associated with tasks.';
COMMENT ON TABLE public.meetings IS 'Project meetings and their current scheduling status.';
COMMENT ON TABLE public.meeting_change_requests IS 'Meeting changes requiring approval from the opposite party.';
COMMENT ON TABLE public.deliveries IS 'Project deliverables and delivery schedules.';
COMMENT ON TABLE public.project_services IS 'Initial and additional project services with agreed amounts.';
COMMENT ON TABLE public.payments IS 'Manually recorded project payments.';
COMMENT ON TABLE public.notifications IS 'Central project notification events.';
COMMENT ON TABLE public.notification_recipients IS 'Notification recipients and individual read status.';
COMMIT;
-- ============================================================
-- END OF CORE SCHEMA
-- ============================================================