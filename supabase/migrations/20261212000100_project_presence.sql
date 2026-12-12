BEGIN;

-- No tables are created. Authorize only existing private Realtime channels.
CREATE OR REPLACE FUNCTION public.ds_can_read_project_presence(p_topic text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  project_uuid uuid;
  member_uuid uuid;
BEGIN
  IF p_topic IS NULL OR p_topic !~ '^ds-presence:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  project_uuid := pg_catalog.split_part(p_topic, ':', 2)::uuid;
  member_uuid := pg_catalog.split_part(p_topic, ':', 3)::uuid;
  RETURN public.ds_is_project_member(project_uuid)
    AND EXISTS (
      SELECT 1 FROM public.project_members pm
      JOIN auth.users u ON u.id = pm.user_id
      WHERE pm.project_id = project_uuid AND pm.user_id = member_uuid
        AND pm.is_active AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL
        AND (u.banned_until IS NULL OR u.banned_until <= pg_catalog.now())
    );
END;
$$;
REVOKE ALL ON FUNCTION public.ds_can_read_project_presence(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ds_can_read_project_presence(text) TO authenticated;

CREATE POLICY ds_project_presence_read ON realtime.messages
FOR SELECT TO authenticated
USING (extension = 'presence' AND public.ds_can_read_project_presence(realtime.topic()));

CREATE POLICY ds_project_presence_write ON realtime.messages
FOR INSERT TO authenticated
WITH CHECK (extension = 'presence'
  AND public.ds_can_read_project_presence(realtime.topic())
  AND pg_catalog.split_part(realtime.topic(), ':', 3) = auth.uid()::text);

COMMIT;
