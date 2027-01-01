-- Configurable daily plan. Apply after daily_plan.sql. Safe to re-run.
-- Do not re-run daily_plan.sql after this file: v2 replaces its functions.
--
-- A child's day is built from a template (daily_plan_templates, or the default
-- below when the child has no rows) the first time the plan is opened that day,
-- and then stays fixed. Steps unlock in order unless the parent turns on
-- any_order (child_settings). Wallet rules are unchanged (Steel, 2026-12-17):
-- only Math Facts slots pay, through the same 10 / 5 / 50 cent rules as before;
-- every other step completes with 0 cents and writes no wallet row.
--
-- Slot kinds (config jsonb):
--   course_lesson  {"course": "math-facts", "lesson_number": 1}
--   next_lesson    {"course": "reading-2", "lesson_type": "visual"?}
--                  the child's next lesson not yet done; when all are done,
--                  the least recently done one (as the Spanish slot did)
--   rotate         {"courses": ["a", "b", ["c", "d"]], "mode": "weekday" | "round_robin",
--                   "drop_finished": true?, "pairs": {"a": "a-practice"}?}
--                  picks one entry (by weekday, or the least recently planned),
--                  then next_lesson within it. An entry is a course slug or a
--                  group (an array of 1 to 10 slugs): a picked group takes
--                  turns among its courses, least recently planned first,
--                  skipping courses the child has finished (all of them again
--                  once every one is finished), so a weekday can rotate on
--                  its own. Pairs key on single-course entries only.
--                  drop_finished: a course whose every lesson the child has
--                  finished (a group: every course in it) leaves the list
--                  before the pick (so a weekday
--                  rotation re-wraps over the rest); when every course is
--                  finished the full list is used again (the replay rule).
--                  pairs: a picked course with a partner is one stream with
--                  it: the slot serves whichever course's next unfinished
--                  lesson comes first by plan order (lessons.plan_order, else
--                  lesson_number; ties go to the listed course). When one of
--                  the two is finished the other carries on; when both are,
--                  the listed course's replay rule applies. Plan order values
--                  of the two courses are on one scale (setup_plan_order.sql).
--   offline        {"title": "Read a real book for 20 minutes", "note": "...",
--                   "form": "reading_log"?}
--                  no lesson; the child or a parent ticks it done. form
--                  "reading_log" makes the card open the reading log (the
--                  step's form column, returned by daily_plan()).
--   review         {} a mastered skill due for review; filled in by
--                  setup_skills.sql, skipped here (and on days nothing is due)
-- Any lesson slot may add "once": true: it is planned only until its lesson
-- is finished once (the placement check in the default plan). Skipping it is
-- for that day only: it is back the next day.
-- Any slot may add "free": true: the step can be done at any point of the
-- day, before or after the others, and later steps do not wait for it
-- (plan_step_free(), used by finish_daily_step() and returned by
-- daily_plan()). It is read from the template, so a day that is already built
-- follows it too.
-- Courses that do not exist yet, or have no lessons, are skipped when the day
-- is built. Building never raises for missing content.
--
-- Lesson order inside a course: next_lesson and rotations serve unfinished
-- lessons by lessons.plan_order when it is set, else by lesson_number, so a
-- lesson appended after the original numbering can be planned at the right
-- point of the semester. This file only adds the (nullable) column;
-- scripts/setup_plan_order.sql sets the values. The Course page and the path
-- stay in lesson_number order.
--
-- Order (scripts/README.md): after daily_plan.sql and setup_wallet.sql;
-- setup_skills.sql replaces plan_build_steps() and setup_checkpoints.sql
-- replaces plan_next_lesson(), so re-run both (in that order) after any
-- re-run of this file.
BEGIN;

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS plan_order numeric;

-- Per-child settings. Other workstreams add columns here (ADD COLUMN IF NOT
-- EXISTS) or keys in extra.
CREATE TABLE IF NOT EXISTS public.child_settings (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles ON DELETE CASCADE,
  any_order boolean NOT NULL DEFAULT false,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.child_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_settings FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.daily_plan_templates (
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  position integer NOT NULL CHECK (position BETWEEN 1 AND 20),
  kind text NOT NULL CHECK (kind IN ('course_lesson','next_lesson','rotate','offline','review')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  paid boolean NOT NULL DEFAULT false,
  label text CHECK (label IS NULL OR length(label) <= 40),
  PRIMARY KEY (profile_id, position)
);
ALTER TABLE public.daily_plan_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_plan_templates FROM PUBLIC, anon, authenticated;

-- Optional ISO weekdays. Older templates and default slots run every day.
ALTER TABLE public.daily_plan_templates DROP CONSTRAINT IF EXISTS plan_iso_days;
ALTER TABLE public.daily_plan_templates ADD CONSTRAINT plan_iso_days CHECK (
  NOT (config ? 'iso_days') OR (
    jsonb_typeof(config->'iso_days') = 'array'
    AND jsonb_array_length(config->'iso_days') BETWEEN 1 AND 7
    AND (config->'iso_days') <@ '[1,2,3,4,5,6,7]'::jsonb
  )
);

-- child_daily_steps: more than five slots, offline steps without a lesson, and
-- what the page needs to show each step. Existing rows (today's and history)
-- are kept and backfilled; the kind column marks rows not yet backfilled.
ALTER TABLE public.child_daily_steps DROP CONSTRAINT IF EXISTS child_daily_steps_slot_check;
ALTER TABLE public.child_daily_steps DROP CONSTRAINT IF EXISTS child_daily_steps_slot_positive;
ALTER TABLE public.child_daily_steps ADD CONSTRAINT child_daily_steps_slot_positive CHECK (slot >= 1);
ALTER TABLE public.child_daily_steps ALTER COLUMN lesson_id DROP NOT NULL;
ALTER TABLE public.child_daily_steps
  ADD COLUMN IF NOT EXISTS kind text,
  ADD COLUMN IF NOT EXISTS label text,
  ADD COLUMN IF NOT EXISTS paid boolean,
  ADD COLUMN IF NOT EXISTS course_slug text,
  ADD COLUMN IF NOT EXISTS course_title text,
  ADD COLUMN IF NOT EXISTS template_position integer,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS note text,
  ADD COLUMN IF NOT EXISTS skipped boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS form text;
-- Five-slot days from daily_plan.sql: slots 1 to 4 were fixed Math Facts sets,
-- slot 5 the next Spanish Quest lesson. Completed steps were paid steps; an
-- unfinished non-math step follows the new rule (unpaid).
UPDATE public.child_daily_steps s SET
  kind = CASE WHEN c.slug = 'math-facts' THEN 'course_lesson' ELSE 'next_lesson' END,
  label = CASE WHEN c.slug = 'math-facts' THEN 'Math Facts' ELSE c.title END,
  paid = s.completed OR c.slug = 'math-facts',
  course_slug = c.slug, course_title = c.title, template_position = s.slot,
  completed_at = CASE WHEN s.completed THEN coalesce(s.completed_at, s.school_day::timestamptz) END
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE s.kind IS NULL AND l.id = s.lesson_id;
UPDATE public.child_daily_steps s SET kind = 'offline', label = coalesce(s.label, 'Off screen'), paid = coalesce(s.paid, false)
WHERE s.kind IS NULL;
ALTER TABLE public.child_daily_steps ALTER COLUMN kind SET NOT NULL;
ALTER TABLE public.child_daily_steps ALTER COLUMN paid SET DEFAULT false;
ALTER TABLE public.child_daily_steps ALTER COLUMN paid SET NOT NULL;
ALTER TABLE public.child_daily_steps DROP CONSTRAINT IF EXISTS child_daily_steps_kind_check;
ALTER TABLE public.child_daily_steps ADD CONSTRAINT child_daily_steps_kind_check
  CHECK (kind IN ('course_lesson','next_lesson','rotate','offline','review'));
ALTER TABLE public.child_daily_steps DROP CONSTRAINT IF EXISTS child_daily_steps_lesson_needed;
ALTER TABLE public.child_daily_steps ADD CONSTRAINT child_daily_steps_lesson_needed
  CHECK (lesson_id IS NOT NULL OR kind = 'offline');

-- The plan used when a child has no template rows: the daily shape of
-- SECOND_GRADE_PLAN.md section 3, about 40 to 50 minutes in the app (plus a
-- review when one is due). Four paid Math Facts sets as before (Steel,
-- 2026-12-17), every other slot unpaid. Rotations by ISO weekday (Mon = first
-- course, list wraps; courses that do not exist are dropped before counting).
-- Every course here gets through what second grade needs in an 18 week
-- semester: every skill has its idea lesson and practice before it ends
-- (tests/plan-pace.test.js):
--   math     Mon, Wed, Thu, Fri Math Ideas, with the Money Smart lessons in
--            their place (pairs); Tue Math Practice. Once every idea lesson
--            is done (about week 15) these days are Math Practice too
--            (drop_finished)
--   practice Mon, Wed, Thu, Fri Math Practice, with the Math Strategies sets
--            in the first weeks (pairs), so practice comes every school day;
--            Tue Writing
--   reading  Mon, Wed, Fri Reading Detective (reading-skills) and Tue, Thu a
--            passage until its 13 lessons are done (about week 5); then a
--            passage every day (drop_finished), with a chapter story of five
--            days after every fifth passage (reading-stories, pairs; left out
--            until that course exists)
--   words    Mon, Wed Word Work; Tue, Fri Grammar, where each Grammar Ideas
--            lesson comes just before the first grammar round that uses it
--            (pairs); Thu Writing
--   explore  Mon, Tue Science; Wed, Thu Social Studies; each takes turns with
--            its practice course (pairs): a round after every one or two
--            concept lessons, so a round never gets ahead of the lessons that
--            teach its skills and all of them fit the semester. Fri one
--            enrichment course in turn (a group): Mind Quest, Typing, Spanish
--            Quest, a finished one leaving the turn.
-- The order inside the courses is lessons.plan_order (setup_plan_order.sql).
-- The placement check (checkups lesson 1) comes first, once, and never holds
-- up the day (see "once" and "free").
-- src/lib/dailyPlan.js DEFAULT_PLAN mirrors this list;
-- tests/daily-plan.test.js checks it agrees.
CREATE OR REPLACE FUNCTION public.default_plan_template()
RETURNS TABLE (pos integer, kind text, config jsonb, paid boolean, label text)
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  VALUES
    (1, 'course_lesson', '{"course":"checkups","lesson_number":1,"once":true,"free":true,"note":"A short check so your lessons start in the right place. You can stop after any part and come back."}'::jsonb, false, 'Getting started'),
    (2, 'course_lesson', '{"course":"math-facts","lesson_number":1}'::jsonb, true, 'Math Facts'),
    (3, 'course_lesson', '{"course":"math-facts","lesson_number":2}'::jsonb, true, 'Math Facts'),
    (4, 'course_lesson', '{"course":"math-facts","lesson_number":3}'::jsonb, true, 'Math Facts'),
    (5, 'course_lesson', '{"course":"math-facts","lesson_number":3}'::jsonb, true, 'Math Facts'),
    (6, 'rotate', '{"courses":["math-ideas","math-practice","math-ideas","math-ideas","math-ideas"],"mode":"weekday","drop_finished":true,"pairs":{"math-ideas":"money-smart","math-practice":"math-strategies"}}'::jsonb, false, NULL),
    (7, 'rotate', '{"courses":["math-practice","writing-2","math-practice","math-practice","math-practice"],"mode":"weekday","pairs":{"math-practice":"math-strategies"}}'::jsonb, false, NULL),
    (8, 'rotate', '{"courses":["reading-skills","reading-2"],"mode":"weekday","drop_finished":true,"pairs":{"reading-2":"reading-stories"}}'::jsonb, false, NULL),
    (9, 'review', '{}'::jsonb, false, NULL),
    (10, 'rotate', '{"courses":["word-work-2","grammar-2","word-work-2","writing-2","grammar-2"],"mode":"weekday","pairs":{"grammar-2":"grammar-ideas"}}'::jsonb, false, NULL),
    (11, 'rotate', '{"courses":["science-2","science-2","social-2","social-2",["mind-quest","typing-1","spanish-kids-1"]],"mode":"weekday","pairs":{"science-2":"science-practice","social-2":"social-practice"}}'::jsonb, false, NULL),
    (12, 'offline', '{"title":"Read a real book for 20 minutes","note":"Any book you like. When you finish, tap Log my book and write down what you read.","form":"reading_log"}'::jsonb, false, 'Reading time'),
    (13, 'offline', '{"title":"Handwriting on paper","note":"Copy a sentence in your best handwriting, or practice your cursive letters. Show a grown-up."}'::jsonb, false, 'Handwriting')
$$;

-- The child's template, or the default when the child has none.
CREATE OR REPLACE FUNCTION public.plan_template_rows(p_profile_id uuid)
RETURNS TABLE (pos integer, kind text, config jsonb, paid boolean, label text, is_default boolean)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT t.position, t.kind, t.config, t.paid, t.label, false FROM public.daily_plan_templates t
  WHERE t.profile_id = p_profile_id
  UNION ALL
  SELECT d.pos, d.kind, d.config, d.paid, d.label, true FROM public.default_plan_template() d
  WHERE NOT EXISTS (SELECT FROM public.daily_plan_templates t WHERE t.profile_id = p_profile_id)
  ORDER BY 1
$$;

-- Only math fact slots pay (Steel, 2026-12-17: "only Math Facts pay"): the
-- Math Facts course and, because times tables are math facts, a Times Tables
-- slot. No Times Tables slot is in the default plan; a parent swaps one in
-- (PlanEditor.jsx) for a Math Facts set, so the day still holds four paid
-- sets. Change here, and only with Steel's decision. src/lib/dailyPlan.js
-- canPay() is the same rule.
CREATE OR REPLACE FUNCTION public.plan_slot_payable(p_kind text, p_config jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_kind IN ('course_lesson','next_lesson') AND coalesce(p_config->>'course', '') IN ('math-facts', 'times-tables')
$$;

-- A "once" slot is retired when its lesson was finished (user_progress or any
-- day's plan). A skip is for its own day only, so p_day no longer matters; it
-- stays because both copies of plan_build_steps() pass it.
CREATE OR REPLACE FUNCTION public.plan_once_retired(p_profile_id uuid, p_lesson_id uuid, p_day date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.user_progress u
      WHERE u.profile_id = p_profile_id AND u.lesson_id = p_lesson_id AND u.status = 'completed')
    OR EXISTS (SELECT FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.lesson_id = p_lesson_id AND s.completed)
$$;

-- Next lesson in a course: not done first, then least recently done, then by
-- plan order (plan_order, else lesson_number). Never a lesson already in the
-- child's plan for that day. setup_checkpoints.sql replaces this (same order,
-- plus the reading start); change both together.
CREATE OR REPLACE FUNCTION public.plan_next_lesson(p_profile_id uuid, p_course_id uuid, p_day date, p_lesson_type text)
RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT l.id FROM public.lessons l
  LEFT JOIN public.user_progress u ON u.profile_id = p_profile_id AND u.lesson_id = l.id
  WHERE l.course_id = p_course_id AND (p_lesson_type IS NULL OR l.lesson_type = p_lesson_type)
    AND NOT EXISTS (SELECT FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.lesson_id = l.id)
  ORDER BY (u.status = 'completed' OR EXISTS (SELECT FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.lesson_id = l.id AND s.completed)) IS TRUE,
    (SELECT max(s.school_day) FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.lesson_id = l.id AND s.completed) NULLS FIRST,
    u.completed_at NULLS FIRST, coalesce(l.plan_order, l.lesson_number), l.lesson_number
  LIMIT 1
$$;

-- Has the child finished this lesson (user_progress, or a finished plan step)?
CREATE OR REPLACE FUNCTION public.plan_lesson_done(p_profile_id uuid, p_lesson_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.user_progress u
      WHERE u.profile_id = p_profile_id AND u.lesson_id = p_lesson_id AND u.status = 'completed')
    OR EXISTS (SELECT FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.lesson_id = p_lesson_id AND s.completed)
$$;

-- The courses of one rotation entry (a slug, or a group: an array of slugs)
-- that exist and have lessons, in list order.
CREATE OR REPLACE FUNCTION public.plan_entry_courses(p_entry jsonb)
RETURNS text[] LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT array_agg(c.slug ORDER BY m.i)
  FROM jsonb_array_elements_text(CASE jsonb_typeof(p_entry) WHEN 'array' THEN p_entry
      WHEN 'string' THEN jsonb_build_array(p_entry) ELSE '[]'::jsonb END) WITH ORDINALITY m(slug, i)
  JOIN public.courses c ON c.slug = m.slug
  WHERE EXISTS (SELECT FROM public.lessons l WHERE l.course_id = c.id)
$$;

-- Every course slug a rotation can plan: listed courses, group members and
-- pair partners. A kept step from earlier today matches the slot by these.
CREATE OR REPLACE FUNCTION public.plan_rotate_slugs(p_config jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(x.slug), '{}') FROM (
    SELECT e.value #>> '{}' AS slug FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_config->'courses') = 'array' THEN p_config->'courses' ELSE '[]'::jsonb END) e
    WHERE jsonb_typeof(e.value) = 'string'
    UNION ALL
    SELECT g.value #>> '{}' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_config->'courses') = 'array' THEN p_config->'courses' ELSE '[]'::jsonb END) e
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e.value) = 'array' THEN e.value ELSE '[]'::jsonb END) g
    WHERE jsonb_typeof(g.value) = 'string'
    UNION ALL
    SELECT p.value #>> '{}' FROM jsonb_each(CASE WHEN jsonb_typeof(p_config->'pairs') = 'object' THEN p_config->'pairs' ELSE '{}'::jsonb END) p
    WHERE jsonb_typeof(p.value) = 'string') x
$$;

-- Can this step be done at any point of the day ("free": true on its slot)?
-- Read from the template by content, so a day built before the flag existed,
-- or before a template edit, follows it without a rebuild. The slot the step
-- was built from decides when it still holds the same content; else any slot
-- with that content.
CREATE OR REPLACE FUNCTION public.plan_step_free(p_profile_id uuid, p_day date, p_slot integer)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((
    SELECT coalesce(t.config->>'free', '') = 'true'
    FROM public.child_daily_steps s
    LEFT JOIN public.lessons l ON l.id = s.lesson_id
    JOIN public.plan_template_rows(p_profile_id) t ON t.kind = s.kind
      AND (NOT (t.config ? 'iso_days') OR (t.config->'iso_days') @> jsonb_build_array(extract(isodow from p_day)::integer))
      AND CASE t.kind
      WHEN 'offline' THEN s.title IS NOT DISTINCT FROM trim(t.config->>'title')
      WHEN 'rotate' THEN coalesce(s.course_slug, '') = ANY(public.plan_rotate_slugs(t.config))
      WHEN 'course_lesson' THEN s.course_slug = t.config->>'course' AND l.lesson_number::text = t.config->>'lesson_number'
      WHEN 'next_lesson' THEN s.course_slug = t.config->>'course'
      ELSE true END
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot
    ORDER BY (t.pos = s.template_position) IS TRUE DESC, (t.config->>'free' = 'true') IS TRUE DESC
    LIMIT 1), false)
$$;

-- Does the child still have an unfinished lesson in this course? (A course is
-- finished when its next lesson is one already done.)
CREATE OR REPLACE FUNCTION public.plan_course_open(p_profile_id uuid, p_slug text, p_day date, p_lesson_type text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((SELECT nl.id IS NOT NULL AND NOT public.plan_lesson_done(p_profile_id, nl.id)
    FROM public.courses c CROSS JOIN LATERAL (SELECT public.plan_next_lesson(p_profile_id, c.id, p_day, p_lesson_type) AS id) nl
    WHERE c.slug = p_slug), false)
$$;

-- The course and lesson a lesson slot plans (course_lesson, next_lesson,
-- rotate with drop_finished and pairs; see the slot kinds at the top). No row
-- when the slot has nothing to plan. Both copies of plan_build_steps() (here
-- and in setup_skills.sql) call this, so rotations live in one place.
CREATE OR REPLACE FUNCTION public.plan_slot_lesson(p_profile_id uuid, p_kind text, p_config jsonb, p_day date)
RETURNS TABLE (course_id uuid, course_slug text, course_title text, lesson_id uuid)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_type text := nullif(p_config->>'lesson_type', '');
  v_entries jsonb[];
  v_open jsonb[];
  v_entry jsonb;
  v_slugs text[];
  v_members text[];
  v_pick text;
  v_n integer;
  v_id uuid; v_slug text; v_title text; v_lesson uuid;
  v_pid uuid; v_pslug text; v_ptitle text; v_plesson uuid;
  v_done boolean; v_pdone boolean;
BEGIN
  -- Optional fifth math set. Count prior complete school days, never today's partial plan.
  IF p_kind='course_lesson' AND p_config->>'course'='math-facts'
      AND p_config->>'lesson_number'='2' AND p_config ? 'math_ramp_from' THEN
    IF (SELECT count(*) FROM (
      SELECT s.school_day FROM public.child_daily_steps s
      JOIN public.lessons l ON l.id=s.lesson_id
      JOIN public.courses c ON c.id=l.course_id AND c.slug='math-facts'
      WHERE s.profile_id=p_profile_id AND s.school_day < p_day
        AND to_char(s.school_day,'YYYY-MM-DD') >= p_config->>'math_ramp_from'
        AND s.completed AND NOT s.skipped AND s.completed_at IS NOT NULL AND s.kind='course_lesson'
      GROUP BY s.school_day
      HAVING count(*) FILTER (WHERE l.lesson_number=7) >= 2
         AND bool_or(l.lesson_number=8) AND bool_or(l.lesson_number=1)
      LIMIT 3
    ) qualified) < 3 THEN RETURN; END IF;
  END IF;
  IF p_kind = 'rotate' THEN
    -- Entries are course slugs or groups (arrays of slugs); an entry with no
    -- course that has lessons is dropped before counting.
    SELECT array_agg(e.value ORDER BY e.i) INTO v_entries
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_config->'courses') = 'array' THEN p_config->'courses' ELSE '[]'::jsonb END)
      WITH ORDINALITY e(value, i)
    WHERE coalesce(cardinality(public.plan_entry_courses(e.value)), 0) > 0;
    IF coalesce(cardinality(v_entries), 0) = 0 THEN RETURN; END IF;
    IF p_config->>'drop_finished' = 'true' THEN
      -- An entry is finished when every course in it is.
      SELECT array_agg(x.e ORDER BY x.i) INTO v_open
      FROM unnest(v_entries) WITH ORDINALITY x(e, i)
      WHERE EXISTS (SELECT FROM unnest(public.plan_entry_courses(x.e)) m(slug)
        WHERE public.plan_course_open(p_profile_id, m.slug, p_day, v_type));
      IF coalesce(cardinality(v_open), 0) > 0 THEN v_entries := v_open; END IF;
    END IF;
    v_n := cardinality(v_entries);
    IF p_config->>'mode' = 'round_robin' THEN
      SELECT x.e INTO v_entry FROM unnest(v_entries) WITH ORDINALITY x(e, i)
      ORDER BY (SELECT max(s.school_day) FROM public.child_daily_steps s
        WHERE s.profile_id = p_profile_id AND s.course_slug = ANY(public.plan_entry_courses(x.e)) AND s.school_day < p_day) NULLS FIRST, x.i
      LIMIT 1;
    ELSE
      v_entry := v_entries[((extract(isodow FROM p_day)::integer - 1) % v_n) + 1];
    END IF;
    v_slugs := public.plan_entry_courses(v_entry);
    IF jsonb_typeof(v_entry) = 'array' THEN
      -- A group takes turns: its unfinished courses (all of them once every
      -- one is finished), least recently planned first, then list order.
      SELECT array_agg(m.slug ORDER BY m.i) INTO v_members FROM unnest(v_slugs) WITH ORDINALITY m(slug, i)
      WHERE public.plan_course_open(p_profile_id, m.slug, p_day, v_type);
      IF coalesce(cardinality(v_members), 0) > 0 THEN v_slugs := v_members; END IF;
      SELECT m.slug INTO v_pick FROM unnest(v_slugs) WITH ORDINALITY m(slug, i)
      ORDER BY (SELECT max(s.school_day) FROM public.child_daily_steps s
        WHERE s.profile_id = p_profile_id AND s.course_slug = m.slug AND s.school_day < p_day) NULLS FIRST, m.i
      LIMIT 1;
    ELSE
      v_pick := v_slugs[1];
    END IF;
  ELSE
    v_pick := p_config->>'course';
  END IF;
  SELECT c.id, c.slug, c.title INTO v_id, v_slug, v_title FROM public.courses c WHERE c.slug = v_pick;
  IF v_id IS NULL THEN RETURN; END IF;
  IF p_kind = 'course_lesson' THEN
    SELECT l.id INTO v_lesson FROM public.lessons l
    WHERE l.course_id = v_id AND (p_config->>'lesson_number') ~ '^[0-9]{1,6}$'
      AND l.lesson_number = (p_config->>'lesson_number')::integer;
  ELSE
    v_lesson := public.plan_next_lesson(p_profile_id, v_id, p_day, v_type);
    IF p_kind = 'rotate' AND jsonb_typeof(p_config->'pairs') = 'object' AND jsonb_typeof(p_config->'pairs'->v_slug) = 'string' THEN
      SELECT c.id, c.slug, c.title INTO v_pid, v_pslug, v_ptitle FROM public.courses c
      WHERE c.slug = p_config->'pairs'->>v_slug AND c.id <> v_id;
      IF v_pid IS NOT NULL THEN
        v_plesson := public.plan_next_lesson(p_profile_id, v_pid, p_day, v_type);
        v_done := v_lesson IS NULL OR public.plan_lesson_done(p_profile_id, v_lesson);
        v_pdone := v_plesson IS NULL OR public.plan_lesson_done(p_profile_id, v_plesson);
        IF v_plesson IS NOT NULL AND (v_lesson IS NULL OR (v_done AND NOT v_pdone) OR (NOT v_done AND NOT v_pdone
          AND (SELECT coalesce(l.plan_order, l.lesson_number) FROM public.lessons l WHERE l.id = v_plesson)
            < (SELECT coalesce(l.plan_order, l.lesson_number) FROM public.lessons l WHERE l.id = v_lesson))) THEN
          v_id := v_pid; v_slug := v_pslug; v_title := v_ptitle; v_lesson := v_plesson;
        END IF;
      END IF;
    END IF;
  END IF;
  IF v_lesson IS NULL THEN RETURN; END IF;
  course_id := v_id; course_slug := v_slug; course_title := v_title; lesson_id := v_lesson;
  RETURN NEXT;
END $$;

-- Adds a step for every template slot not already held by a kept step that day.
-- Callers hold the profile lock. Returns how many steps were added.
CREATE OR REPLACE FUNCTION public.plan_build_steps(p_profile_id uuid, p_day date)
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  t record;
  v_course_id uuid;
  v_course_slug text;
  v_course_title text;
  v_lesson uuid;
  v_slot integer;
  v_added integer := 0;
  v_kept integer;
  v_matched integer[] := '{}';
BEGIN
  SELECT coalesce(max(s.slot), 0) INTO v_slot FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = p_day;
  FOR t IN SELECT r.* FROM public.plan_template_rows(p_profile_id) r
    WHERE NOT (r.config ? 'iso_days') OR (r.config->'iso_days') @> jsonb_build_array(extract(isodow from p_day)::integer)
    ORDER BY r.pos LOOP
    -- A step kept from earlier today (finished or skipped) stands in for the
    -- first template slot with the same content, wherever that slot moved.
    v_kept := NULL;
    SELECT s.slot INTO v_kept FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.kind = t.kind
      AND NOT s.slot = ANY(v_matched)
      AND CASE t.kind
        WHEN 'offline' THEN s.title IS NOT DISTINCT FROM trim(t.config->>'title')
        WHEN 'rotate' THEN coalesce(s.course_slug, '') = ANY(public.plan_rotate_slugs(t.config))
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
    v_lesson := NULL; v_course_id := NULL; v_course_slug := NULL; v_course_title := NULL;
    IF t.kind IN ('course_lesson', 'next_lesson', 'rotate') THEN
      SELECT x.course_id, x.course_slug, x.course_title, x.lesson_id INTO v_course_id, v_course_slug, v_course_title, v_lesson
      FROM public.plan_slot_lesson(p_profile_id, t.kind, t.config, p_day) x;
      IF v_lesson IS NULL THEN CONTINUE; END IF;
      IF t.config->>'once' = 'true' AND public.plan_once_retired(p_profile_id, v_lesson, p_day) THEN CONTINUE; END IF;
    ELSIF t.kind = 'offline' THEN
      IF coalesce(trim(t.config->>'title'), '') = '' THEN CONTINUE; END IF;
    ELSE
      CONTINUE; -- review (and anything unknown) adds nothing until it exists
    END IF;
    v_slot := v_slot + 1;
    INSERT INTO public.child_daily_steps(profile_id, school_day, slot, lesson_id, kind, label, paid,
      course_slug, course_title, template_position, title, note, form)
    VALUES (p_profile_id, p_day, v_slot, v_lesson, t.kind,
      coalesce(nullif(trim(t.label), ''), v_course_title, 'Off screen'),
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

-- Same ownership rule as the rest of the family data: a child profile of the
-- signed-in family account. Parent controls are a UI gate on the same account.
CREATE OR REPLACE FUNCTION public.plan_child_user(p_profile_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_user uuid;
BEGIN
  SELECT p.user_id INTO v_user FROM public.profiles p
  WHERE p.id = p_profile_id AND p.role = 'child' AND p.user_id = auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Child profile unavailable'; END IF;
  RETURN v_user;
END $$;

-- The daily plan is a family feature: once setup_public_access.sql has run, a
-- child of any other account has none. Every plan function below that a
-- signed-in account can call starts here. (Skills and check-ups, which free
-- courses use, keep plan_child_user.)
CREATE OR REPLACE FUNCTION public.plan_family_child_user(p_profile_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_user uuid := public.plan_child_user(p_profile_id);
BEGIN
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
  RETURN v_user;
END $$;

DROP FUNCTION IF EXISTS public.daily_plan(uuid);
CREATE FUNCTION public.daily_plan(p_profile_id uuid)
RETURNS TABLE (school_day date, slot integer, kind text, label text, lesson_id uuid, slug text, course_title text,
  lesson_number integer, title text, lesson_type text, note text, paid boolean, completed boolean, skipped boolean,
  cents integer, any_order boolean, form text, free boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF NOT EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = today) THEN
    PERFORM public.plan_build_steps(p_profile_id, today);
  END IF;
  RETURN QUERY SELECT s.school_day, s.slot, s.kind, s.label, s.lesson_id, s.course_slug, s.course_title,
    l.lesson_number::integer, coalesce(l.title, s.title)::text, l.lesson_type::text, s.note, s.paid, s.completed, s.skipped,
    s.cents, coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false), s.form,
    public.plan_step_free(p_profile_id, today, s.slot)
  FROM public.child_daily_steps s LEFT JOIN public.lessons l ON l.id = s.lesson_id
  WHERE s.profile_id = p_profile_id AND s.school_day = today ORDER BY s.slot;
END $$;

-- Finishes a step (lesson steps pass their lesson id; offline steps pass NULL).
-- Paid steps pay exactly as before; unpaid steps return kind 'unpaid', 0 cents.
CREATE OR REPLACE FUNCTION public.finish_daily_step(p_profile_id uuid, p_day date, p_slot integer, p_lesson_id uuid)
RETURNS TABLE (cents integer, earned_today integer, cap integer, kind text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  child_user uuid;
  step public.child_daily_steps;
  lesson_kind text;
  amount integer;
  award_kind text;
BEGIN
  child_user := public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF p_day IS DISTINCT FROM (now() AT TIME ZONE 'America/Chicago')::date THEN RAISE EXCEPTION 'Open today’s plan'; END IF;
  SELECT * INTO step FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot AND s.lesson_id IS NOT DISTINCT FROM p_lesson_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open the next step'; END IF;
  IF step.skipped THEN RAISE EXCEPTION 'Skipped today'; END IF;
  IF NOT step.completed AND NOT coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false)
    AND NOT public.plan_step_free(p_profile_id, p_day, p_slot)
    AND EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = p_day
      AND s.slot < p_slot AND NOT s.completed AND NOT s.skipped AND NOT public.plan_step_free(p_profile_id, p_day, s.slot))
    THEN RAISE EXCEPTION 'Open the next step'; END IF;
  IF NOT step.paid THEN
    award_kind := 'unpaid';
  ELSE
    SELECT l.lesson_type INTO lesson_kind FROM public.lessons l WHERE l.id = p_lesson_id;
    award_kind := CASE WHEN lesson_kind = 'math_practice' THEN 'practice'
      WHEN EXISTS (SELECT FROM public.wallet_entries w
        WHERE w.profile_id = p_profile_id AND w.lesson_id = p_lesson_id AND w.kind IN ('lesson','replay'))
      OR EXISTS (SELECT FROM public.user_progress u WHERE u.profile_id = p_profile_id AND u.lesson_id = p_lesson_id AND u.status = 'completed')
      OR EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.lesson_id = p_lesson_id AND s.completed AND s.school_day < p_day)
      THEN 'replay' ELSE 'lesson' END;
  END IF;
  IF step.completed THEN amount := step.cents;
  ELSE
    amount := CASE WHEN award_kind = 'unpaid' THEN 0
      ELSE least(CASE WHEN award_kind = 'replay' THEN 5 ELSE 10 END, greatest(0, 50 - public.wallet_today(p_profile_id))) END;
    UPDATE public.child_daily_steps s SET completed = true, cents = amount, completed_at = now()
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot;
    IF amount > 0 THEN
      INSERT INTO public.wallet_entries(user_id, profile_id, cents, kind, lesson_id) VALUES (child_user, p_profile_id, amount, award_kind, p_lesson_id);
    END IF;
  END IF;
  RETURN QUERY SELECT amount, public.wallet_today(p_profile_id), 50, award_kind;
END $$;

-- Parent controls ----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.plan_template(p_profile_id uuid)
RETURNS TABLE (pos integer, kind text, config jsonb, paid boolean, label text, is_default boolean, any_order boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN QUERY SELECT t.pos, t.kind, t.config, t.paid, t.label, t.is_default,
    coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false)
  FROM public.plan_template_rows(p_profile_id) t ORDER BY t.pos;
END $$;

-- Replaces the child's template with p_slots, a JSON array of
-- {kind, config, paid, label} in order. NULL or [] goes back to the default.
-- Takes effect the next time a day is built (tomorrow, or after a rebuild).
CREATE OR REPLACE FUNCTION public.save_plan_template(p_profile_id uuid, p_slots jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  item record;
  v_kind text;
  v_config jsonb;
  v_paid boolean;
  v_label text;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF p_slots IS NOT NULL AND jsonb_typeof(p_slots) <> 'array' THEN RAISE EXCEPTION 'Slots must be a list'; END IF;
  IF jsonb_array_length(coalesce(p_slots, '[]'::jsonb)) > 20 THEN RAISE EXCEPTION 'At most 20 slots'; END IF;
  DELETE FROM public.daily_plan_templates t WHERE t.profile_id = p_profile_id;
  FOR item IN SELECT e.value, e.n FROM jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) WITH ORDINALITY e(value, n) LOOP
    IF jsonb_typeof(item.value) <> 'object' THEN RAISE EXCEPTION 'Slot %: not a slot', item.n; END IF;
    v_kind := item.value->>'kind';
    v_config := coalesce(item.value->'config', '{}'::jsonb);
    v_paid := coalesce((item.value->>'paid')::boolean, false);
    v_label := nullif(trim(coalesce(item.value->>'label', '')), '');
    IF v_kind IS NULL OR v_kind NOT IN ('course_lesson','next_lesson','rotate','offline','review') THEN
      RAISE EXCEPTION 'Slot %: unknown kind %', item.n, coalesce(v_kind, 'none'); END IF;
    IF jsonb_typeof(v_config) <> 'object' THEN RAISE EXCEPTION 'Slot %: config must be an object', item.n; END IF;
    IF v_kind IN ('course_lesson','next_lesson') AND coalesce(trim(v_config->>'course'), '') = '' THEN
      RAISE EXCEPTION 'Slot %: choose a course', item.n; END IF;
    IF v_kind = 'course_lesson' AND coalesce(v_config->>'lesson_number', '') !~ '^[1-9][0-9]{0,5}$' THEN
      RAISE EXCEPTION 'Slot %: choose a lesson number', item.n; END IF;
    IF v_kind = 'rotate' AND (jsonb_typeof(v_config->'courses') IS DISTINCT FROM 'array'
      OR jsonb_array_length(v_config->'courses') NOT BETWEEN 1 AND 10
      OR EXISTS (SELECT FROM jsonb_array_elements(v_config->'courses') c WHERE NOT (jsonb_typeof(c) = 'string'
        OR (jsonb_typeof(c) = 'array' AND jsonb_array_length(c) BETWEEN 1 AND 10
          AND NOT EXISTS (SELECT FROM jsonb_array_elements(c) g WHERE jsonb_typeof(g) <> 'string'))))) THEN
      RAISE EXCEPTION 'Slot %: choose one to ten courses to rotate', item.n; END IF;
    IF v_kind = 'rotate' AND coalesce(v_config->>'mode', 'weekday') NOT IN ('weekday','round_robin') THEN
      RAISE EXCEPTION 'Slot %: rotate by weekday or round_robin', item.n; END IF;
    IF v_config ? 'drop_finished' AND (jsonb_typeof(v_config->'drop_finished') <> 'boolean' OR v_kind <> 'rotate') THEN
      RAISE EXCEPTION 'Slot %: drop_finished is true or false, on a rotation', item.n; END IF;
    IF v_config ? 'pairs' AND (v_kind <> 'rotate' OR jsonb_typeof(v_config->'pairs') IS DISTINCT FROM 'object'
      OR EXISTS (SELECT FROM jsonb_each(v_config->'pairs') p
        WHERE NOT (v_config->'courses') ? p.key OR jsonb_typeof(p.value) <> 'string'
          OR coalesce(trim(p.value #>> '{}'), '') = '' OR p.value #>> '{}' = p.key)) THEN
      RAISE EXCEPTION 'Slot %: pairs match a rotated course to a different practice course', item.n; END IF;
    IF v_kind = 'offline' AND (coalesce(trim(v_config->>'title'), '') = '' OR length(v_config->>'title') > 120
      OR length(coalesce(v_config->>'note', '')) > 300) THEN
      RAISE EXCEPTION 'Slot %: an offline card needs a title (120 letters at most)', item.n; END IF;
    IF v_label IS NOT NULL AND length(v_label) > 40 THEN RAISE EXCEPTION 'Slot %: label is too long', item.n; END IF;
    IF v_config ? 'once' AND (jsonb_typeof(v_config->'once') <> 'boolean' OR v_kind NOT IN ('course_lesson','next_lesson','rotate')) THEN
      RAISE EXCEPTION 'Slot %: once is true or false, on a lesson slot', item.n; END IF;
    IF v_config ? 'form' AND (v_kind <> 'offline' OR v_config->>'form' IS DISTINCT FROM 'reading_log') THEN
      RAISE EXCEPTION 'Slot %: form must be reading_log, on an offline card', item.n; END IF;
    IF v_paid AND NOT public.plan_slot_payable(v_kind, v_config) THEN
      RAISE EXCEPTION 'Slot %: only Math Facts slots can pay', item.n; END IF;
    INSERT INTO public.daily_plan_templates(profile_id, position, kind, config, paid, label)
    VALUES (p_profile_id, item.n, v_kind, v_config, v_paid, v_label);
  END LOOP;
  RETURN jsonb_array_length(coalesce(p_slots, '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.set_plan_any_order(p_profile_id uuid, p_any_order boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  INSERT INTO public.child_settings AS cs (profile_id, any_order) VALUES (p_profile_id, coalesce(p_any_order, false))
  ON CONFLICT (profile_id) DO UPDATE SET any_order = excluded.any_order, updated_at = now();
  RETURN coalesce(p_any_order, false);
END $$;

-- Today only: skip a step (or undo with p_skipped false). p_slot NULL skips
-- every unfinished step (a sick day). A skipped step never pays.
CREATE OR REPLACE FUNCTION public.skip_plan_step(p_profile_id uuid, p_slot integer, p_skipped boolean DEFAULT true)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  changed integer;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF NOT EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = today) THEN
    PERFORM public.plan_build_steps(p_profile_id, today);
  END IF;
  IF p_slot IS NOT NULL AND NOT EXISTS (SELECT FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.slot = p_slot AND NOT s.completed) THEN
    RAISE EXCEPTION 'That step is finished or not in today’s plan'; END IF;
  UPDATE public.child_daily_steps s SET skipped = coalesce(p_skipped, true)
  WHERE s.profile_id = p_profile_id AND s.school_day = today AND NOT s.completed AND (p_slot IS NULL OR s.slot = p_slot);
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed;
END $$;

-- Today only: drop the unfinished, unskipped steps and build them again from
-- the current template. Finished and skipped steps stay. Slots are renumbered
-- in template order, so the page must reload the plan afterwards.
CREATE OR REPLACE FUNCTION public.rebuild_today_plan(p_profile_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  added integer;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  DELETE FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = today AND NOT s.completed AND NOT s.skipped;
  added := public.plan_build_steps(p_profile_id, today);
  UPDATE public.child_daily_steps s SET slot = s.slot + 1000 WHERE s.profile_id = p_profile_id AND s.school_day = today;
  UPDATE public.child_daily_steps s SET slot = o.n FROM (
    SELECT x.slot, row_number() OVER (ORDER BY x.template_position NULLS FIRST, x.slot)::integer AS n
    FROM public.child_daily_steps x WHERE x.profile_id = p_profile_id AND x.school_day = today
  ) o WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.slot = o.slot;
  RETURN added;
END $$;

REVOKE ALL ON FUNCTION public.default_plan_template(), public.plan_template_rows(uuid), public.plan_slot_payable(text, jsonb),
  public.plan_once_retired(uuid, uuid, date), public.plan_step_free(uuid, date, integer), public.plan_lesson_done(uuid, uuid),
  public.plan_slot_lesson(uuid, text, jsonb, date), public.plan_entry_courses(jsonb), public.plan_rotate_slugs(jsonb),
  public.plan_course_open(uuid, text, date, text),
  public.plan_next_lesson(uuid, uuid, date, text), public.plan_build_steps(uuid, date), public.plan_child_user(uuid),
  public.plan_family_child_user(uuid),
  public.daily_plan(uuid), public.finish_daily_step(uuid, date, integer, uuid), public.plan_template(uuid),
  public.save_plan_template(uuid, jsonb), public.set_plan_any_order(uuid, boolean), public.skip_plan_step(uuid, integer, boolean),
  public.rebuild_today_plan(uuid), public.award_wallet(uuid, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_plan(uuid), public.finish_daily_step(uuid, date, integer, uuid),
  public.plan_template(uuid), public.save_plan_template(uuid, jsonb), public.set_plan_any_order(uuid, boolean),
  public.skip_plan_step(uuid, integer, boolean), public.rebuild_today_plan(uuid)
  TO authenticated;
COMMIT;
