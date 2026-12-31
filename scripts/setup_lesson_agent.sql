-- After setup_home_base.sql. External agent keys remain independent of Home Base grants.
BEGIN;
-- Rebuilding a day can renumber retained steps. A lesson can appear twice.
ALTER TABLE public.child_daily_steps
  ADD COLUMN IF NOT EXISTS step_id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS review_state text NOT NULL DEFAULT 'open' CHECK (review_state IN ('open','pending','correction','approved')),
  ADD COLUMN IF NOT EXISTS review_revision integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reported_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS child_daily_steps_id ON public.child_daily_steps(step_id);

CREATE SCHEMA IF NOT EXISTS scholar_private;
REVOKE ALL ON SCHEMA scholar_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA scholar_private TO anon, authenticated;

-- One revocable credential per child, bound to the approving household.
CREATE TABLE IF NOT EXISTS scholar_private.lesson_grants (
  profile_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.family_accounts(user_id) ON DELETE CASCADE,
  token_hash bytea UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  FOREIGN KEY (user_id, profile_id) REFERENCES public.profiles(user_id, id) ON DELETE CASCADE
);
ALTER TABLE scholar_private.lesson_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON scholar_private.lesson_grants FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION scholar_private.lesson_access(p_profile_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  token text;
  expiry timestamptz;
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles p JOIN public.family_accounts a ON a.user_id = p.user_id
      WHERE p.id = p_profile_id AND p.user_id = auth.uid() AND p.role = 'child') THEN
    RAISE EXCEPTION 'Child unavailable' USING ERRCODE = '42501';
  END IF;
  IF p_action = 'status' THEN
    SELECT expires_at INTO expiry FROM scholar_private.lesson_grants
      WHERE profile_id = p_profile_id AND expires_at > now();
  ELSIF public.home_base_parent_reauthenticated() IS NOT TRUE THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  ELSIF p_action = 'rotate' THEN
    token := 'hs_lessons_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    expiry := now() + interval '90 days';
    INSERT INTO scholar_private.lesson_grants(profile_id, user_id, token_hash, expires_at)
      VALUES (p_profile_id, auth.uid(), sha256(convert_to(token, 'UTF8')), expiry)
      ON CONFLICT (profile_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at;
  ELSIF p_action = 'revoke' THEN
    DELETE FROM scholar_private.lesson_grants WHERE profile_id = p_profile_id;
  ELSE
    RAISE EXCEPTION 'Unknown action' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object('token', token, 'expiresAt', expiry);
END $$;

-- Only the checked entry points below may invoke this shared projection.
-- Never call daily_plan() here: it materializes missing plans on first access.
CREATE OR REPLACE FUNCTION scholar_private.project_lessons(p_owner uuid, p_child uuid, p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH child AS (
    SELECT p.id, p.user_id, p.name, f.profile_id IS NOT NULL AS free_choice,
      coalesce(cs.any_order, false) AS any_order,
      (now() AT TIME ZONE 'America/Chicago')::date AS today,
      coalesce(p_day, (now() AT TIME ZONE 'America/Chicago')::date) AS day
    FROM public.profiles p
    JOIN public.family_accounts a ON a.user_id = p.user_id
    LEFT JOIN public.free_choice_profiles f ON f.profile_id = p.id
    LEFT JOIN public.child_settings cs ON cs.profile_id = p.id
    WHERE p.id = p_child AND p.user_id = p_owner AND p.role = 'child'
  ), steps AS (
    SELECT s.step_id, s.slot, s.kind, s.label, s.title, s.lesson_id, s.completed, s.skipped, s.completed_at, s.review_state,
      ch.day = ch.today AND NOT ch.free_choice AND public.plan_step_free(ch.id, ch.day, s.slot) AS free
    FROM child ch JOIN public.child_daily_steps s ON s.profile_id = ch.id AND s.school_day = ch.day
  ), extra AS (
    -- Progress records the latest finish per lesson. Never count a plan finish
    -- twice, or use course progress to check off a pending plan step.
    SELECT u.lesson_id, u.completed_at
    FROM child ch JOIN public.user_progress u ON u.profile_id = ch.id AND u.user_id = ch.user_id
    WHERE u.status = 'completed'
      AND u.completed_at >= (ch.day::timestamp AT TIME ZONE 'America/Chicago')
      AND u.completed_at < ((ch.day + 1)::timestamp AT TIME ZONE 'America/Chicago')
      AND NOT EXISTS (SELECT FROM steps s WHERE s.lesson_id = u.lesson_id AND s.completed)
  ), lessons AS (
    SELECT l.id, jsonb_build_object('id', l.id, 'title', l.title, 'type', l.lesson_type,
      'number', l.lesson_number, 'courseSlug', c.slug, 'courseTitle', c.title) AS info
    FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
    WHERE l.id IN (SELECT lesson_id FROM steps UNION SELECT lesson_id FROM extra)
  )
  SELECT jsonb_build_object(
    'child', jsonb_build_object('id', ch.id, 'name', ch.name, 'freeChoice', ch.free_choice),
    'asOf', now(), 'day', ch.day, 'isToday', ch.day = ch.today, 'anyOrder', ch.any_order,
    'steps', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', s.step_id, 'slot', s.slot, 'kind', s.kind,
        'label', s.label, 'title', coalesce(l.info->>'title', s.title, s.label, 'Lesson'),
        'lesson', l.info, 'free', s.free, 'completed', s.completed, 'skipped', s.skipped,
        'completedAt', s.completed_at)
        || CASE WHEN s.kind = 'offline' AND NOT s.completed AND NOT s.skipped
              AND s.review_state IN ('pending', 'correction')
           THEN jsonb_build_object('review', s.review_state) ELSE '{}'::jsonb END ORDER BY s.slot)
      FROM steps s LEFT JOIN lessons l ON l.id = s.lesson_id
    ), '[]'::jsonb),
    'additionalCompletions', coalesce((
      SELECT jsonb_agg(jsonb_build_object('lesson', l.info, 'completedAt', e.completed_at)
        ORDER BY e.completed_at, e.lesson_id)
      FROM extra e JOIN lessons l ON l.id = e.lesson_id
    ), '[]'::jsonb)
  ) FROM child ch
