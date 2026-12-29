-- A Home Base connection only reads today's plan and wallet totals of one child.
-- Run after daily_plan_v2.sql, setup_public_access.sql and setup_wallet.sql.
CREATE TABLE IF NOT EXISTS public.home_base_grants (
  token_hash bytea PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS home_base_grants_profile ON public.home_base_grants(profile_id);

ALTER TABLE public.home_base_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.home_base_grants FROM public, anon, authenticated;

-- Profile switching in the Scholar client shares one auth identity. Require a
-- fresh verified password sign-in to create or revoke another app's access.
CREATE OR REPLACE FUNCTION public.home_base_parent_reauthenticated()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT public.is_family_account() AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) AS m(entry)
    WHERE entry->>'method' = 'password'
      AND (entry->>'timestamp')::bigint BETWEEN extract(epoch from now()) - 60 AND extract(epoch from now()) + 5
  )
$$;
REVOKE ALL ON FUNCTION public.home_base_parent_reauthenticated() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_home_base_grant(p_profile_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  token text;
BEGIN
  IF NOT public.home_base_parent_reauthenticated() OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_profile_id AND p.user_id = auth.uid() AND p.role = 'child'
  ) THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;

  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO public.home_base_grants (token_hash, profile_id)
    VALUES (sha256(convert_to(token, 'UTF8')), p_profile_id);
  RETURN token;
END $$;

CREATE OR REPLACE FUNCTION public.read_home_base_grant(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH linked AS (
    SELECT g.profile_id, p.name, (now() AT TIME ZONE 'America/Chicago')::date AS day
    FROM public.home_base_grants g
    JOIN public.profiles p ON p.id = g.profile_id AND p.role = 'child'
    JOIN public.family_accounts a ON a.user_id = p.user_id
    WHERE p_token ~ '^[0-9a-f]{64}$' AND g.token_hash = sha256(convert_to(p_token, 'UTF8'))
  )
  SELECT jsonb_build_object(
    'day', linked.day,
    'childName', linked.name,
    'steps', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'label', left(coalesce(nullif(btrim(s.label), ''), 'Lesson'), 150),
        'title', left(coalesce(nullif(btrim(l.title), ''), nullif(btrim(s.title), ''), 'Lesson'), 500),
        'status', CASE WHEN s.completed THEN 'done' WHEN s.skipped THEN 'skipped' ELSE 'todo' END
      ) ORDER BY s.slot)
      FROM (
        SELECT * FROM public.child_daily_steps s
        WHERE s.profile_id = linked.profile_id AND s.school_day = linked.day
        ORDER BY s.slot LIMIT 100
      ) s
      LEFT JOIN public.lessons l ON l.id = s.lesson_id
    ), '[]'::jsonb),
    'wallet', (
      SELECT jsonb_build_object(
        'balance', coalesce(sum(w.cents), 0),
        'earnedToday', coalesce(sum(w.cents) FILTER (WHERE w.kind <> 'adjustment' AND w.created_at >= (linked.day::timestamp AT TIME ZONE 'America/Chicago')), 0),
        'deductionsToday', coalesce(sum(-w.cents::bigint) FILTER (WHERE w.kind = 'adjustment' AND w.cents < 0 AND w.created_at >= (linked.day::timestamp AT TIME ZONE 'America/Chicago')), 0)
      ) FROM public.wallet_entries w WHERE w.profile_id = linked.profile_id
    )
  ) FROM linked
$$;

-- A grant can revoke itself. A freshly authenticated parent can revoke all
-- grants for one of their children.
CREATE OR REPLACE FUNCTION public.revoke_home_base_grant(p_token text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.home_base_grants
  WHERE p_token ~ '^[0-9a-f]{64}$' AND token_hash = sha256(convert_to(p_token, 'UTF8'))
$$;

CREATE OR REPLACE FUNCTION public.revoke_home_base_profile(p_profile_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.home_base_parent_reauthenticated() THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.home_base_grants g
  USING public.profiles p
  WHERE g.profile_id = p_profile_id AND p.id = g.profile_id AND p.user_id = auth.uid() AND p.role = 'child';
END;
$$;

REVOKE ALL ON FUNCTION public.create_home_base_grant(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_home_base_grant(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.read_home_base_grant(text), public.revoke_home_base_grant(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_home_base_grant(text), public.revoke_home_base_grant(text) TO anon;
REVOKE ALL ON FUNCTION public.revoke_home_base_profile(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_home_base_profile(uuid) TO authenticated;
