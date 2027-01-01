-- Apply after setup_buddy_reports.sql. Management IDs never authorize reads.
BEGIN;
ALTER TABLE public.home_base_grants
  ADD COLUMN IF NOT EXISTS sharing_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS home_base_grants_sharing_id
  ON public.home_base_grants(sharing_id);

CREATE OR REPLACE FUNCTION public.buddy_sharing_links(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', g.sharing_id, 'created', g.created_at, 'suits', g.buddy_suits,
    'reports', g.buddy_reports, 'history', g.wallet_history
  ) ORDER BY g.created_at DESC, g.sharing_id), '[]'::jsonb)
  FROM public.home_base_grants g WHERE g.profile_id = p_profile_id);
END $$;

CREATE OR REPLACE FUNCTION public.set_buddy_sharing(p_profile_id uuid, p_link_id uuid, p_enabled boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  enabled boolean;
BEGIN
  IF public.home_base_parent_reauthenticated() IS NOT TRUE THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;
  PERFORM public.plan_family_child_user(p_profile_id);
  UPDATE public.home_base_grants SET buddy_suits = p_enabled
    WHERE profile_id = p_profile_id AND sharing_id = p_link_id AND p_enabled IS NOT NULL
    RETURNING buddy_suits INTO enabled;
  IF NOT FOUND THEN RAISE EXCEPTION 'Connection unavailable'; END IF;
  RETURN enabled;
END $$;

REVOKE ALL ON FUNCTION public.buddy_sharing_links(uuid), public.set_buddy_sharing(uuid,uuid,boolean)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.buddy_sharing_links(uuid), public.set_buddy_sharing(uuid,uuid,boolean)
  TO authenticated;
COMMIT;