$$;

REVOKE ALL ON FUNCTION scholar_private.project_lessons(uuid,uuid,date) FROM PUBLIC, anon, authenticated, service_role;

-- External agents still have exactly one child per key and no profile selector.
CREATE OR REPLACE FUNCTION scholar_private.lesson_snapshot(p_token text, p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT scholar_private.project_lessons(g.user_id, g.profile_id, p_day)
  FROM scholar_private.lesson_grants g
  WHERE p_token ~ '^hs_lessons_[0-9a-f]{64}$'
    AND g.token_hash = sha256(convert_to(p_token, 'UTF8')) AND g.expires_at > now()
$$;

-- First-party family view for a signed-in owner. No persistent grant, profile
-- selector or date override. Sidney checks its own parent session before use.
CREATE OR REPLACE FUNCTION scholar_private.family_lessons_today()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(scholar_private.project_lessons(p.user_id, p.id, NULL)
    ORDER BY p.name, p.id), '[]'::jsonb)
  FROM public.profiles p JOIN public.family_accounts f ON f.user_id = p.user_id
  WHERE p.user_id = auth.uid() AND p.role = 'child'
$$;
CREATE OR REPLACE FUNCTION public.family_lessons_today_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT scholar_private.family_lessons_today()
$$;
REVOKE ALL ON FUNCTION scholar_private.family_lessons_today(), public.family_lessons_today_v1()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION scholar_private.family_lessons_today(), public.family_lessons_today_v1() TO authenticated;

