-- ============================================================
-- D/S STUDIO
-- Migration: Business Projects
-- Architecture: ERD v2.1
-- Database: PostgreSQL / Supabase
-- ============================================================
BEGIN;
-- ============================================================
-- 01. COMPANY ADMIN AUTHORIZATION
-- ============================================================
-- Company management requires an active administrative
-- membership in at least one project belonging to the company.
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_is_company_admin(p_company_id UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
SELECT public.ds_is_admin()
    AND EXISTS (
        SELECT 1
        FROM public.projects AS p
            INNER JOIN public.project_members AS pm ON pm.project_id = p.id
        WHERE p.company_id = p_company_id
            AND pm.user_id = auth.uid()
            AND pm.is_active = true
    );
$$;
-- ============================================================
-- 02. CREATE COMPANY AND FIRST PROJECT
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_company(
        p_company_name TEXT,
        p_project_name TEXT,
        p_service_type TEXT,
        p_currency public.project_currency,
        p_company_logo_url TEXT DEFAULT NULL,
        p_company_address TEXT DEFAULT NULL,
        p_company_city TEXT DEFAULT NULL,
        p_project_description TEXT DEFAULT NULL,
        p_included_scope TEXT DEFAULT NULL,
        p_excluded_scope TEXT DEFAULT NULL,
        p_status public.project_status DEFAULT 'pending'
    ) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_actor_id UUID;
v_company_id UUID;
v_project_id UUID;
BEGIN -- Authorization
IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
v_actor_id := auth.uid();
-- Input validation
IF p_company_name IS NULL
OR pg_catalog.btrim(p_company_name) = '' THEN RAISE EXCEPTION 'Company name is required' USING ERRCODE = '22023';
END IF;
IF p_project_name IS NULL
OR pg_catalog.btrim(p_project_name) = '' THEN RAISE EXCEPTION 'Project name is required' USING ERRCODE = '22023';
END IF;
IF p_service_type IS NULL
OR pg_catalog.btrim(p_service_type) = '' THEN RAISE EXCEPTION 'Service type is required' USING ERRCODE = '22023';
END IF;
IF p_currency IS NULL THEN RAISE EXCEPTION 'Project currency is required' USING ERRCODE = '22023';
END IF;
IF p_status IS NULL THEN RAISE EXCEPTION 'Project status is required' USING ERRCODE = '22023';
END IF;
-- Create company
INSERT INTO public.companies (
        name,
        logo_url,
        address,
        city
    )
VALUES (
        pg_catalog.btrim(p_company_name),
        NULLIF(pg_catalog.btrim(p_company_logo_url), ''),
        NULLIF(pg_catalog.btrim(p_company_address), ''),
        NULLIF(pg_catalog.btrim(p_company_city), '')
    )
RETURNING id INTO v_company_id;
-- Create first project
INSERT INTO public.projects (
        company_id,
        name,
        service_type,
        description,
        included_scope,
        excluded_scope,
        currency,
        status,
        created_by
    )
VALUES (
        v_company_id,
        pg_catalog.btrim(p_project_name),
        pg_catalog.btrim(p_service_type),
        NULLIF(pg_catalog.btrim(p_project_description), ''),
        NULLIF(pg_catalog.btrim(p_included_scope), ''),
        NULLIF(pg_catalog.btrim(p_excluded_scope), ''),
        p_currency,
        p_status,
        v_actor_id
    )
RETURNING id INTO v_project_id;
-- Assign creator as active project administrator
INSERT INTO public.project_members (
        project_id,
        user_id,
        is_active,
        assigned_by
    )
VALUES (
        v_project_id,
        v_actor_id,
        true,
        v_actor_id
    );
-- Return created identifiers
RETURN pg_catalog.jsonb_build_object(
    'company_id',
    v_company_id,
    'project_id',
    v_project_id,
    'created_by',
    v_actor_id
);
END;
$$;
-- ============================================================
-- 03. UPDATE COMPANY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_company(
        p_company_id UUID,
        p_name TEXT,
        p_logo_url TEXT,
        p_address TEXT,
        p_city TEXT
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_company_admin(p_company_id) THEN RAISE EXCEPTION 'Company administration access required' USING ERRCODE = '42501';
END IF;
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = '' THEN RAISE EXCEPTION 'Company name is required' USING ERRCODE = '22023';
END IF;
UPDATE public.companies
SET name = pg_catalog.btrim(p_name),
    logo_url = NULLIF(pg_catalog.btrim(p_logo_url), ''),
    address = NULLIF(pg_catalog.btrim(p_address), ''),
    city = NULLIF(pg_catalog.btrim(p_city), '')
WHERE id = p_company_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Company not found' USING ERRCODE = 'P0002';
END IF;
RETURN p_company_id;
END;
$$;
-- ============================================================
-- 04. CREATE PROJECT FOR EXISTING COMPANY
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_create_project(
        p_company_id UUID,
        p_name TEXT,
        p_service_type TEXT,
        p_currency public.project_currency,
        p_description TEXT DEFAULT NULL,
        p_included_scope TEXT DEFAULT NULL,
        p_excluded_scope TEXT DEFAULT NULL,
        p_status public.project_status DEFAULT 'pending'
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_actor_id UUID;
v_project_id UUID;
BEGIN IF NOT public.ds_is_company_admin(p_company_id) THEN RAISE EXCEPTION 'Company administration access required' USING ERRCODE = '42501';
END IF;
v_actor_id := auth.uid();
-- Input validation
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = '' THEN RAISE EXCEPTION 'Project name is required' USING ERRCODE = '22023';
END IF;
IF p_service_type IS NULL
OR pg_catalog.btrim(p_service_type) = '' THEN RAISE EXCEPTION 'Service type is required' USING ERRCODE = '22023';
END IF;
IF p_currency IS NULL THEN RAISE EXCEPTION 'Project currency is required' USING ERRCODE = '22023';
END IF;
IF p_status IS NULL THEN RAISE EXCEPTION 'Project status is required' USING ERRCODE = '22023';
END IF;
-- Create project
INSERT INTO public.projects (
        company_id,
        name,
        service_type,
        description,
        included_scope,
        excluded_scope,
        currency,
        status,
        created_by
    )
VALUES (
        p_company_id,
        pg_catalog.btrim(p_name),
        pg_catalog.btrim(p_service_type),
        NULLIF(pg_catalog.btrim(p_description), ''),
        NULLIF(pg_catalog.btrim(p_included_scope), ''),
        NULLIF(pg_catalog.btrim(p_excluded_scope), ''),
        p_currency,
        p_status,
        v_actor_id
    )
RETURNING id INTO v_project_id;
-- Assign project creator
INSERT INTO public.project_members (
        project_id,
        user_id,
        is_active,
        assigned_by
    )
VALUES (
        v_project_id,
        v_actor_id,
        true,
        v_actor_id
    );
RETURN v_project_id;
END;
$$;
-- ============================================================
-- 05. UPDATE PROJECT INFORMATION
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_project(
        p_project_id UUID,
        p_name TEXT,
        p_service_type TEXT,
        p_description TEXT,
        p_included_scope TEXT,
        p_excluded_scope TEXT,
        p_currency public.project_currency
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_current_currency public.project_currency;
BEGIN IF NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
-- Input validation
IF p_name IS NULL
OR pg_catalog.btrim(p_name) = '' THEN RAISE EXCEPTION 'Project name is required' USING ERRCODE = '22023';
END IF;
IF p_service_type IS NULL
OR pg_catalog.btrim(p_service_type) = '' THEN RAISE EXCEPTION 'Service type is required' USING ERRCODE = '22023';
END IF;
IF p_currency IS NULL THEN RAISE EXCEPTION 'Project currency is required' USING ERRCODE = '22023';
END IF;
-- Lock project to serialize financial operations
SELECT p.currency INTO v_current_currency
FROM public.projects AS p
WHERE p.id = p_project_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE = 'P0002';
END IF;
-- Protect currency after financial records exist
IF p_currency IS DISTINCT
FROM v_current_currency THEN IF EXISTS (
        SELECT 1
        FROM public.project_services AS ps
        WHERE ps.project_id = p_project_id
    )
    OR EXISTS (
        SELECT 1
        FROM public.payments AS pay
        WHERE pay.project_id = p_project_id
    ) THEN RAISE EXCEPTION 'Project currency cannot be changed after financial records exist' USING ERRCODE = '23514';
END IF;
END IF;
-- Update project information
UPDATE public.projects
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
WHERE id = p_project_id;
RETURN p_project_id;
END;
$$;
-- ============================================================
-- 06. UPDATE PROJECT STATUS
-- ============================================================
CREATE OR REPLACE FUNCTION public.ds_update_project_status(
        p_project_id UUID,
        p_status public.project_status
    ) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$ BEGIN IF NOT public.ds_is_project_admin(p_project_id) THEN RAISE EXCEPTION 'Project administration access required' USING ERRCODE = '42501';
END IF;
IF p_status IS NULL THEN RAISE EXCEPTION 'Project status is required' USING ERRCODE = '22023';
END IF;
UPDATE public.projects
SET status = p_status
WHERE id = p_project_id
    AND status IS DISTINCT
FROM p_status;
RETURN p_project_id;
END;
$$;
-- ============================================================
-- 07. FUNCTION OWNERSHIP
-- ============================================================
ALTER FUNCTION public.ds_is_company_admin(UUID) OWNER TO postgres;
ALTER FUNCTION public.ds_create_company(
    TEXT,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) OWNER TO postgres;
ALTER FUNCTION public.ds_update_company(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT
) OWNER TO postgres;
ALTER FUNCTION public.ds_create_project(
    UUID,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) OWNER TO postgres;
ALTER FUNCTION public.ds_update_project(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_currency
) OWNER TO postgres;
ALTER FUNCTION public.ds_update_project_status(UUID, public.project_status) OWNER TO postgres;
-- ============================================================
-- 08. REVOKE DEFAULT EXECUTION PRIVILEGES
-- ============================================================
REVOKE ALL ON FUNCTION public.ds_is_company_admin(UUID),
public.ds_create_company(
    TEXT,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
),
public.ds_update_company(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT
),
public.ds_create_project(
    UUID,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
),
public.ds_update_project(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_currency
),
public.ds_update_project_status(
    UUID,
    public.project_status
)
FROM PUBLIC,
    anon,
    authenticated;
-- ============================================================
-- 09. GRANT AUTHENTICATED EXECUTION
-- ============================================================
GRANT EXECUTE ON FUNCTION public.ds_is_company_admin(UUID),
    public.ds_create_company(
        TEXT,
        TEXT,
        TEXT,
        public.project_currency,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        public.project_status
    ),
    public.ds_update_company(
        UUID,
        TEXT,
        TEXT,
        TEXT,
        TEXT
    ),
    public.ds_create_project(
        UUID,
        TEXT,
        TEXT,
        public.project_currency,
        TEXT,
        TEXT,
        TEXT,
        public.project_status
    ),
    public.ds_update_project(
        UUID,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        public.project_currency
    ),
    public.ds_update_project_status(
        UUID,
        public.project_status
    ) TO authenticated;
-- ============================================================
-- 10. DOCUMENTATION
-- ============================================================
COMMENT ON FUNCTION public.ds_is_company_admin(UUID) IS 'Checks company administration access through an active administrative project membership.';
COMMENT ON FUNCTION public.ds_create_company(
    TEXT,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) IS 'Atomically creates a company, its first project and the creator administrative membership.';
COMMENT ON FUNCTION public.ds_update_company(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT
) IS 'Updates company information after checking administrative access.';
COMMENT ON FUNCTION public.ds_create_project(
    UUID,
    TEXT,
    TEXT,
    public.project_currency,
    TEXT,
    TEXT,
    TEXT,
    public.project_status
) IS 'Creates a project for an authorized company and assigns the creator as an active member.';
COMMENT ON FUNCTION public.ds_update_project(
    UUID,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    TEXT,
    public.project_currency
) IS 'Updates project information and prevents currency changes after financial records exist.';
COMMENT ON FUNCTION public.ds_update_project_status(UUID, public.project_status) IS 'Updates project status independently of task completion.';
COMMIT;
-- ============================================================
-- END OF BUSINESS PROJECTS
-- ============================================================