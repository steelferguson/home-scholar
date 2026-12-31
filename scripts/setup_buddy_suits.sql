BEGIN;
ALTER TABLE public.home_base_grants ADD COLUMN IF NOT EXISTS buddy_suits boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.create_buddy_grant(p_profile_id uuid, p_history boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE token text;
BEGIN
  token := public.create_home_base_grant(p_profile_id);
  UPDATE public.home_base_grants SET buddy_suits=true, wallet_history=p_history
    WHERE token_hash=sha256(convert_to(token,'UTF8'));
  RETURN token;
END $$;

-- Frozen v1 sources from public/content/skills/grade2.json. Only the
-- protected finish receipts count. A client progress upsert cannot earn.
CREATE OR REPLACE FUNCTION public.path_awards_v1(learner uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  WITH sources(slug,last_number) AS (VALUES
    ('math-ideas',52),('math-facts',6),('math-strategies',7),('math-practice',85),
    ('times-tables',14),('money-smart',6),('reading-skills',13),('reading-2',120),
    ('reading-stories',30),('word-work-2',36),('grammar-ideas',17),('grammar-2',36),
    ('writing-2',42),('science-2',20),('science-practice',31),('social-2',20),('social-practice',33)
  ), receipts AS (
    SELECT lesson_id FROM public.free_choice_completions WHERE profile_id=learner AND NOT is_repeat
    UNION
    SELECT lesson_id FROM public.child_daily_steps WHERE profile_id=learner
      AND completed AND NOT skipped AND completed_at IS NOT NULL
  ), finished AS (
    SELECT count(*) AS n FROM receipts r JOIN public.lessons l ON l.id=r.lesson_id
    JOIN public.courses c ON c.id=l.course_id AND c.audience='kids'
    JOIN sources s ON s.slug=c.slug AND l.lesson_number BETWEEN 1 AND s.last_number
  )
  SELECT jsonb_build_object('version',1,'earned',ARRAY(
    SELECT id FROM (VALUES ('comet',1),('dragon',5),('moon',12)) milestones(id,goal)
    CROSS JOIN finished WHERE goal<=n ORDER BY goal))
$$;

CREATE OR REPLACE FUNCTION public.my_path_suits_v1(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN public.path_awards_v1(p_profile_id);
END $$;

CREATE OR REPLACE FUNCTION public.home_base_suits_v1(p_token text,p_expected_profile uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT public.path_awards_v1(g.profile_id) FROM public.home_base_grants g
  JOIN public.profiles p ON p.id=g.profile_id AND p.role='child'
  JOIN public.family_accounts f ON f.user_id=p.user_id
  WHERE g.profile_id=p_expected_profile AND g.buddy_suits AND p_token ~ '^[0-9a-f]{64}$'
    AND g.token_hash=sha256(convert_to(p_token,'UTF8'))
$$;

REVOKE ALL ON FUNCTION public.create_buddy_grant(uuid,boolean), public.path_awards_v1(uuid),
  public.my_path_suits_v1(uuid),public.home_base_suits_v1(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_buddy_grant(uuid,boolean),public.my_path_suits_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.home_base_suits_v1(text,uuid) TO anon;
COMMIT;
