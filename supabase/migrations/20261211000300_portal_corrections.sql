BEGIN;
CREATE OR REPLACE FUNCTION public.handle_new_portal_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $function$
DECLARE v_full_name TEXT;
BEGIN v_full_name := COALESCE(
    NULLIF(
        pg_catalog.btrim(
            NEW.raw_user_meta_data->>'full_name'
        ),
        ''
    ),
    NULLIF(
        pg_catalog.btrim(
            pg_catalog.concat_ws(
                ' ',
                NEW.raw_user_meta_data->>'first_name',
                NEW.raw_user_meta_data->>'last_name'
            )
        ),
        ''
    ),
    'New User'
);
INSERT INTO public.profiles (
        id,
        full_name,
        phone,
        role,
        created_at,
        updated_at
    )
VALUES (
        NEW.id,
        pg_catalog.left(v_full_name, 200),
        CASE
            WHEN pg_catalog.btrim(NEW.raw_user_meta_data->>'phone') ~ '^[+0-9().[:space:]-]{1,50}$' THEN pg_catalog.btrim(NEW.raw_user_meta_data->>'phone')
            ELSE NULL
        END,
        'client'::public.studio_role,
        pg_catalog.now(),
        pg_catalog.now()
    ) ON CONFLICT (id) DO NOTHING;
RETURN NEW;
END;
$function$;
CREATE FUNCTION public.ds_list_project_creation_admins() RETURNS TABLE(id uuid, full_name text) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
RETURN QUERY
SELECT p.id,
    p.full_name
FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
WHERE p.role = 'admin'
    AND u.email_confirmed_at IS NOT NULL
    AND u.deleted_at IS NULL
    AND (
        u.banned_until IS NULL
        OR u.banned_until <= pg_catalog.now()
    )
ORDER BY p.full_name,
    p.id;
END;
$$;
CREATE FUNCTION public.ds_create_company_with_team(
    p_company_name text,
    p_project_name text,
    p_service_type text,
    p_currency public.project_currency,
    p_initial_amount numeric,
    p_administrator_ids uuid [],
    p_company_logo_url text DEFAULT NULL,
    p_company_address text DEFAULT NULL,
    p_company_city text DEFAULT NULL,
    p_project_description text DEFAULT NULL,
    p_included_scope text DEFAULT NULL,
    p_excluded_scope text DEFAULT NULL,
    p_status public.project_status DEFAULT 'pending'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_result jsonb;
v_id uuid;
BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
    WHERE NOT EXISTS (
            SELECT 1
            FROM public.ds_list_project_creation_admins() e
            WHERE e.id = a.id
        )
) THEN RAISE EXCEPTION 'Invalid administrator' USING ERRCODE = '22023';
END IF;
v_result := public.ds_create_company_with_budget(
    p_company_name,
    p_project_name,
    p_service_type,
    p_currency,
    p_initial_amount,
    p_company_logo_url,
    p_company_address,
    p_company_city,
    p_project_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
FOR v_id IN
SELECT DISTINCT a.id
FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
WHERE a.id IS DISTINCT
FROM auth.uid() LOOP PERFORM public.ds_assign_project_member((v_result->>'project_id')::uuid, v_id);
END LOOP;
RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_create_company_with_team(
    text,
    text,
    text,
    public.project_currency,
    numeric,
    uuid [],
    text,
    text,
    text,
    text,
    text,
    text,
    public.project_status
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_create_company_with_team(
        text,
        text,
        text,
        public.project_currency,
        numeric,
        uuid [],
        text,
        text,
        text,
        text,
        text,
        text,
        public.project_status
    ) TO authenticated;
CREATE FUNCTION public.ds_create_project_with_team(
    p_company_id uuid,
    p_name text,
    p_service_type text,
    p_currency public.project_currency,
    p_initial_amount numeric,
    p_administrator_ids uuid [],
    p_description text DEFAULT NULL,
    p_included_scope text DEFAULT NULL,
    p_excluded_scope text DEFAULT NULL,
    p_status public.project_status DEFAULT 'pending'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$
DECLARE v_result jsonb;
v_id uuid;
BEGIN IF NOT public.ds_is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
END IF;
IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
    WHERE NOT EXISTS (
            SELECT 1
            FROM public.ds_list_project_creation_admins() e
            WHERE e.id = a.id
        )
) THEN RAISE EXCEPTION 'Invalid administrator' USING ERRCODE = '22023';
END IF;
v_result := public.ds_create_project_with_budget(
    p_company_id,
    p_name,
    p_service_type,
    p_currency,
    p_initial_amount,
    p_description,
    p_included_scope,
    p_excluded_scope,
    p_status
);
FOR v_id IN
SELECT DISTINCT a.id
FROM pg_catalog.unnest(p_administrator_ids) AS a(id)
WHERE a.id IS DISTINCT
FROM auth.uid() LOOP PERFORM public.ds_assign_project_member((v_result->>'project_id')::uuid, v_id);
END LOOP;
RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_create_project_with_team(
    uuid,
    text,
    text,
    public.project_currency,
    numeric,
    uuid [],
    text,
    text,
    text,
    public.project_status
)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_create_project_with_team(
        uuid,
        text,
        text,
        public.project_currency,
        numeric,
        uuid [],
        text,
        text,
        text,
        public.project_status
    ) TO authenticated;
REVOKE ALL ON FUNCTION public.ds_list_project_creation_admins()
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_list_project_creation_admins() TO authenticated;
COMMIT;