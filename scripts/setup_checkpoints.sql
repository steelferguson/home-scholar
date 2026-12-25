-- Placement check and six-week checkpoints (SECOND_GRADE_PLAN.md 7.9), lesson
-- type 'checkpoint'. Apply after daily_plan_v2.sql and setup_skills.sql.
-- Safe to re-run. If daily_plan_v2.sql is ever re-run, run setup_skills.sql
-- and then this file again afterwards: it replaces plan_next_lesson() so a
-- reading_start is honored. Full order: scripts/README.md.
--
-- A check-up run (checkpoint_runs) holds the child's answers as JSON while the
-- check is under way (it can stop after any part and resume later), then the
-- outcome the app worked out (src/lib/checkpoint.js placementOutcome). Nothing
-- changes the child's skills until a parent presses "Apply these starting
-- points" (apply_placement), which:
--   * raises skill_progress states to the suggested ones, never lowers them.
--     A skill raised to mastered gets mastered_at today and its first review
--     3 school days later, so the usual review rule checks the placement soon.
--     The outcome names a practice lesson per skill (source, from the skill
--     map); it is kept in placement.source so the plan's review slot
--     (plan_review_lesson in setup_skills.sql) has a lesson for a skill that
--     has never reported results.
--     A skill raised to practicing keeps its sessions; the usual rule masters it.
--     The skill_progress.placement column records what placement did; the
--     mastery rule (skill_step) never reads it, and record_skill_results leaves
--     it alone, so later real sessions behave as they always do.
--   * stores the recommended reading start in child_settings.extra
--     (reading_start, a reading-2 lesson number) and the placement summary
--     (extra.placement). plan_next_lesson() below plans unfinished reading-2
--     lessons from reading_start on before the ones below it.
BEGIN;

CREATE TABLE IF NOT EXISTS public.checkpoint_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  results jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(results) = 'object' AND octet_length(results::text) <= 200000),
  outcome jsonb CHECK (outcome IS NULL OR (jsonb_typeof(outcome) = 'object' AND octet_length(outcome::text) <= 100000)),
  applied boolean NOT NULL DEFAULT false,
  applied_at timestamptz
);
CREATE INDEX IF NOT EXISTS checkpoint_runs_profile ON public.checkpoint_runs (profile_id, started_at DESC);
ALTER TABLE public.checkpoint_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkpoint_runs FROM PUBLIC, anon, authenticated;

-- What placement did to a skill: {"run_id", "day", "from", "to", "level"?}.
-- skill_step() and record_skill_results() never read or write it.
ALTER TABLE public.skill_progress ADD COLUMN IF NOT EXISTS placement jsonb;

