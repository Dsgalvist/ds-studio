BEGIN;
ALTER TABLE public.profiles
ADD COLUMN preferred_language_manual boolean NOT NULL DEFAULT false;
GRANT SELECT (preferred_language_manual) ON public.profiles TO authenticated;
CREATE FUNCTION public.ds_sync_profile_language(p_language text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN IF auth.uid() IS NULL
    OR NOT public.ds_is_verified_user()
    OR public.ds_current_role() NOT IN ('admin', 'client') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
END IF;
IF p_language IS NULL
OR p_language NOT IN ('es', 'en') THEN RAISE EXCEPTION 'Invalid language' USING ERRCODE = '22023';
END IF;
UPDATE public.profiles
SET preferred_language = p_language
WHERE id = auth.uid()
    AND NOT preferred_language_manual
    AND preferred_language IS DISTINCT
FROM p_language;
RETURN true;
END;
$$;
CREATE FUNCTION public.ds_save_communication_preferences(
    p_language text,
    p_manual boolean,
    p_enabled boolean,
    p_preferences jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' AS $$ BEGIN IF auth.uid() IS NULL
    OR NOT public.ds_is_verified_user()
    OR public.ds_current_role() NOT IN ('admin', 'client') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
END IF;
IF p_language IS NULL
OR p_language NOT IN ('es', 'en')
OR p_manual IS NULL
OR p_enabled IS NULL
OR p_preferences IS NULL THEN RAISE EXCEPTION 'Invalid preferences' USING ERRCODE = '22023';
END IF;
UPDATE public.profiles
SET preferred_language = p_language,
    preferred_language_manual = p_manual,
    email_notifications_enabled = p_enabled,
    email_preferences = p_preferences
WHERE id = auth.uid();
RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.ds_sync_profile_language(text),
public.ds_save_communication_preferences(text, boolean, boolean, jsonb)
FROM PUBLIC,
    anon,
    authenticated;
GRANT EXECUTE ON FUNCTION public.ds_sync_profile_language(text),
    public.ds_save_communication_preferences(text, boolean, boolean, jsonb) TO authenticated;
COMMIT;