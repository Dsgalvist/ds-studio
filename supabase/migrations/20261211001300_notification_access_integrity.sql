BEGIN;
CREATE OR REPLACE FUNCTION public.ds_discard_revoked_member_emails() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $function$ BEGIN
UPDATE public.notification_recipients AS r
SET email_status = 'skipped',
    email_claimed_until = NULL,
    email_last_error = 'Project access revoked'
FROM public.notifications AS n
WHERE n.id = r.notification_id
    AND n.project_id = NEW.project_id
    AND r.user_id = NEW.user_id
    AND r.email_status IN ('pending', 'processing');
RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.ds_discard_revoked_member_emails()
FROM PUBLIC,
    anon,
    authenticated,
    service_role;
DROP TRIGGER IF EXISTS ds_discard_revoked_member_emails ON public.project_members;
CREATE TRIGGER ds_discard_revoked_member_emails
AFTER
UPDATE OF is_active ON public.project_members FOR EACH ROW
    WHEN (
        OLD.is_active IS TRUE
        AND NEW.is_active IS FALSE
    ) EXECUTE FUNCTION public.ds_discard_revoked_member_emails();
DO $$ BEGIN IF (
    SELECT count(*)
    FROM information_schema.tables
    WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
) <> 13 THEN RAISE EXCEPTION 'Expected exactly 13 public tables';
END IF;
END;
$$;
COMMIT;