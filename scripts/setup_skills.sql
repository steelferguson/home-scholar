-- Skill progress and mastery (SECOND_GRADE_PLAN.md section 6.1), and the
-- daily plan's `review` slot. Apply after daily_plan_v2.sql. Safe to re-run.
-- If daily_plan_v2.sql is ever re-run, run this file again afterwards (then
-- setup_checkpoints.sql): it replaces plan_build_steps() so review slots plan
-- a lesson. Full order: scripts/README.md.
--
-- The skill map itself is content (public/content/skills/grade2.json); the
-- database only knows skill ids. Lessons report first-try results per skill
-- through record_skill_results(), which logs them (skill_events) and moves the
-- child's skill_progress through the mastery rule. skill_step() is the rule;
-- src/lib/skills.js applySession() is the same rule in JavaScript and
-- tests/skills-db.mjs checks they agree. Change both together.
--
-- Rule (constants in src/lib/skills.js):
--   learning -> practicing   one good session: 85 percent or better first try
--                            (session rule: with at least 5 questions)
--   -> mastered  session rule (facts.add/sub/strategy, pv, add2, sub2, alg,
--                wp, time, money, meas, data, frac, geo, spell, phon, fin):
--                good sessions of 5+ questions on 3 different school days.
--                window rule (everything else: reading, grammar, concept
--                skills, times and divide facts): the newest sessions that
--                hold 12+ questions on 3+ school days are 85 percent or better.
--   reviews      due 3, 7, 21, then every 60 days. Practice on or after the
--                due day gathers results; at 4+ questions the review is judged:
--                70 percent or better passes, below that the skill goes back
--                to practicing and its sessions start over.
-- Only the latest 20 sessions are kept on the progress row; skill_events keeps
-- everything.
BEGIN;

CREATE TABLE IF NOT EXISTS public.skill_progress (
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  skill_id text NOT NULL CHECK (skill_id ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' AND length(skill_id) <= 60),
  state text NOT NULL DEFAULT 'learning' CHECK (state IN ('learning','practicing','mastered')),
  sessions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sessions) = 'array'),
  correct_count integer NOT NULL DEFAULT 0,
  attempt_count integer NOT NULL DEFAULT 0,
  mastered_at date,
  last_practiced date,
  next_review date,
  review_step integer NOT NULL DEFAULT 0 CHECK (review_step BETWEEN 0 AND 3),
  review_correct integer NOT NULL DEFAULT 0,
  review_attempts integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, skill_id)
);
ALTER TABLE public.skill_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.skill_progress FROM PUBLIC, anon, authenticated;

-- Append-only log: one row per skill per reported lesson.
CREATE TABLE IF NOT EXISTS public.skill_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  skill_id text NOT NULL,
  school_day date NOT NULL,
  correct integer NOT NULL CHECK (correct >= 0),
  attempts integer NOT NULL CHECK (attempts >= 1 AND correct <= attempts),
  lesson_id uuid REFERENCES public.lessons ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS skill_events_profile_skill ON public.skill_events (profile_id, skill_id, created_at);
CREATE INDEX IF NOT EXISTS skill_events_profile_lesson ON public.skill_events (profile_id, lesson_id);
ALTER TABLE public.skill_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.skill_events FROM PUBLIC, anon, authenticated;