-- Keep privileged implementations outside the Data API. The default VOLATILE
-- wrappers require POST in PostgREST, keeping tokens out of query strings.
CREATE OR REPLACE FUNCTION public.lesson_agent_access(p_profile_id uuid, p_action text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT scholar_private.lesson_access(p_profile_id, p_action)
$$;
CREATE OR REPLACE FUNCTION public.lesson_snapshot_v1(p_token text, p_day date DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT scholar_private.lesson_snapshot(p_token, p_day)
$$;
REVOKE ALL ON FUNCTION scholar_private.lesson_access(uuid,text), public.lesson_agent_access(uuid,text),
  scholar_private.lesson_snapshot(text,date), public.lesson_snapshot_v1(text,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION scholar_private.lesson_access(uuid,text), public.lesson_agent_access(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION scholar_private.lesson_snapshot(text,date), public.lesson_snapshot_v1(text,date) TO anon;
-- A parent-approved Home Base grant plus the expected profile, never a profile
-- selector on its own. Read today's saved work without wallet data or writes.
CREATE OR REPLACE FUNCTION scholar_private.home_base_study_today(p_token text, p_expected_profile uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH saved AS MATERIALIZED (
    SELECT scholar_private.project_lessons(p.user_id, p.id, NULL) AS snapshot
    FROM public.home_base_grants g
    JOIN public.profiles p ON p.id = g.profile_id AND p.role = 'child'
    JOIN public.family_accounts a ON a.user_id = p.user_id
    WHERE g.profile_id = p_expected_profile AND p_token ~ '^[0-9a-f]{64}$'
      AND g.token_hash = sha256(convert_to(p_token, 'UTF8'))
  )
  SELECT jsonb_build_object(
    'day', snapshot->'day', 'asOf', snapshot->'asOf',
    'freeChoice', snapshot#>'{child,freeChoice}',
    'steps', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', step->'id', 'title', left(step->>'title', 500), 'free', step->'free',
        'status', CASE WHEN (step->>'skipped')::boolean THEN 'skipped'
          WHEN (step->>'completed')::boolean THEN 'done' ELSE 'todo' END,
        'course', step#>'{lesson,courseSlug}', 'number', step#>'{lesson,number}',
        -- Same estimates as src/lib/lessonKinds.js. No inference about offline tasks.
        'minutes', CASE step#>>'{lesson,type}'
          WHEN 'visual' THEN 8 WHEN 'quiz_game' THEN 5 WHEN 'math_practice' THEN 3
          WHEN 'skill_practice' THEN 5 WHEN 'reading_passage' THEN 10 WHEN 'word_work' THEN 10
          WHEN 'writing_prompt' THEN 20 WHEN 'cog_practice' THEN 6 WHEN 'typing_practice' THEN 5 WHEN 'handwriting' THEN 3
          WHEN 'checkpoint' THEN 45 ELSE NULL END
      ) || CASE WHEN r.review_state IN ('pending','correction') AND NOT r.completed AND NOT r.skipped
        THEN jsonb_build_object('review',r.review_state) ELSE '{}'::jsonb END ORDER BY steps.slot)
      FROM jsonb_array_elements(snapshot->'steps') WITH ORDINALITY AS steps(step, slot)
      LEFT JOIN public.child_daily_steps r ON r.step_id = (step->>'id')::uuid AND r.profile_id = p_expected_profile
    ), '[]'::jsonb),
    'extra', coalesce((
      SELECT jsonb_agg(left(item#>>'{lesson,title}', 500) ORDER BY pos)
      FROM jsonb_array_elements(snapshot->'additionalCompletions') WITH ORDINALITY AS extras(item, pos)
    ), '[]'::jsonb)
  ) FROM saved WHERE snapshot IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.home_base_study_today_v1(p_token text, p_expected_profile uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT scholar_private.home_base_study_today(p_token, p_expected_profile)
$$;
REVOKE ALL ON FUNCTION scholar_private.home_base_study_today(text,uuid),
  public.home_base_study_today_v1(text,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION scholar_private.home_base_study_today(text,uuid),
  public.home_base_study_today_v1(text,uuid) TO anon;
COMMIT;