-- The newest unfinished run of this check-up, to resume. No row when there is none.
CREATE OR REPLACE FUNCTION public.checkpoint_resume(p_profile_id uuid, p_lesson_id uuid)
RETURNS TABLE (id uuid, results jsonb, started_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  RETURN QUERY SELECT r.id, r.results, r.started_at FROM public.checkpoint_runs r
  WHERE r.profile_id = p_profile_id AND r.lesson_id IS NOT DISTINCT FROM p_lesson_id AND r.finished_at IS NULL
  ORDER BY r.started_at DESC LIMIT 1;
END $$;

-- Save progress. p_run_id NULL starts a run. Returns the run id. A finished
-- run cannot be changed.
CREATE OR REPLACE FUNCTION public.checkpoint_save(p_profile_id uuid, p_lesson_id uuid, p_run_id uuid, p_results jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF jsonb_typeof(p_results) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Results must be an object'; END IF;
  IF p_run_id IS NULL THEN
    INSERT INTO public.checkpoint_runs (profile_id, lesson_id, results)
    VALUES (p_profile_id, (SELECT l.id FROM public.lessons l WHERE l.id = p_lesson_id), p_results)
    RETURNING id INTO v_id;
    RETURN v_id;
  END IF;
  UPDATE public.checkpoint_runs r SET results = p_results, updated_at = now()
  WHERE r.id = p_run_id AND r.profile_id = p_profile_id AND r.finished_at IS NULL
  RETURNING r.id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Check-up run unavailable'; END IF;
  RETURN v_id;
END $$;

-- Finish: the final answers and the outcome for the parent.
CREATE OR REPLACE FUNCTION public.checkpoint_finish(p_profile_id uuid, p_run_id uuid, p_results jsonb, p_outcome jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF jsonb_typeof(p_results) IS DISTINCT FROM 'object' OR jsonb_typeof(p_outcome) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Results and outcome must be objects'; END IF;
  UPDATE public.checkpoint_runs r SET results = p_results, outcome = p_outcome, finished_at = now(), updated_at = now()
  WHERE r.id = p_run_id AND r.profile_id = p_profile_id AND r.finished_at IS NULL
  RETURNING r.id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Check-up run unavailable'; END IF;
  RETURN v_id;
END $$;

-- The parent's list: every run of a child, newest first, with the lesson title.
CREATE OR REPLACE FUNCTION public.checkpoint_runs_for(p_profile_id uuid)
RETURNS TABLE (id uuid, lesson_id uuid, lesson_title text, started_at timestamptz, finished_at timestamptz,
  outcome jsonb, applied boolean, applied_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  -- Check-up results are a family feature: no other account sees lesson titles here.
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
  RETURN QUERY SELECT r.id, r.lesson_id, l.title, r.started_at, r.finished_at, r.outcome, r.applied, r.applied_at
  FROM public.checkpoint_runs r LEFT JOIN public.lessons l ON l.id = r.lesson_id
  WHERE r.profile_id = p_profile_id ORDER BY r.started_at DESC LIMIT 50;
END $$;

-- Parent-confirmed: write a finished run's suggested starting points.
-- Raises skill states only (learning < practicing < mastered); sets
-- child_settings.extra.reading_start. Safe to press twice. Returns one row per
-- suggested skill with what happened.
CREATE OR REPLACE FUNCTION public.apply_placement(p_run_id uuid)
RETURNS TABLE (skill_id text, old_state text, new_state text, changed boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  run record;
  item record;
  v_old text;
  v_rank_old integer;
  v_rank_new integer;
  v_start integer;
BEGIN
  SELECT r.* INTO run FROM public.checkpoint_runs r WHERE r.id = p_run_id;
  IF run.id IS NULL THEN RAISE EXCEPTION 'Check-up run unavailable'; END IF;
  PERFORM public.plan_child_user(run.profile_id);
  IF run.finished_at IS NULL OR run.outcome IS NULL THEN RAISE EXCEPTION 'This check-up is not finished yet'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(run.profile_id::text));
  FOR item IN
    SELECT e->>'skill' AS skill, e->>'state' AS state, CASE WHEN e->>'level' ~ '^[0-9]$' THEN (e->>'level')::integer END AS level,
      CASE WHEN jsonb_typeof(e->'source') = 'object' AND e->'source'->>'course' ~ '^[a-z0-9][a-z0-9-]{0,59}$'
        AND jsonb_typeof(e->'source'->'lesson_number') = 'number' AND e->'source'->>'lesson_number' ~ '^[1-9][0-9]{0,5}$'
        THEN jsonb_build_object('course', e->'source'->>'course', 'lesson_number', (e->'source'->>'lesson_number')::integer) END AS source
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(run.outcome->'skills') = 'array' THEN run.outcome->'skills' ELSE '[]'::jsonb END) e
    WHERE jsonb_typeof(e) = 'object' AND e->>'skill' ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' AND length(e->>'skill') <= 60
      AND e->>'state' IN ('practicing', 'mastered')
    ORDER BY 1
  LOOP
    SELECT p.state INTO v_old FROM public.skill_progress p WHERE p.profile_id = run.profile_id AND p.skill_id = item.skill;
    v_rank_old := CASE coalesce(v_old, 'learning') WHEN 'mastered' THEN 2 WHEN 'practicing' THEN 1 ELSE 0 END;
    v_rank_new := CASE item.state WHEN 'mastered' THEN 2 ELSE 1 END;
    skill_id := item.skill; old_state := v_old; new_state := coalesce(v_old, 'learning'); changed := false;
    IF v_rank_new > v_rank_old THEN
      INSERT INTO public.skill_progress AS p (profile_id, skill_id, state, mastered_at, next_review, review_step,
        review_correct, review_attempts, placement, updated_at)
      VALUES (run.profile_id, item.skill, item.state,
        CASE WHEN item.state = 'mastered' THEN today END, CASE WHEN item.state = 'mastered' THEN today + 3 END, 0, 0, 0,
        jsonb_strip_nulls(jsonb_build_object('run_id', run.id, 'day', today, 'from', coalesce(v_old, 'learning'), 'to', item.state, 'level', item.level,
          'source', item.source)),
        now())
      ON CONFLICT (profile_id, skill_id) DO UPDATE SET state = excluded.state,
        mastered_at = CASE WHEN excluded.state = 'mastered' THEN excluded.mastered_at ELSE p.mastered_at END,
        next_review = CASE WHEN excluded.state = 'mastered' THEN excluded.next_review ELSE p.next_review END,
        review_step = CASE WHEN excluded.state = 'mastered' THEN 0 ELSE p.review_step END,
        review_correct = CASE WHEN excluded.state = 'mastered' THEN 0 ELSE p.review_correct END,
        review_attempts = CASE WHEN excluded.state = 'mastered' THEN 0 ELSE p.review_attempts END,
        placement = excluded.placement, updated_at = now();
      new_state := item.state; changed := true;
    END IF;
    RETURN NEXT;
  END LOOP;
  v_start := CASE WHEN run.outcome->'reading'->>'start_lesson' ~ '^[0-9]{1,4}$' THEN (run.outcome->'reading'->>'start_lesson')::integer END;
  INSERT INTO public.child_settings AS cs (profile_id, extra)
  VALUES (run.profile_id, jsonb_strip_nulls(jsonb_build_object('reading_start', v_start,
    'placement', jsonb_build_object('run_id', run.id, 'day', today, 'title', run.outcome->>'title'))))
  ON CONFLICT (profile_id) DO UPDATE SET extra = cs.extra || excluded.extra, updated_at = now();
  UPDATE public.checkpoint_runs r SET applied = true, applied_at = coalesce(r.applied_at, now()) WHERE r.id = run.id;
END $$;

-- plan_next_lesson() from daily_plan_v2.sql with one change: for reading-2,
-- unfinished lessons numbered below the child's child_settings.extra
-- reading_start come after the unfinished ones from reading_start on (they
-- are still read once those run out). Everything else is unchanged,
-- including the plan order (lessons.plan_order, else lesson_number; the
-- reading start itself compares lesson numbers): change both together.
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS plan_order numeric;
CREATE OR REPLACE FUNCTION public.plan_next_lesson(p_profile_id uuid, p_course_id uuid, p_day date, p_lesson_type text)
RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.id FROM (
    SELECT l.id, l.lesson_number, l.plan_order, u.completed_at,
      (u.status = 'completed' OR EXISTS (SELECT FROM public.child_daily_steps s
        WHERE s.profile_id = p_profile_id AND s.lesson_id = l.id AND s.completed)) IS TRUE AS done,
      (SELECT max(s.school_day) FROM public.child_daily_steps s
        WHERE s.profile_id = p_profile_id AND s.lesson_id = l.id AND s.completed) AS last_done
    FROM public.lessons l
    LEFT JOIN public.user_progress u ON u.profile_id = p_profile_id AND u.lesson_id = l.id
    WHERE l.course_id = p_course_id AND (p_lesson_type IS NULL OR l.lesson_type = p_lesson_type)
      AND NOT EXISTS (SELECT FROM public.child_daily_steps s
        WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.lesson_id = l.id)
  ) x
  CROSS JOIN LATERAL (
    SELECT coalesce((SELECT (cs.extra->>'reading_start')::integer FROM public.child_settings cs
      JOIN public.courses c ON c.id = p_course_id AND c.slug = 'reading-2'
      WHERE cs.profile_id = p_profile_id AND cs.extra->>'reading_start' ~ '^[0-9]{1,4}$'), 0) AS start
  ) rs
  ORDER BY x.done, (NOT x.done AND x.lesson_number < rs.start), x.last_done NULLS FIRST, x.completed_at NULLS FIRST,
    coalesce(x.plan_order, x.lesson_number), x.lesson_number
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.checkpoint_resume(uuid, uuid), public.checkpoint_save(uuid, uuid, uuid, jsonb),
  public.checkpoint_finish(uuid, uuid, jsonb, jsonb), public.checkpoint_runs_for(uuid), public.apply_placement(uuid),
  public.plan_next_lesson(uuid, uuid, date, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.checkpoint_resume(uuid, uuid), public.checkpoint_save(uuid, uuid, uuid, jsonb),
  public.checkpoint_finish(uuid, uuid, jsonb, jsonb), public.checkpoint_runs_for(uuid), public.apply_placement(uuid)
  TO authenticated;
COMMIT;