-- 'session' or 'window' (mirrors ruleFor() in src/lib/skills.js).
CREATE OR REPLACE FUNCTION public.skill_rule(p_skill text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN EXISTS (SELECT FROM unnest(ARRAY['facts.add.', 'facts.sub.', 'facts.strategy.', 'pv.', 'add2.', 'sub2.',
    'alg.', 'wp.', 'time.', 'money.', 'meas.', 'data.', 'frac.', 'geo.', 'spell.', 'phon.', 'fin.']) p
    WHERE left(p_skill, length(p)) = p) THEN 'session' ELSE 'window' END
$$;

-- Mastered by these sessions (oldest first)? Mirrors isMasteredBy().
CREATE OR REPLACE FUNCTION public.skill_sessions_mastered(p_sessions jsonb, p_rule text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  WITH s AS (
    SELECT (e->>'day')::date AS d, (e->>'correct')::integer AS c, (e->>'attempts')::integer AS a, i
    FROM jsonb_array_elements(p_sessions) WITH ORDINALITY x(e, i)
  ), w AS (
    SELECT s.i, sum(s.c) OVER (ORDER BY s.i DESC) AS cc, sum(s.a) OVER (ORDER BY s.i DESC) AS ca,
      (SELECT count(DISTINCT s2.d) FROM s s2 WHERE s2.i >= s.i) AS days
    FROM s
  )
  SELECT CASE WHEN p_rule = 'session' THEN
      (SELECT count(DISTINCT s.d) FROM s WHERE s.a >= 5 AND s.c * 100 >= 85 * s.a) >= 3
    ELSE coalesce((SELECT w.cc * 100 >= 85 * w.ca FROM w WHERE w.ca >= 12 AND w.days >= 3 ORDER BY w.i DESC LIMIT 1), false)
  END
$$;

-- One session's results for one skill -> the new progress record (jsonb with
-- the skill_progress columns). Mirrors applySession().
CREATE OR REPLACE FUNCTION public.skill_step(p_rec jsonb, p_skill text, p_correct integer, p_attempts integer, p_day date)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  r jsonb := coalesce(p_rec, '{}'::jsonb);
  v_rule text := public.skill_rule(p_skill);
  v_state text := coalesce(r->>'state', 'learning');
  v_sessions jsonb := CASE WHEN jsonb_typeof(r->'sessions') = 'array' THEN r->'sessions' ELSE '[]'::jsonb END;
  v_correct integer := coalesce((r->>'correct_count')::integer, 0) + p_correct;
  v_attempts integer := coalesce((r->>'attempt_count')::integer, 0) + p_attempts;
  v_mastered date := (r->>'mastered_at')::date;
  v_next date := (r->>'next_review')::date;
  v_step integer := coalesce((r->>'review_step')::integer, 0);
  v_rc integer := coalesce((r->>'review_correct')::integer, 0);
  v_ra integer := coalesce((r->>'review_attempts')::integer, 0);
  v_n integer;
BEGIN
  IF v_state = 'mastered' THEN
    IF v_next IS NOT NULL AND p_day >= v_next THEN
      v_rc := v_rc + p_correct;
      v_ra := v_ra + p_attempts;
      IF v_ra >= 4 THEN
        IF v_rc * 100 >= 70 * v_ra THEN
          v_step := least(v_step + 1, 3);
          v_next := p_day + (ARRAY[3, 7, 21, 60])[v_step + 1];
        ELSE
          v_state := 'practicing'; v_sessions := '[]'::jsonb; v_mastered := NULL; v_next := NULL; v_step := 0;
        END IF;
        v_rc := 0; v_ra := 0;
      END IF;
    END IF;
  ELSE
    v_sessions := v_sessions || jsonb_build_array(jsonb_build_object('day', p_day, 'correct', p_correct, 'attempts', p_attempts));
    v_n := jsonb_array_length(v_sessions);
    IF v_n > 20 THEN
      SELECT jsonb_agg(x.e ORDER BY x.i) INTO v_sessions
      FROM jsonb_array_elements(v_sessions) WITH ORDINALITY x(e, i) WHERE x.i > v_n - 20;
    END IF;
    IF public.skill_sessions_mastered(v_sessions, v_rule) THEN
      v_state := 'mastered'; v_mastered := p_day; v_step := 0; v_next := p_day + 3; v_rc := 0; v_ra := 0;
    ELSIF v_state = 'learning' AND EXISTS (SELECT FROM jsonb_array_elements(v_sessions) e
      WHERE (v_rule = 'window' OR (e->>'attempts')::integer >= 5)
        AND (e->>'attempts')::integer > 0 AND (e->>'correct')::integer * 100 >= 85 * (e->>'attempts')::integer) THEN
      v_state := 'practicing';
    END IF;
  END IF;
  RETURN jsonb_build_object('state', v_state, 'sessions', v_sessions, 'correct_count', v_correct, 'attempt_count', v_attempts,
    'mastered_at', v_mastered, 'last_practiced', p_day, 'next_review', v_next, 'review_step', v_step,
    'review_correct', v_rc, 'review_attempts', v_ra);
END $$;

-- Lessons report results here: p_results is a JSON list of
-- {skill, correct, attempts} (first-try right answers out of questions).
-- Entries that are not a skill id like "comp.inference" with whole numbers
-- (1 to 200 attempts, 0 to attempts correct) are skipped; the same skill twice
-- is summed. Returns the new state of every skill touched.
CREATE OR REPLACE FUNCTION public.record_skill_results(p_profile_id uuid, p_lesson_id uuid, p_results jsonb)
RETURNS TABLE (skill_id text, state text, mastered_at date, next_review date, newly_mastered boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  v_lesson uuid;
  item record;
  v_prev jsonb;
  v_next jsonb;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF jsonb_typeof(p_results) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Results must be a list'; END IF;
  IF jsonb_array_length(p_results) > 100 THEN RAISE EXCEPTION 'At most 100 results'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  SELECT l.id INTO v_lesson FROM public.lessons l WHERE l.id = p_lesson_id;
  FOR item IN
    SELECT e->>'skill' AS skill, sum((e->>'correct')::integer)::integer AS correct, sum((e->>'attempts')::integer)::integer AS attempts
    FROM jsonb_array_elements(p_results) e
    WHERE jsonb_typeof(e) = 'object' AND jsonb_typeof(e->'skill') = 'string'
      AND e->>'skill' ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' AND length(e->>'skill') <= 60
      AND jsonb_typeof(e->'correct') = 'number' AND jsonb_typeof(e->'attempts') = 'number'
      AND e->>'correct' ~ '^[0-9]{1,3}$' AND e->>'attempts' ~ '^[0-9]{1,3}$'
      AND (e->>'attempts')::integer BETWEEN 1 AND 200 AND (e->>'correct')::integer <= (e->>'attempts')::integer
    GROUP BY e->>'skill' ORDER BY 1
  LOOP
    INSERT INTO public.skill_events(profile_id, skill_id, school_day, correct, attempts, lesson_id)
    VALUES (p_profile_id, item.skill, today, item.correct, item.attempts, v_lesson);
    SELECT to_jsonb(p) INTO v_prev FROM public.skill_progress p WHERE p.profile_id = p_profile_id AND p.skill_id = item.skill;
    v_next := public.skill_step(v_prev, item.skill, item.correct, item.attempts, today);
    INSERT INTO public.skill_progress AS p (profile_id, skill_id, state, sessions, correct_count, attempt_count, mastered_at,
      last_practiced, next_review, review_step, review_correct, review_attempts, updated_at)
    VALUES (p_profile_id, item.skill, v_next->>'state', v_next->'sessions', (v_next->>'correct_count')::integer,
      (v_next->>'attempt_count')::integer, (v_next->>'mastered_at')::date, (v_next->>'last_practiced')::date,
      (v_next->>'next_review')::date, (v_next->>'review_step')::integer, (v_next->>'review_correct')::integer,
      (v_next->>'review_attempts')::integer, now())
    ON CONFLICT (profile_id, skill_id) DO UPDATE SET state = excluded.state, sessions = excluded.sessions,
      correct_count = excluded.correct_count, attempt_count = excluded.attempt_count, mastered_at = excluded.mastered_at,
      last_practiced = excluded.last_practiced, next_review = excluded.next_review, review_step = excluded.review_step,
      review_correct = excluded.review_correct, review_attempts = excluded.review_attempts, updated_at = now();
    skill_id := item.skill;
    state := v_next->>'state';
    mastered_at := (v_next->>'mastered_at')::date;
    next_review := (v_next->>'next_review')::date;
    newly_mastered := state = 'mastered' AND v_prev->>'state' IS DISTINCT FROM 'mastered';
    RETURN NEXT;
  END LOOP;
END $$;

-- Every skill the child has a record for. Skills with no row are not started
-- (the app works out locked or open from the map).
CREATE OR REPLACE FUNCTION public.skill_progress_for(p_profile_id uuid)
RETURNS TABLE (skill_id text, state text, sessions jsonb, correct_count integer, attempt_count integer, mastered_at date,
  last_practiced date, next_review date, review_step integer, review_correct integer, review_attempts integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  RETURN QUERY SELECT p.skill_id, p.state, p.sessions, p.correct_count, p.attempt_count, p.mastered_at, p.last_practiced,
    p.next_review, p.review_step, p.review_correct, p.review_attempts
  FROM public.skill_progress p WHERE p.profile_id = p_profile_id ORDER BY p.skill_id;
END $$;

-- What placement (apply_placement in setup_checkpoints.sql) did to a skill,
-- including the lesson that practices it: {"source": {"course", "lesson_number"}}.
-- Added here too so plan_review_lesson() below can read it in any order.
ALTER TABLE public.skill_progress ADD COLUMN IF NOT EXISTS placement jsonb;

-- The review slot: the skill most overdue for review that a lesson can
-- practice, and that lesson. A lesson practices a skill when it reported
-- results for it before (a skill_practice set, a Math Facts set, a reading
-- passage). Never a lesson already in the child's plan that day; among a
-- skill's lessons, the one it was practiced with least recently. A skill with
-- no such lesson yet (mastered by placement alone) uses the practice lesson
-- placement stored for it (placement.source, from the skill map's sources).
-- NULL when nothing is due.
CREATE OR REPLACE FUNCTION public.plan_review_lesson(p_profile_id uuid, p_day date)
RETURNS TABLE (lesson_id uuid, course_slug text, course_title text, skill_id text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.id, x.slug, x.title, x.skill_id FROM (
    SELECT l.id, c.slug, c.title, p.skill_id, p.next_review, 0 AS fallback, used.last_used, l.lesson_number
    FROM public.skill_progress p
    JOIN LATERAL (
      SELECT e.lesson_id, max(e.created_at) AS last_used FROM public.skill_events e
      WHERE e.profile_id = p.profile_id AND e.skill_id = p.skill_id AND e.lesson_id IS NOT NULL
      GROUP BY e.lesson_id
    ) used ON true
    JOIN public.lessons l ON l.id = used.lesson_id
    JOIN public.courses c ON c.id = l.course_id
    WHERE p.profile_id = p_profile_id AND p.state = 'mastered' AND p.next_review <= p_day
    UNION ALL
    SELECT l.id, c.slug, c.title, p.skill_id, p.next_review, 1, NULL, l.lesson_number
    FROM public.skill_progress p
    JOIN public.courses c ON c.slug = p.placement->'source'->>'course'
    JOIN public.lessons l ON l.course_id = c.id AND l.lesson_number::text = p.placement->'source'->>'lesson_number'
    WHERE p.profile_id = p_profile_id AND p.state = 'mastered' AND p.next_review <= p_day
      AND jsonb_typeof(p.placement->'source') = 'object'
      AND NOT EXISTS (SELECT FROM public.skill_events e
        WHERE e.profile_id = p.profile_id AND e.skill_id = p.skill_id AND e.lesson_id IS NOT NULL)
  ) x
  WHERE NOT EXISTS (SELECT FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.lesson_id = x.id)
  ORDER BY x.next_review, x.skill_id, x.fallback, x.last_used, x.lesson_number
  LIMIT 1
$$;

-- plan_build_steps() from daily_plan_v2.sql with the review slot filled in:
-- a review step plans plan_review_lesson()'s lesson (labelled "Review",
-- never paid) and is skipped when nothing is due. Everything else (once
-- slots, the reading-log form) is the same as there: change both together.

CREATE OR REPLACE FUNCTION public.plan_build_steps(p_profile_id uuid, p_day date)
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  t record;
  v_course_id uuid;
  v_course_slug text;
  v_course_title text;
  v_lesson uuid;
  v_slugs text[];
  v_pick text;
  v_n integer;
  v_slot integer;
  v_added integer := 0;
  v_kept integer;
  v_matched integer[] := '{}';
BEGIN
  SELECT coalesce(max(s.slot), 0) INTO v_slot FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = p_day;
  FOR t IN SELECT * FROM public.plan_template_rows(p_profile_id) LOOP
    -- A step kept from earlier today (finished or skipped) stands in for the
    -- first template slot with the same content, wherever that slot moved.
    v_kept := NULL;
    SELECT s.slot INTO v_kept FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.kind = t.kind
      AND NOT s.slot = ANY(v_matched)
      AND CASE t.kind
        WHEN 'offline' THEN s.title IS NOT DISTINCT FROM trim(t.config->>'title')
        WHEN 'review' THEN true
        WHEN 'rotate' THEN jsonb_typeof(t.config->'courses') = 'array' AND t.config->'courses' ? coalesce(s.course_slug, '')
        WHEN 'course_lesson' THEN s.course_slug IS NOT DISTINCT FROM t.config->>'course' AND EXISTS (SELECT FROM public.lessons l
          WHERE l.id = s.lesson_id AND l.lesson_number::text = t.config->>'lesson_number')
        ELSE s.course_slug IS NOT DISTINCT FROM t.config->>'course' END
    ORDER BY s.slot LIMIT 1;
    IF v_kept IS NOT NULL THEN
      v_matched := v_matched || v_kept;
      UPDATE public.child_daily_steps s SET template_position = t.pos
      WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = v_kept;
      CONTINUE;
    END IF;
    v_lesson := NULL; v_course_id := NULL; v_course_slug := NULL; v_course_title := NULL; v_pick := NULL;
    IF t.kind IN ('course_lesson', 'next_lesson', 'rotate') THEN
      IF t.kind = 'rotate' THEN
        SELECT array_agg(c.slug ORDER BY o.i) INTO v_slugs
        FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(t.config->'courses') = 'array' THEN t.config->'courses' ELSE '[]'::jsonb END)
          WITH ORDINALITY o(slug, i)
        JOIN public.courses c ON c.slug = o.slug
        WHERE EXISTS (SELECT FROM public.lessons l WHERE l.course_id = c.id);
        v_n := coalesce(cardinality(v_slugs), 0);
        IF v_n = 0 THEN CONTINUE; END IF;
        IF t.config->>'mode' = 'round_robin' THEN
          SELECT x.slug INTO v_pick FROM unnest(v_slugs) WITH ORDINALITY x(slug, i)
          ORDER BY (SELECT max(s.school_day) FROM public.child_daily_steps s
            WHERE s.profile_id = p_profile_id AND s.course_slug = x.slug AND s.school_day < p_day) NULLS FIRST, x.i
          LIMIT 1;
        ELSE
          v_pick := v_slugs[((extract(isodow FROM p_day)::integer - 1) % v_n) + 1];
        END IF;
      ELSE
        v_pick := t.config->>'course';
      END IF;
      SELECT c.id, c.slug, c.title INTO v_course_id, v_course_slug, v_course_title
      FROM public.courses c WHERE c.slug = v_pick;
      IF v_course_id IS NULL THEN CONTINUE; END IF;
      IF t.kind = 'course_lesson' THEN
        SELECT l.id INTO v_lesson FROM public.lessons l
        WHERE l.course_id = v_course_id AND (t.config->>'lesson_number') ~ '^[0-9]{1,6}$'
          AND l.lesson_number = (t.config->>'lesson_number')::integer;
      ELSE
        v_lesson := public.plan_next_lesson(p_profile_id, v_course_id, p_day, nullif(t.config->>'lesson_type', ''));
      END IF;
      IF v_lesson IS NULL THEN CONTINUE; END IF;
      IF t.config->>'once' = 'true' AND public.plan_once_retired(p_profile_id, v_lesson, p_day) THEN CONTINUE; END IF;
    ELSIF t.kind = 'review' THEN
      -- A mastered skill due for review, and a lesson that practices it.
      SELECT r.lesson_id, r.course_slug, r.course_title INTO v_lesson, v_course_slug, v_course_title
      FROM public.plan_review_lesson(p_profile_id, p_day) r;
      IF v_lesson IS NULL THEN CONTINUE; END IF;
    ELSIF t.kind = 'offline' THEN
      IF coalesce(trim(t.config->>'title'), '') = '' THEN CONTINUE; END IF;
    ELSE
      CONTINUE; -- anything unknown adds nothing
    END IF;
    v_slot := v_slot + 1;
    INSERT INTO public.child_daily_steps(profile_id, school_day, slot, lesson_id, kind, label, paid,
      course_slug, course_title, template_position, title, note, form)
    VALUES (p_profile_id, p_day, v_slot, v_lesson, t.kind,
      coalesce(nullif(trim(t.label), ''), CASE WHEN t.kind = 'review' THEN 'Review' END, v_course_title, 'Off screen'),
      t.paid AND public.plan_slot_payable(t.kind, t.config),
      v_course_slug, v_course_title, t.pos,
      CASE WHEN t.kind = 'offline' THEN trim(t.config->>'title') END,
      nullif(trim(coalesce(t.config->>'note', '')), ''),
      CASE WHEN t.kind = 'offline' AND t.config->>'form' = 'reading_log' THEN 'reading_log' END);
    v_added := v_added + 1;
    v_matched := v_matched || v_slot;
  END LOOP;
  RETURN v_added;
END $$;

REVOKE ALL ON FUNCTION public.skill_rule(text), public.skill_sessions_mastered(jsonb, text),
  public.skill_step(jsonb, text, integer, integer, date), public.record_skill_results(uuid, uuid, jsonb),
  public.skill_progress_for(uuid), public.plan_review_lesson(uuid, date), public.plan_build_steps(uuid, date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_skill_results(uuid, uuid, jsonb), public.skill_progress_for(uuid) TO authenticated;
COMMIT;
