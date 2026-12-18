-- Home Scholar: every script in scripts/README.md list A, in order, in one file.
-- Generated from main at 852d185. All parts are safe to re-run.

-- ===================== setup_fact_speed.sql =====================
-- Math Facts speed: lets the app count the days a fact was answered right on
-- the first try in under 4 seconds (3 such days make it "fast" on the fact
-- grid). Run in the Supabase SQL Editor. Safe to re-run.
-- flashcard_progress comes from the July schema (profiles-flashcards-wip); its
-- row level security already covers new columns. Until this runs, the app
-- reads and writes without these columns and the speed measure is off.
ALTER TABLE public.flashcard_progress ADD COLUMN IF NOT EXISTS fast_days integer DEFAULT 0;
ALTER TABLE public.flashcard_progress ADD COLUMN IF NOT EXISTS last_fast_day date;

-- PostgREST caches the schema; reload so the app sees the columns at once.
NOTIFY pgrst, 'reload schema';

-- Check.
SELECT column_name, data_type, column_default, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'flashcard_progress'
  AND column_name IN ('fast_days', 'last_fast_day')
ORDER BY column_name;


-- ===================== setup_lesson_types.sql =====================
-- One place for the lessons.lesson_type check. Safe to re-run. Run this before
-- any second grade seed script. It lists every lesson type the second grade
-- plan uses, so later seed scripts never need to touch the constraint. It also
-- defines is_planned_child(), which those seeds use to pick who gets their
-- courses (see the end of this file). Full order: scripts/README.md.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.lessons'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%lesson_type%'
  LOOP EXECUTE format('ALTER TABLE public.lessons DROP CONSTRAINT %I', c.conname); END LOOP;
END $$;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_lesson_type_check
  CHECK (lesson_type IN ('audio', 'visual', 'quiz_game', 'math_practice',
    'reading_passage', 'skill_practice', 'word_work', 'writing_prompt',
    'cog_practice', 'typing_practice', 'checkpoint'));

-- Who the second grade seed scripts assign their courses to: child profiles
-- that follow a daily plan, that is, not on free choice
-- (free_choice_profiles, scripts/free_choice.sql). The app draws the same
-- line (src/lib/courseAccess.js hasFreeChoice): a free-choice child sees every
-- assigned course on the dashboard and is paid for finishing it, so a
-- second grade course assigned to the five year old would be both clutter and
-- pay. A parent can still tick any course for any child on the parent page.
-- Works before free_choice.sql has run (then every child follows a plan).
CREATE OR REPLACE FUNCTION public.is_planned_child(p_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = p_profile_id AND p.role = 'child') THEN RETURN false; END IF;
  IF to_regclass('public.free_choice_profiles') IS NULL THEN RETURN true; END IF;
  RETURN NOT EXISTS (SELECT FROM public.free_choice_profiles f WHERE f.profile_id = p_profile_id);
END $$;
REVOKE ALL ON FUNCTION public.is_planned_child(uuid) FROM PUBLIC, anon, authenticated;


-- ===================== setup_reading.sql =====================
-- Reading passages: the reading_passage lesson type and the table that keeps
-- each question's result and every typed short response.
-- Run in the Supabase SQL Editor. Safe to re-run.

-- 1. Lesson types. Drops whatever the existing check on lesson_type is called
--    (the auto-generated name is not guaranteed), then adds the full list:
--    every existing type, plus reading_passage and skill_practice (math
--    generator sets, another second grade workstream). Skipped when the check
--    already allows reading_passage, so it never undoes setup_lesson_types.sql.
DO $$
DECLARE c record;
BEGIN
  -- Already allowed (for example setup_lesson_types.sql has run, with every
  -- second grade type): leave the check alone, so a re-run never narrows it.
  IF EXISTS (SELECT FROM pg_constraint
             WHERE conrelid = 'public.lessons'::regclass AND contype = 'c'
               AND pg_get_constraintdef(oid) ILIKE '%lesson_type%' AND pg_get_constraintdef(oid) ILIKE '%''reading_passage''%') THEN RETURN; END IF;
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.lessons'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%lesson_type%'
  LOOP EXECUTE format('ALTER TABLE public.lessons DROP CONSTRAINT %I', c.conname); END LOOP;
  ALTER TABLE public.lessons ADD CONSTRAINT lessons_lesson_type_check
    CHECK (lesson_type IN ('audio', 'visual', 'quiz_game', 'math_practice', 'reading_passage', 'skill_practice'));
END $$;

-- 2. One row per question per attempt. Graded questions record first_try and
--    tries (for skill reports); short_response rows hold what he typed (for
--    the parent review queue). attempt_id groups one sitting.
CREATE TABLE IF NOT EXISTS public.reading_responses (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE CASCADE NOT NULL,
  attempt_id uuid,
  question_id text NOT NULL,
  question_type text,
  skill text,
  first_try boolean,
  tries int,
  response text CHECK (response IS NULL OR length(response) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Columns added after the first version, for re-runs on an older table.
ALTER TABLE public.reading_responses ADD COLUMN IF NOT EXISTS attempt_id uuid;
ALTER TABLE public.reading_responses ADD COLUMN IF NOT EXISTS question_type text;
ALTER TABLE public.reading_responses ADD COLUMN IF NOT EXISTS skill text;
ALTER TABLE public.reading_responses ADD COLUMN IF NOT EXISTS first_try boolean;
ALTER TABLE public.reading_responses ADD COLUMN IF NOT EXISTS tries int;
CREATE INDEX IF NOT EXISTS reading_responses_profile ON public.reading_responses(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reading_responses_lesson ON public.reading_responses(profile_id, lesson_id);

-- 3. RLS: a signed-in parent reads and writes rows only for profiles they own.
ALTER TABLE public.reading_responses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reading_responses_select_own ON public.reading_responses;
CREATE POLICY reading_responses_select_own ON public.reading_responses FOR SELECT
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS reading_responses_insert_own ON public.reading_responses;
CREATE POLICY reading_responses_insert_own ON public.reading_responses FOR INSERT
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS reading_responses_delete_own ON public.reading_responses;
CREATE POLICY reading_responses_delete_own ON public.reading_responses FOR DELETE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- Check.
SELECT pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'public.lessons'::regclass AND conname = 'lessons_lesson_type_check';


-- ===================== daily_plan_v2.sql =====================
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
-- is finished once, or a parent skipped it on an earlier day (the placement
-- check in the default plan uses this so it never nags).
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
-- SECOND_GRADE_PLAN.md section 3, about 45 to 60 minutes in the app. Four paid
-- Math Facts sets as before (Steel, 2026-12-17), every other slot unpaid.
-- Rotations by ISO weekday (Mon = first course, list wraps; courses that do
-- not exist are dropped before counting). Core subjects first (Texas asks for
-- reading, spelling, grammar, math and good citizenship), so the 18 week
-- semester covers them; enrichment gets Fridays:
--   math     Mon, Wed, Fri Math Ideas; Tue, Thu Math Practice
--   reading  Mon, Wed, Fri Reading Detective (reading-skills) and Tue, Thu a
--            passage until its 13 lessons are done (about week 5); then a
--            passage every day (drop_finished)
--   words    Mon, Wed Word Work; Tue, Fri Grammar, where each Grammar Ideas
--            lesson comes just before the first grammar round that uses it
--            (pairs, plan order from setup_plan_order.sql); Thu Writing
--   explore  Mon, Tue Science; Wed, Thu Social Studies; each takes turns with
--            its practice course (pairs), a practice round after every
--            second concept lesson (plan order), so a round never gets ahead
--            of the lessons that teach its skills and the 20 concept lessons
--            fit the semester; rounds left over follow once the concept
--            course is finished. Fri one enrichment course in turn (a
--            group): Mind Quest, Typing, Spanish Quest, a finished one
--            leaving the turn.
-- The placement check (checkups lesson 1) comes first, once (see "once").
-- src/lib/dailyPlan.js DEFAULT_PLAN and tests/fixtures/daily-plan.js mirror
-- this list; tests/daily-plan.test.js checks they agree with it.
CREATE OR REPLACE FUNCTION public.default_plan_template()
RETURNS TABLE (pos integer, kind text, config jsonb, paid boolean, label text)
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  VALUES
    (1, 'course_lesson', '{"course":"checkups","lesson_number":1,"once":true,"note":"A short check so your lessons start in the right place. You can stop after any part and come back."}'::jsonb, false, 'Getting started'),
    (2, 'course_lesson', '{"course":"math-facts","lesson_number":1}'::jsonb, true, 'Math Facts'),
    (3, 'course_lesson', '{"course":"math-facts","lesson_number":2}'::jsonb, true, 'Math Facts'),
    (4, 'course_lesson', '{"course":"math-facts","lesson_number":3}'::jsonb, true, 'Math Facts'),
    (5, 'course_lesson', '{"course":"math-facts","lesson_number":3}'::jsonb, true, 'Math Facts'),
    (6, 'rotate', '{"courses":["math-ideas","math-practice"],"mode":"weekday"}'::jsonb, false, NULL),
    (7, 'rotate', '{"courses":["reading-skills","reading-2"],"mode":"weekday","drop_finished":true}'::jsonb, false, NULL),
    (8, 'review', '{}'::jsonb, false, NULL),
    (9, 'rotate', '{"courses":["word-work-2","grammar-2","word-work-2","writing-2","grammar-2"],"mode":"weekday","pairs":{"grammar-2":"grammar-ideas"}}'::jsonb, false, NULL),
    (10, 'rotate', '{"courses":["science-2","science-2","social-2","social-2",["mind-quest","typing-1","spanish-kids-1"]],"mode":"weekday","pairs":{"science-2":"science-practice","social-2":"social-practice"}}'::jsonb, false, NULL),
    (11, 'offline', '{"title":"Read a real book for 20 minutes","note":"Any book you like. When you finish, tap Log my book and write down what you read.","form":"reading_log"}'::jsonb, false, 'Reading time'),
    (12, 'offline', '{"title":"Handwriting on paper","note":"Copy a sentence in your best handwriting, or practice your cursive letters. Show a grown-up."}'::jsonb, false, 'Handwriting')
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

-- Only Math Facts slots pay for now (Steel, 2026-12-17). Change here, and only
-- with Steel's decision.
CREATE OR REPLACE FUNCTION public.plan_slot_payable(p_kind text, p_config jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_kind IN ('course_lesson','next_lesson') AND p_config->>'course' = 'math-facts'
$$;

-- A "once" slot is retired when its lesson was finished (user_progress or any
-- day's plan) or a parent skipped it on an earlier day.
CREATE OR REPLACE FUNCTION public.plan_once_retired(p_profile_id uuid, p_lesson_id uuid, p_day date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.user_progress u
      WHERE u.profile_id = p_profile_id AND u.lesson_id = p_lesson_id AND u.status = 'completed')
    OR EXISTS (SELECT FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.lesson_id = p_lesson_id AND (s.completed OR (s.skipped AND s.school_day < p_day)))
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
  FOR t IN SELECT * FROM public.plan_template_rows(p_profile_id) LOOP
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

DROP FUNCTION IF EXISTS public.daily_plan(uuid);
CREATE FUNCTION public.daily_plan(p_profile_id uuid)
RETURNS TABLE (school_day date, slot integer, kind text, label text, lesson_id uuid, slug text, course_title text,
  lesson_number integer, title text, lesson_type text, note text, paid boolean, completed boolean, skipped boolean,
  cents integer, any_order boolean, form text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF NOT EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = today) THEN
    PERFORM public.plan_build_steps(p_profile_id, today);
  END IF;
  RETURN QUERY SELECT s.school_day, s.slot, s.kind, s.label, s.lesson_id, s.course_slug, s.course_title,
    l.lesson_number::integer, coalesce(l.title, s.title)::text, l.lesson_type::text, s.note, s.paid, s.completed, s.skipped,
    s.cents, coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false), s.form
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
  child_user := public.plan_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF p_day IS DISTINCT FROM (now() AT TIME ZONE 'America/Chicago')::date THEN RAISE EXCEPTION 'Open today’s plan'; END IF;
  SELECT * INTO step FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot AND s.lesson_id IS NOT DISTINCT FROM p_lesson_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open the next step'; END IF;
  IF step.skipped THEN RAISE EXCEPTION 'Skipped today'; END IF;
  IF NOT step.completed AND NOT coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false)
    AND EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = p_day
      AND s.slot < p_slot AND NOT s.completed AND NOT s.skipped)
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
  PERFORM public.plan_child_user(p_profile_id);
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
  PERFORM public.plan_child_user(p_profile_id);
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
  PERFORM public.plan_child_user(p_profile_id);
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
  PERFORM public.plan_child_user(p_profile_id);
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
  PERFORM public.plan_child_user(p_profile_id);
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
  public.plan_once_retired(uuid, uuid, date), public.plan_lesson_done(uuid, uuid),
  public.plan_slot_lesson(uuid, text, jsonb, date), public.plan_entry_courses(jsonb), public.plan_rotate_slugs(jsonb),
  public.plan_course_open(uuid, text, date, text),
  public.plan_next_lesson(uuid, uuid, date, text), public.plan_build_steps(uuid, date), public.plan_child_user(uuid),
  public.daily_plan(uuid), public.finish_daily_step(uuid, date, integer, uuid), public.plan_template(uuid),
  public.save_plan_template(uuid, jsonb), public.set_plan_any_order(uuid, boolean), public.skip_plan_step(uuid, integer, boolean),
  public.rebuild_today_plan(uuid), public.award_wallet(uuid, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_plan(uuid), public.finish_daily_step(uuid, date, integer, uuid),
  public.plan_template(uuid), public.save_plan_template(uuid, jsonb), public.set_plan_any_order(uuid, boolean),
  public.skip_plan_step(uuid, integer, boolean), public.rebuild_today_plan(uuid)
  TO authenticated;
COMMIT;


-- ===================== setup_skills.sql =====================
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
-- slots, the reading-log form, rotations through plan_slot_lesson(), the
-- kept-step match that knows rotation pairs) is the same as there: change
-- both together.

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


-- ===================== setup_checkpoints.sql =====================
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


-- ===================== setup_review.sql =====================
-- Parent review queue: work_items (writing pieces, reading-log entries, and the
-- review record for short responses kept in reading_responses), plus the two
-- functions that mark something reviewed with a sticker or a note.
-- Run in the Supabase SQL Editor. Safe to re-run. Needs scripts/setup_db.sql
-- (profiles, lessons). Run scripts/setup_reading.sql first if you want short
-- responses in the queue; review_short_response is only created when
-- reading_responses exists.
--
-- Who may review: parents and children share one Supabase sign-in, so the
-- database cannot tell them apart. The family account owns every row of its
-- profiles (same rule as reading_responses and wallet_entries). Reviewing is
-- gated in the app by the parent lock, like every other parent control; the
-- functions below make sure a review only touches the family's own rows and
-- that ordinary inserts cannot pre-fill a review.

-- 1. The table. A row is one piece of work. Inserted by the app when a child
--    finishes (reviewed_at, sticker, parent_note and source_id left empty).
CREATE TABLE IF NOT EXISTS public.work_items (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('writing', 'short_response', 'reading_log')),
  mode text NOT NULL DEFAULT 'typed' CHECK (mode IN ('typed', 'paper')),
  title text CHECK (title IS NULL OR length(title) <= 200),
  prompt text CHECK (prompt IS NULL OR length(prompt) <= 2000),
  body text CHECK (body IS NULL OR length(body) <= 5000),
  planner jsonb NOT NULL DEFAULT '[]'::jsonb,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Set only for kind 'short_response': the reading_responses row it reviews.
  source_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  sticker text CHECK (sticker IS NULL OR length(sticker) <= 16),
  parent_note text CHECK (parent_note IS NULL OR length(parent_note) <= 500)
);
-- Columns added after the first version, for re-runs on an older table.
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS source_id uuid;
-- The skill map id the piece practices (writing prompts send their `skill`).
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS skill text
  CHECK (skill IS NULL OR (skill ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' AND length(skill) <= 60));
-- A parent's rating of the piece on its skill, set only by rate_work_item()
-- in scripts/setup_review_rating.sql: the rating, the skill it counted for,
-- when, and the skill_events row it added (so rating again replaces it).
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating text
  CHECK (rating IS NULL OR rating IN ('got_it', 'getting_there', 'needs_help'));
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating_skill text;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rated_at timestamptz;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating_event_id bigint;
CREATE INDEX IF NOT EXISTS work_items_profile ON public.work_items(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS work_items_waiting ON public.work_items(profile_id) WHERE reviewed_at IS NULL;

-- 2. RLS: the signed-in family account reads, inserts and deletes rows only
--    for profiles it owns. No UPDATE policy: reviews and ratings go through
--    the functions.
ALTER TABLE public.work_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS work_items_select_own ON public.work_items;
CREATE POLICY work_items_select_own ON public.work_items FOR SELECT
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS work_items_insert_own ON public.work_items;
CREATE POLICY work_items_insert_own ON public.work_items FOR INSERT
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    AND reviewed_at IS NULL AND sticker IS NULL AND parent_note IS NULL AND source_id IS NULL
    AND rating IS NULL AND rating_skill IS NULL AND rated_at IS NULL AND rating_event_id IS NULL);
DROP POLICY IF EXISTS work_items_delete_own ON public.work_items;
CREATE POLICY work_items_delete_own ON public.work_items FOR DELETE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- 3. Review a work item (also changes an earlier review).
DROP FUNCTION IF EXISTS public.review_work_item(uuid, text, text);
CREATE FUNCTION public.review_work_item(p_id uuid, p_sticker text DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS public.work_items
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.work_items;
BEGIN
  UPDATE public.work_items w
     SET reviewed_at = now(), sticker = nullif(p_sticker, ''), parent_note = nullif(trim(p_note), '')
   WHERE w.id = p_id
     AND w.profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'not your work item'; END IF;
  RETURN v_row;
END $$;
REVOKE ALL ON FUNCTION public.review_work_item(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.review_work_item(uuid, text, text) TO authenticated;

-- 4. Review a short response from reading_responses: records the review as a
--    work_items row (kind 'short_response', source_id = the response id) and
--    leaves reading_responses untouched. Created only when that table exists.
DO $outer$
BEGIN
  IF to_regclass('public.reading_responses') IS NULL THEN
    RAISE NOTICE 'reading_responses is missing; skipping review_short_response (run setup_reading.sql, then this again)';
    RETURN;
  END IF;
  EXECUTE 'DROP FUNCTION IF EXISTS public.review_short_response(uuid, text, text)';
  EXECUTE $fn$
  CREATE FUNCTION public.review_short_response(p_response_id uuid, p_sticker text DEFAULT NULL, p_note text DEFAULT NULL)
  RETURNS public.work_items
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $body$
  DECLARE
    v_src record;
    v_row public.work_items;
  BEGIN
    SELECT r.id, r.profile_id, r.lesson_id, r.response, l.title INTO v_src
      FROM public.reading_responses r LEFT JOIN public.lessons l ON l.id = r.lesson_id
     WHERE r.id = p_response_id
       AND r.profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid());
    IF v_src.id IS NULL THEN RAISE EXCEPTION 'not your response'; END IF;
    INSERT INTO public.work_items (profile_id, lesson_id, kind, mode, title, body, source_id, reviewed_at, sticker, parent_note)
    VALUES (v_src.profile_id, v_src.lesson_id, 'short_response', 'typed', left(coalesce(v_src.title, 'Reading answer'), 200),
            left(v_src.response, 5000), v_src.id, now(), nullif(p_sticker, ''), nullif(trim(p_note), ''))
    ON CONFLICT (source_id) DO UPDATE
      SET reviewed_at = now(), sticker = EXCLUDED.sticker, parent_note = EXCLUDED.parent_note
    RETURNING * INTO v_row;
    RETURN v_row;
  END $body$
  $fn$;
  EXECUTE 'REVOKE ALL ON FUNCTION public.review_short_response(uuid, text, text) FROM public, anon';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.review_short_response(uuid, text, text) TO authenticated';
END $outer$;

-- Check.
SELECT count(*) AS work_items FROM public.work_items;
SELECT proname FROM pg_proc WHERE proname IN ('review_work_item', 'review_short_response');


-- ===================== setup_review_rating.sql =====================
-- Parent rating of reviewed work feeds skill mastery (SECOND_GRADE_PLAN.md
-- 8.2: "optionally marks a skill as shown"). Writing has no right or wrong
-- first try, so nothing graded it and writing skills never moved. Now the
-- parent rates a reviewed piece Got it / Getting there / Needs help on the
-- piece's skill, and the rating becomes one mastery result through the same
-- rule every lesson uses (skill_step() in setup_skills.sql):
--
--   got_it         4 of 4    a good session (85 percent or better)
--   getting_there  2 of 4
--   needs_help     0 of 4
--
-- Skill results count 4 questions per piece, so the window rule (12 or more
-- questions on 3 or more school days at 85 percent) masters a writing skill
-- after three pieces on three days rated Got it; one Got it moves it to
-- practicing. The school day is the day the child did the work.
--
-- Once per work item: the rating's skill_events row is kept on the work item
-- (rating_event_id). Rating the same piece again changes that row, then
-- rebuilds the skill's progress by replaying its events in order, so a change
-- of mind never counts twice. Taking a rating back (p_rating NULL) removes it.
-- A skill a check-up placement raised (skill_progress.placement) is not
-- replayed: its first rating counts, a change is refused.
--
-- Who may rate: like reviewing (setup_review.sql), the family account that
-- owns the child profile; the app shows rating only behind the parent lock.
-- The child shares that sign-in and could call this too, as it could call
-- record_skill_results(); that is the same trust the rest of the app uses.
--
-- Run in the Supabase SQL Editor AFTER scripts/setup_review.sql (columns
-- skill, rating, rating_skill, rated_at, rating_event_id on work_items) and
-- scripts/setup_skills.sql (skill_progress, skill_events, skill_step). Safe to
-- re-run. Re-run it after re-running either of them.
BEGIN;

-- Same columns as setup_review.sql, in case that file is older here.
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS skill text
  CHECK (skill IS NULL OR (skill ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' AND length(skill) <= 60));
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating text
  CHECK (rating IS NULL OR rating IN ('got_it', 'getting_there', 'needs_help'));
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating_skill text;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rated_at timestamptz;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS rating_event_id bigint;

-- Rating -> right answers out of 4 (mirrors RATINGS in src/lib/workItems.js).
CREATE OR REPLACE FUNCTION public.rating_correct(p_rating text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_rating WHEN 'got_it' THEN 4 WHEN 'getting_there' THEN 2 WHEN 'needs_help' THEN 0 END
$$;

-- Rebuild one skill's progress row from its skill_events, oldest first, with
-- the same step every lesson result goes through. Internal: not granted.
CREATE OR REPLACE FUNCTION public.skill_rebuild(p_profile_id uuid, p_skill text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r jsonb := NULL;
  e record;
BEGIN
  FOR e IN SELECT ev.school_day, ev.correct, ev.attempts FROM public.skill_events ev
    WHERE ev.profile_id = p_profile_id AND ev.skill_id = p_skill ORDER BY ev.created_at, ev.id
  LOOP
    r := public.skill_step(r, p_skill, e.correct, e.attempts, e.school_day);
  END LOOP;
  IF r IS NULL THEN
    DELETE FROM public.skill_progress p WHERE p.profile_id = p_profile_id AND p.skill_id = p_skill;
    RETURN NULL;
  END IF;
  INSERT INTO public.skill_progress AS p (profile_id, skill_id, state, sessions, correct_count, attempt_count, mastered_at,
    last_practiced, next_review, review_step, review_correct, review_attempts, updated_at)
  VALUES (p_profile_id, p_skill, r->>'state', r->'sessions', (r->>'correct_count')::integer, (r->>'attempt_count')::integer,
    (r->>'mastered_at')::date, (r->>'last_practiced')::date, (r->>'next_review')::date, (r->>'review_step')::integer,
    (r->>'review_correct')::integer, (r->>'review_attempts')::integer, now())
  ON CONFLICT (profile_id, skill_id) DO UPDATE SET state = excluded.state, sessions = excluded.sessions,
    correct_count = excluded.correct_count, attempt_count = excluded.attempt_count, mastered_at = excluded.mastered_at,
    last_practiced = excluded.last_practiced, next_review = excluded.next_review, review_step = excluded.review_step,
    review_correct = excluded.review_correct, review_attempts = excluded.review_attempts, updated_at = now();
  RETURN r;
END $$;

-- Rate (or re-rate, or with p_rating NULL un-rate) a reviewed work item.
-- p_skill is used only when the item has no skill of its own (a short
-- response, whose skill lives in the lesson content); once rated, the item
-- keeps the skill it was rated on until the rating is taken back.
DROP FUNCTION IF EXISTS public.rate_work_item(uuid, text, text);
CREATE FUNCTION public.rate_work_item(p_id uuid, p_rating text, p_skill text DEFAULT NULL)
RETURNS TABLE (work_item_id uuid, rating text, skill_id text, state text, newly_mastered boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  w public.work_items;
  v_skill text;
  v_day date;
  v_before text;
  v_prev jsonb;
  v_next jsonb;
  v_event bigint;
BEGIN
  IF p_rating IS NOT NULL AND p_rating NOT IN ('got_it', 'getting_there', 'needs_help') THEN RAISE EXCEPTION 'Unknown rating'; END IF;
  SELECT wi.* INTO w FROM public.work_items wi JOIN public.profiles pr ON pr.id = wi.profile_id
   WHERE wi.id = p_id AND pr.user_id = auth.uid() AND pr.role = 'child';
  IF w.id IS NULL THEN RAISE EXCEPTION 'not your work item'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(w.profile_id::text));
  SELECT wi.* INTO w FROM public.work_items wi WHERE wi.id = p_id FOR UPDATE; -- fresh, after the lock
  IF w.reviewed_at IS NULL THEN RAISE EXCEPTION 'Review it first'; END IF;
  v_skill := coalesce(w.rating_skill, w.skill, p_skill);
  IF v_skill IS NULL OR v_skill !~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$' OR length(v_skill) > 60 THEN
    RAISE EXCEPTION 'No skill to rate';
  END IF;
  SELECT p.state INTO v_before FROM public.skill_progress p WHERE p.profile_id = w.profile_id AND p.skill_id = v_skill;

  IF w.rating IS DISTINCT FROM p_rating THEN
    v_day := (w.created_at AT TIME ZONE 'America/Chicago')::date;
    IF w.rating_event_id IS NULL THEN
      -- First rating: one new result, applied as record_skill_results() does.
      INSERT INTO public.skill_events(profile_id, skill_id, school_day, correct, attempts, lesson_id)
      VALUES (w.profile_id, v_skill, v_day, public.rating_correct(p_rating), 4, w.lesson_id)
      RETURNING id INTO v_event;
      SELECT to_jsonb(p) INTO v_prev FROM public.skill_progress p WHERE p.profile_id = w.profile_id AND p.skill_id = v_skill;
      v_next := public.skill_step(v_prev, v_skill, public.rating_correct(p_rating), 4, v_day);
      INSERT INTO public.skill_progress AS p (profile_id, skill_id, state, sessions, correct_count, attempt_count, mastered_at,
        last_practiced, next_review, review_step, review_correct, review_attempts, updated_at)
      VALUES (w.profile_id, v_skill, v_next->>'state', v_next->'sessions', (v_next->>'correct_count')::integer,
        (v_next->>'attempt_count')::integer, (v_next->>'mastered_at')::date, (v_next->>'last_practiced')::date,
        (v_next->>'next_review')::date, (v_next->>'review_step')::integer, (v_next->>'review_correct')::integer,
        (v_next->>'review_attempts')::integer, now())
      ON CONFLICT (profile_id, skill_id) DO UPDATE SET state = excluded.state, sessions = excluded.sessions,
        correct_count = excluded.correct_count, attempt_count = excluded.attempt_count, mastered_at = excluded.mastered_at,
        last_practiced = excluded.last_practiced, next_review = excluded.next_review, review_step = excluded.review_step,
        review_correct = excluded.review_correct, review_attempts = excluded.review_attempts, updated_at = now();
    ELSE
      -- A change of mind: replace the earlier result, then replay the skill.
      IF EXISTS (SELECT FROM public.skill_progress p WHERE p.profile_id = w.profile_id AND p.skill_id = v_skill AND p.placement IS NOT NULL) THEN
        RAISE EXCEPTION 'A check-up placed this skill, so its rating cannot be changed';
      END IF;
      IF p_rating IS NULL THEN
        DELETE FROM public.skill_events ev WHERE ev.id = w.rating_event_id AND ev.profile_id = w.profile_id;
        v_event := NULL;
      ELSE
        UPDATE public.skill_events ev SET correct = public.rating_correct(p_rating)
         WHERE ev.id = w.rating_event_id AND ev.profile_id = w.profile_id AND ev.skill_id = v_skill
        RETURNING ev.id INTO v_event;
        IF v_event IS NULL THEN -- the event is gone (should not happen): count it afresh
          INSERT INTO public.skill_events(profile_id, skill_id, school_day, correct, attempts, lesson_id)
          VALUES (w.profile_id, v_skill, v_day, public.rating_correct(p_rating), 4, w.lesson_id)
          RETURNING id INTO v_event;
        END IF;
      END IF;
      PERFORM public.skill_rebuild(w.profile_id, v_skill);
    END IF;
    UPDATE public.work_items wi
       SET rating = p_rating,
           rating_skill = CASE WHEN p_rating IS NULL THEN NULL ELSE v_skill END,
           rated_at = CASE WHEN p_rating IS NULL THEN NULL ELSE now() END,
           rating_event_id = v_event
     WHERE wi.id = w.id;
  END IF;

  work_item_id := w.id;
  rating := p_rating;
  skill_id := v_skill;
  SELECT p.state INTO state FROM public.skill_progress p WHERE p.profile_id = w.profile_id AND p.skill_id = v_skill;
  state := coalesce(state, 'learning');
  newly_mastered := state = 'mastered' AND v_before IS DISTINCT FROM 'mastered';
  RETURN NEXT;
END $$;

REVOKE ALL ON FUNCTION public.rating_correct(text), public.skill_rebuild(uuid, text), public.rate_work_item(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_work_item(uuid, text, text) TO authenticated;
COMMIT;

-- Check.
SELECT proname FROM pg_proc WHERE proname IN ('rate_work_item', 'skill_rebuild', 'rating_correct') ORDER BY 1;


-- ===================== setup_investigation_log.sql =====================
-- Investigation log: lets work_items hold kind 'investigation', the science
-- log a child fills in after a "Try it at home" activity (what I predicted,
-- what happened, a tick for a drawing on paper). The app inserts it like a
-- reading log (src/lib/investigation.js, src/components/visual/InvestigationLog.jsx)
-- and the parent review queue shows it as "Science log".
-- Run in the Supabase SQL Editor AFTER scripts/setup_review.sql. Additive and
-- safe to re-run: it only widens the kind check, keeping every older kind.
-- If a later script also widens work_items_kind_check, its list must keep
-- 'investigation' (and this list must keep its kinds).
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.work_items') IS NULL THEN
    RAISE EXCEPTION 'work_items is missing: run scripts/setup_review.sql first';
  END IF;
END $$;

ALTER TABLE public.work_items DROP CONSTRAINT IF EXISTS work_items_kind_check;
ALTER TABLE public.work_items ADD CONSTRAINT work_items_kind_check
  CHECK (kind IN ('writing', 'short_response', 'reading_log', 'investigation'));

COMMIT;

-- Check.
SELECT pg_get_constraintdef(oid) AS kind_check FROM pg_constraint
WHERE conrelid = 'public.work_items'::regclass AND conname = 'work_items_kind_check';


-- ===================== setup_engagement.sql =====================
-- Engagement layer for the kid plan (SECOND_GRADE_PLAN.md 6.2 and 7.4): school
-- day streaks, the weekly quest and its badges, and the parent-run fluency
-- check. Apply after daily_plan_v2.sql, setup_skills.sql and setup_review.sql
-- (setup_reading.sql too, if reading passages are set up). Safe to re-run.
-- Tables that are not set up yet (reading_responses, work_items,
-- skill_progress) count as zero; nothing here raises for them.
--
-- src/lib/engagement.js and src/lib/fluency.js are the same rules in
-- JavaScript; tests/engagement-db.mjs checks they agree. Change them together.
--
-- Streak (school days, Chicago dates): a day counts when its daily plan was
-- finished (every step not skipped is done; a finished weekend day counts as a
-- bonus). A day where a parent skipped every step (a sick day), a weekend day,
-- and today never end the streak. Any other weekday (no plan, or a plan left
-- unfinished) ends it. Days before the first plan day are not looked at.
--
-- Weekly quest (Monday to Sunday, Chicago dates), targets in
-- engagement_quest_targets():
--   plan_days  days this week with the daily plan finished           4
--   passages   different reading passages read (answers saved or the
--              plan step finished)                                    5
--   books      reading log entries, one per book per day              3
--   skills     skills that became mastered this week (mastered_at)    1
-- Finishing all four earns the week's badge. Badges are stored
-- (engagement_badges) rather than derived: mastered_at is overwritten when a
-- skill is mastered again and cleared when a review sends it back, so a badge
-- derived from today's data could vanish from an old week. child_engagement()
-- awards this week's and last week's badge when the data shows the quest was
-- met, so a quest finished late on a Sunday is still kept. No money: wallet
-- rules do not change.
BEGIN;

CREATE TABLE IF NOT EXISTS public.engagement_badges (
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  earned_at timestamptz NOT NULL DEFAULT now(),
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (profile_id, week_start)
);
ALTER TABLE public.engagement_badges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.engagement_badges FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.fluency_checks (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons ON DELETE SET NULL,
  passage_ref text CHECK (passage_ref IS NULL OR length(passage_ref) <= 200),
  passage_title text CHECK (passage_title IS NULL OR length(passage_title) <= 200),
  school_day date NOT NULL,
  seconds integer NOT NULL CHECK (seconds BETWEEN 1 AND 600),
  words_read integer NOT NULL CHECK (words_read BETWEEN 1 AND 2000),
  errors integer NOT NULL CHECK (errors >= 0 AND errors <= words_read),
  wcpm integer NOT NULL CHECK (wcpm >= 0),
  accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fluency_checks_profile ON public.fluency_checks (profile_id, school_day DESC);
ALTER TABLE public.fluency_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fluency_checks FROM PUBLIC, anon, authenticated;

-- The quest. Mirrors QUEST in src/lib/engagement.js.
CREATE OR REPLACE FUNCTION public.engagement_quest_targets()
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT '[{"id":"plan_days","label":"Finish your plan 4 days","target":4},
    {"id":"passages","label":"Read 5 passages","target":5},
    {"id":"books","label":"Log 3 real books","target":3},
    {"id":"skills","label":"Master 1 new skill","target":1}]'::jsonb
$$;

-- {plan_days, passages, books, skills} -> {parts, complete}. Mirrors questProgress().
CREATE OR REPLACE FUNCTION public.engagement_quest(p_counts jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  WITH parts AS (
    SELECT t.i, t.e->>'id' AS id, t.e->>'label' AS label, (t.e->>'target')::integer AS target,
      greatest(0, floor(coalesce(CASE WHEN jsonb_typeof(p_counts->(t.e->>'id')) = 'number' THEN (p_counts->>(t.e->>'id'))::numeric END, 0)))::integer AS n
    FROM jsonb_array_elements(public.engagement_quest_targets()) WITH ORDINALITY t(e, i)
  )
  SELECT jsonb_build_object(
    'parts', jsonb_agg(jsonb_build_object('id', id, 'label', label, 'count', n, 'target', target, 'done', n >= target) ORDER BY i),
    'complete', bool_and(n >= target))
  FROM parts
$$;

-- Mirrors dayStatus(): 'none' | 'rest' | 'done' | 'partial'.
CREATE OR REPLACE FUNCTION public.engagement_day_status(p_counts jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN t <= 0 THEN 'none' WHEN t - s <= 0 THEN 'rest' WHEN d >= t - s THEN 'done' ELSE 'partial' END
  FROM (SELECT coalesce((p_counts->>'total')::integer, 0) AS t, coalesce((p_counts->>'done')::integer, 0) AS d,
    coalesce((p_counts->>'skipped')::integer, 0) AS s) x
$$;

-- p_days: {"YYYY-MM-DD": {total, done, skipped}}. Mirrors streakFrom().
CREATE OR REPLACE FUNCTION public.engagement_streak(p_days jsonb, p_today date)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_first date;
  v_day date;
  v_status text;
  v_run integer := 0;
  v_best integer := 0;
  v_week jsonb := '[]'::jsonb;
  v_monday date := p_today - (extract(isodow FROM p_today)::integer - 1);
BEGIN
  SELECT min(k::date) INTO v_first FROM jsonb_object_keys(coalesce(p_days, '{}'::jsonb)) k
  WHERE k ~ '^\d{4}-\d{2}-\d{2}$' AND k::date <= p_today;
  IF v_first IS NOT NULL THEN
    v_day := v_first;
    WHILE v_day <= p_today LOOP
      v_status := public.engagement_day_status(p_days->(v_day::text));
      IF v_status = 'done' THEN v_run := v_run + 1;
      ELSIF v_status = 'rest' OR extract(isodow FROM v_day) >= 6 OR v_day = p_today THEN NULL;
      ELSE v_run := 0;
      END IF;
      v_best := greatest(v_best, v_run);
      v_day := v_day + 1;
    END LOOP;
  END IF;
  FOR i IN 0..4 LOOP
    v_day := v_monday + i;
    v_status := public.engagement_day_status(p_days->(v_day::text));
    v_week := v_week || jsonb_build_object('day', v_day::text, 'status',
      CASE WHEN v_day > p_today THEN 'upcoming' WHEN v_status = 'done' THEN 'done' WHEN v_status = 'rest' THEN 'rest'
        WHEN v_day = p_today THEN 'today' WHEN v_first IS NULL OR v_day < v_first THEN 'none' ELSE 'missed' END);
  END LOOP;
  RETURN jsonb_build_object('current', v_run, 'best', v_best,
    'today_done', public.engagement_day_status(p_days->(p_today::text)) = 'done', 'week', v_week);
END $$;

-- Every plan day of a child: {"YYYY-MM-DD": {total, done, skipped}}.
CREATE OR REPLACE FUNCTION public.engagement_plan_days(p_profile_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(d::text, jsonb_build_object('total', t, 'done', c, 'skipped', s)), '{}'::jsonb)
  FROM (SELECT s.school_day AS d, count(*)::integer AS t, count(*) FILTER (WHERE s.completed)::integer AS c,
      count(*) FILTER (WHERE s.skipped AND NOT s.completed)::integer AS s
    FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id GROUP BY s.school_day) x
$$;

-- The quest counts for the week starting p_week_start (a Monday), up to p_today.
CREATE OR REPLACE FUNCTION public.engagement_week_counts(p_profile_id uuid, p_week_start date, p_today date, p_days jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_end date := least(p_week_start + 6, p_today);
  v_plan integer;
  v_passages integer := 0;
  v_books integer := 0;
  v_skills integer := 0;
BEGIN
  SELECT count(*)::integer INTO v_plan FROM generate_series(p_week_start, v_end, interval '1 day') g(d)
  WHERE public.engagement_day_status(p_days->(g.d::date::text)) = 'done';
  IF to_regclass('public.reading_responses') IS NOT NULL THEN
    SELECT count(DISTINCT x.lesson_id)::integer INTO v_passages FROM (
      SELECT r.lesson_id FROM public.reading_responses r JOIN public.lessons l ON l.id = r.lesson_id
      WHERE r.profile_id = p_profile_id AND l.lesson_type = 'reading_passage'
        AND (r.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN p_week_start AND v_end
      UNION ALL
      SELECT s.lesson_id FROM public.child_daily_steps s JOIN public.lessons l ON l.id = s.lesson_id
      WHERE s.profile_id = p_profile_id AND s.completed AND l.lesson_type = 'reading_passage'
        AND s.school_day BETWEEN p_week_start AND v_end) x;
  ELSE
    SELECT count(DISTINCT s.lesson_id)::integer INTO v_passages FROM public.child_daily_steps s JOIN public.lessons l ON l.id = s.lesson_id
    WHERE s.profile_id = p_profile_id AND s.completed AND l.lesson_type = 'reading_passage'
      AND s.school_day BETWEEN p_week_start AND v_end;
  END IF;
  IF to_regclass('public.work_items') IS NOT NULL THEN
    SELECT count(DISTINCT ((w.created_at AT TIME ZONE 'America/Chicago')::date::text || '|' || lower(trim(coalesce(w.title, '')))))::integer
    INTO v_books FROM public.work_items w
    WHERE w.profile_id = p_profile_id AND w.kind = 'reading_log'
      AND (w.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN p_week_start AND v_end;
  END IF;
  IF to_regclass('public.skill_progress') IS NOT NULL THEN
    SELECT count(*)::integer INTO v_skills FROM public.skill_progress p
    WHERE p.profile_id = p_profile_id AND p.state = 'mastered' AND p.mastered_at BETWEEN p_week_start AND v_end;
  END IF;
  RETURN jsonb_build_object('plan_days', v_plan, 'passages', v_passages, 'books', v_books, 'skills', v_skills);
END $$;

-- Everything the kid page shows, for a given day (tests pass the day; the
-- app goes through child_engagement()). Awards this and last week's badge
-- when the quest was met. No ownership check: callers do it.
CREATE OR REPLACE FUNCTION public.engagement_for(p_profile_id uuid, p_today date)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_days jsonb := public.engagement_plan_days(p_profile_id);
  v_monday date := p_today - (extract(isodow FROM p_today)::integer - 1);
  v_counts jsonb;
  v_last jsonb;
  v_quest jsonb;
BEGIN
  v_counts := public.engagement_week_counts(p_profile_id, v_monday, p_today, v_days);
  v_quest := public.engagement_quest(v_counts);
  IF (v_quest->>'complete')::boolean THEN
    INSERT INTO public.engagement_badges(profile_id, week_start, counts) VALUES (p_profile_id, v_monday, v_counts)
    ON CONFLICT (profile_id, week_start) DO NOTHING;
  END IF;
  IF NOT EXISTS (SELECT FROM public.engagement_badges b WHERE b.profile_id = p_profile_id AND b.week_start = v_monday - 7) THEN
    v_last := public.engagement_week_counts(p_profile_id, v_monday - 7, v_monday - 1, v_days);
    IF (public.engagement_quest(v_last)->>'complete')::boolean THEN
      INSERT INTO public.engagement_badges(profile_id, week_start, counts) VALUES (p_profile_id, v_monday - 7, v_last)
      ON CONFLICT (profile_id, week_start) DO NOTHING;
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'today', p_today::text,
    'streak', public.engagement_streak(v_days, p_today),
    'quest', v_quest || jsonb_build_object('week_start', v_monday::text, 'week_end', (v_monday + 6)::text),
    'badges', coalesce((SELECT jsonb_agg(jsonb_build_object('week_start', b.week_start::text, 'earned_at', b.earned_at) ORDER BY b.week_start DESC)
      FROM (SELECT * FROM public.engagement_badges b WHERE b.profile_id = p_profile_id ORDER BY b.week_start DESC LIMIT 60) b), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.child_engagement(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  RETURN public.engagement_for(p_profile_id, (now() AT TIME ZONE 'America/Chicago')::date);
END $$;

-- Fluency checks ----------------------------------------------------------
-- Scoring mirrors scoreCheck() in src/lib/fluency.js: words correct = words
-- read minus errors; wcpm = round(correct * 60 / seconds); accuracy =
-- round(100 * correct / words read).
CREATE OR REPLACE FUNCTION public.save_fluency_check(p_profile_id uuid, p_lesson_id uuid, p_passage_ref text, p_title text,
  p_words_read integer, p_errors integer, p_seconds integer DEFAULT 60)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row public.fluency_checks;
  v_correct integer;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF p_words_read IS NULL OR p_words_read NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Words read must be 1 to 2000'; END IF;
  IF p_errors IS NULL OR p_errors < 0 OR p_errors > p_words_read THEN RAISE EXCEPTION 'Errors must be 0 to the words read'; END IF;
  IF p_seconds IS NULL OR p_seconds NOT BETWEEN 1 AND 600 THEN RAISE EXCEPTION 'Seconds must be 1 to 600'; END IF;
  v_correct := p_words_read - p_errors;
  INSERT INTO public.fluency_checks(profile_id, lesson_id, passage_ref, passage_title, school_day, seconds, words_read, errors, wcpm, accuracy)
  VALUES (p_profile_id, (SELECT l.id FROM public.lessons l WHERE l.id = p_lesson_id),
    left(nullif(trim(p_passage_ref), ''), 200), left(nullif(trim(p_title), ''), 200),
    (now() AT TIME ZONE 'America/Chicago')::date, p_seconds, p_words_read, p_errors,
    round(v_correct * 60.0 / p_seconds)::integer, round(v_correct * 100.0 / p_words_read)::integer)
  RETURNING * INTO v_row;
  RETURN to_jsonb(v_row);
END $$;

-- Newest first, at most 100.
CREATE OR REPLACE FUNCTION public.fluency_checks_for(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY f.school_day DESC, f.created_at DESC)
    FROM (SELECT * FROM public.fluency_checks f WHERE f.profile_id = p_profile_id
      ORDER BY f.school_day DESC, f.created_at DESC LIMIT 100) f), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.delete_fluency_check(p_profile_id uuid, p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  DELETE FROM public.fluency_checks f WHERE f.id = p_id AND f.profile_id = p_profile_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;

REVOKE ALL ON FUNCTION public.engagement_quest_targets(), public.engagement_quest(jsonb), public.engagement_day_status(jsonb),
  public.engagement_streak(jsonb, date), public.engagement_plan_days(uuid), public.engagement_week_counts(uuid, date, date, jsonb),
  public.engagement_for(uuid, date), public.child_engagement(uuid),
  public.save_fluency_check(uuid, uuid, text, text, integer, integer, integer), public.fluency_checks_for(uuid),
  public.delete_fluency_check(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.child_engagement(uuid),
  public.save_fluency_check(uuid, uuid, text, text, integer, integer, integer), public.fluency_checks_for(uuid),
  public.delete_fluency_check(uuid, uuid)
  TO authenticated;
COMMIT;


-- ===================== setup_reports.sql =====================
-- Parent reports and per-child settings (SECOND_GRADE_PLAN.md 8.1 and 8.3).
-- Apply after daily_plan_v2.sql (and after setup_skills.sql when it is used).
-- Safe to re-run, and safe in any order with the optional scripts: skill
-- tables (setup_skills.sql), reading_responses (setup_reading.sql),
-- work_items (setup_review.sql) and wallet_entries (setup_wallet.sql) are
-- read only when they exist (to_regclass), so a report still comes back
-- without them and lists what is missing in its `missing` field.
--
-- RPCs (child profiles of the signed-in family only, like the plan RPCs;
-- parent controls are a UI gate on the same account):
--   child_week_report(p_profile_id uuid, p_week_start date) -> jsonb
--       One week (Monday to Sunday, Chicago days) of plan steps, lessons
--       done outside the plan, cents, subject totals, skills mastered and
--       slipped, stuck skills, reading first-try and evidence rates, streak.
--   child_records(p_profile_id uuid, p_from date, p_to date)
--       -> TABLE (day, subject, course, lesson_title, kind, result)
--       Rows for the records export (at most 400 days).
--   child_settings_get(p_profile_id uuid) -> jsonb
--   child_settings_set(p_profile_id uuid, p_settings jsonb) -> jsonb
--       timer_visible (false), daily_minutes_budget (60, null for none),
--       any_order (false, the child_settings column), grade (2).
--   child_screen_time_today(p_profile_id uuid) -> jsonb
--       Today's budget and plan step finish times, for the friendly
--       "enough screen time" card (src/lib/timeBudget.js decides).
BEGIN;

-- Subject of a plan step or lesson, from its course slug. Course slugs follow
-- "<subject>-<grade>" or a known name; anything else is "other". Checked in
-- order; src/lib/report.js SUBJECT_RULES is the same list (tests/reports-db.mjs
-- checks they agree for every course slug). Money Smart and Typing are
-- enrichment (SECOND_GRADE_PLAN.md 7.8), Check-ups their own subject.
CREATE OR REPLACE FUNCTION public.report_subject(p_course_slug text, p_kind text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_kind = 'offline' THEN 'offline'
    WHEN p_course_slug IS NULL THEN 'other'
    WHEN p_course_slug ~ '^(checkups?|placement)' THEN 'checkup'
    WHEN p_course_slug ~ '^(mind-quest|cog|reasoning|typing|keyboard|money-smart)' THEN 'enrichment'
    WHEN p_course_slug ~ '^(math|times-tables|easy-math|money|clocks?|place-value|fractions|geometry|measurement)' THEN 'math'
    WHEN p_course_slug ~ '^reading' THEN 'reading'
    WHEN p_course_slug ~ '^(sight-words|words?-|word-work|spelling|phonics|vocab)' THEN 'words'
    WHEN p_course_slug ~ '^grammar' THEN 'grammar'
    WHEN p_course_slug ~ '^writing' THEN 'writing'
    WHEN p_course_slug ~ '^science' THEN 'science'
    WHEN p_course_slug ~ '^social' THEN 'social'
    WHEN p_course_slug ~ '^spanish' THEN 'spanish'
    ELSE 'other' END
$$;

CREATE OR REPLACE FUNCTION public.child_week_report(p_profile_id uuid, p_week_start date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  v_start date;
  v_end date;
  v_ref date;
  has_skills boolean := to_regclass('public.skill_events') IS NOT NULL AND to_regclass('public.skill_progress') IS NOT NULL
    AND to_regprocedure('public.skill_step(jsonb,text,integer,integer,date)') IS NOT NULL;
  has_reading boolean := to_regclass('public.reading_responses') IS NOT NULL;
  has_wallet boolean := to_regclass('public.wallet_entries') IS NOT NULL;
  v_missing text[] := '{}';
  v_steps jsonb;
  v_extra jsonb := '[]'::jsonb;
  v_results jsonb := '[]'::jsonb;
  v_cents jsonb := '[]'::jsonb;
  v_days jsonb;
  v_subjects jsonb;
  v_totals jsonb;
  v_skills jsonb := NULL;
  v_reading jsonb := NULL;
  v_streak integer := 0;
  v_done date[];
  v_d date;
  v_mastered jsonb := '[]'::jsonb;
  v_slipped jsonb := '[]'::jsonb;
  v_stuck jsonb;
  v_practiced integer;
  v_rec jsonb;
  v_prev text;
  sk record;
  ev record;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  v_start := coalesce(p_week_start, today);
  v_start := v_start - (extract(isodow FROM v_start)::integer - 1);
  v_end := v_start + 6;
  v_ref := least(v_end, today);
  IF NOT has_skills THEN v_missing := v_missing || 'skills'::text; END IF;
  IF NOT has_reading THEN v_missing := v_missing || 'reading'::text; END IF;
  IF NOT has_wallet THEN v_missing := v_missing || 'wallet'::text; END IF;

  -- First-try results per lesson and day (skill_events), for step results.
  IF has_skills THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'lesson_id', x.lesson_id, 'correct', x.c, 'attempts', x.a)), '[]'::jsonb)
    INTO v_results FROM (
      SELECT e.school_day AS d, e.lesson_id, sum(e.correct)::integer AS c, sum(e.attempts)::integer AS a
      FROM public.skill_events e
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_start AND v_end AND e.lesson_id IS NOT NULL
      GROUP BY e.school_day, e.lesson_id
    ) x;
  END IF;

  -- The week's plan steps.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'day', s.school_day, 'slot', s.slot, 'kind', s.kind, 'label', s.label, 'lesson_id', s.lesson_id,
      'course_slug', s.course_slug, 'course_title', coalesce(s.course_title, c.title),
      'title', coalesce(l.title, s.title), 'lesson_type', l.lesson_type,
      'subject', public.report_subject(coalesce(s.course_slug, c.slug), s.kind),
      'paid', s.paid, 'completed', s.completed, 'skipped', s.skipped, 'cents', s.cents, 'completed_at', s.completed_at,
      'correct', (SELECT (r->>'correct')::integer FROM jsonb_array_elements(v_results) r
        WHERE (r->>'day')::date = s.school_day AND (r->>'lesson_id')::uuid = s.lesson_id),
      'attempts', (SELECT (r->>'attempts')::integer FROM jsonb_array_elements(v_results) r
        WHERE (r->>'day')::date = s.school_day AND (r->>'lesson_id')::uuid = s.lesson_id)
    ) ORDER BY s.school_day, s.slot), '[]'::jsonb)
  INTO v_steps
  FROM public.child_daily_steps s
  LEFT JOIN public.lessons l ON l.id = s.lesson_id
  LEFT JOIN public.courses c ON c.id = l.course_id
  WHERE s.profile_id = p_profile_id AND s.school_day BETWEEN v_start AND v_end;

  -- Lessons finished outside the plan: completed lessons (user_progress) and
  -- lessons that reported skill results, on a day they were not a plan step.
  SELECT coalesce(jsonb_agg(jsonb_build_object('day', (u.completed_at AT TIME ZONE 'America/Chicago')::date,
    'lesson_id', u.lesson_id, 'at', u.completed_at)), '[]'::jsonb)
  INTO v_extra
  FROM public.user_progress u
  WHERE u.profile_id = p_profile_id AND u.status = 'completed' AND u.completed_at IS NOT NULL
    AND (u.completed_at AT TIME ZONE 'America/Chicago')::date BETWEEN v_start AND v_end;
  IF has_skills THEN
    SELECT v_extra || coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'lesson_id', x.lesson_id, 'at', x.at)), '[]'::jsonb)
    INTO v_extra FROM (
      SELECT e.school_day AS d, e.lesson_id, max(e.created_at) AS at FROM public.skill_events e
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_start AND v_end AND e.lesson_id IS NOT NULL
      GROUP BY e.school_day, e.lesson_id
    ) x;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'lesson_id', x.lesson_id, 'at', x.at,
      'title', l.title, 'course_slug', c.slug, 'course_title', c.title, 'lesson_type', l.lesson_type,
      'subject', public.report_subject(c.slug, NULL),
      'correct', (SELECT (r->>'correct')::integer FROM jsonb_array_elements(v_results) r WHERE (r->>'day')::date = x.d AND (r->>'lesson_id')::uuid = x.lesson_id),
      'attempts', (SELECT (r->>'attempts')::integer FROM jsonb_array_elements(v_results) r WHERE (r->>'day')::date = x.d AND (r->>'lesson_id')::uuid = x.lesson_id)
    ) ORDER BY x.d, x.at), '[]'::jsonb)
  INTO v_extra
  FROM (
    SELECT (e->>'day')::date AS d, (e->>'lesson_id')::uuid AS lesson_id, max((e->>'at')::timestamptz) AS at
    FROM jsonb_array_elements(v_extra) e GROUP BY 1, 2
  ) x
  JOIN public.lessons l ON l.id = x.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE NOT EXISTS (SELECT FROM jsonb_array_elements(v_steps) s
    WHERE (s->>'day')::date = x.d AND (s->>'lesson_id')::uuid IS NOT DISTINCT FROM x.lesson_id);

  -- Cents earned per day (wallet awards; adjustments by a parent are not earnings).
  IF has_wallet THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'cents', x.c)), '[]'::jsonb) INTO v_cents FROM (
      SELECT (w.created_at AT TIME ZONE 'America/Chicago')::date AS d, sum(w.cents)::integer AS c
      FROM public.wallet_entries w
      WHERE w.profile_id = p_profile_id AND w.kind <> 'adjustment'
        AND (w.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN v_start AND v_end
      GROUP BY 1
    ) x;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'cents', x.c)), '[]'::jsonb) INTO v_cents FROM (
      SELECT (s->>'day')::date AS d, sum((s->>'cents')::integer)::integer AS c FROM jsonb_array_elements(v_steps) s GROUP BY 1
    ) x;
  END IF;

  -- Days, Monday to Sunday.
  SELECT jsonb_agg(jsonb_build_object(
      'day', g.d, 'weekday', extract(isodow FROM g.d)::integer, 'school_day', extract(isodow FROM g.d) < 6,
      'is_today', g.d = today, 'future', g.d > today,
      'planned', (SELECT count(*) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d),
      'completed', (SELECT count(*) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d AND (s->>'completed')::boolean),
      'skipped', (SELECT count(*) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d AND (s->>'skipped')::boolean),
      'extra', (SELECT count(*) FROM jsonb_array_elements(v_extra) s WHERE (s->>'day')::date = g.d),
      'cents', coalesce((SELECT (c->>'cents')::integer FROM jsonb_array_elements(v_cents) c WHERE (c->>'day')::date = g.d), 0),
      'first_done_at', (SELECT min((s->>'completed_at')::timestamptz) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d),
      'last_done_at', (SELECT max((s->>'completed_at')::timestamptz) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d),
      'steps', coalesce((SELECT jsonb_agg(s - 'day' ORDER BY (s->>'slot')::integer) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d), '[]'::jsonb),
      'lessons_outside_plan', coalesce((SELECT jsonb_agg(s - 'day' ORDER BY s->>'at') FROM jsonb_array_elements(v_extra) s WHERE (s->>'day')::date = g.d), '[]'::jsonb)
    ) ORDER BY g.d)
  INTO v_days FROM generate_series(v_start, v_end, interval '1 day') AS g0(t), LATERAL (SELECT g0.t::date AS d) g;

  -- Subject totals.
  SELECT coalesce(jsonb_agg(jsonb_build_object('subject', x.subject, 'planned', x.planned, 'completed', x.completed,
      'skipped', x.skipped, 'extra', x.extra) ORDER BY x.subject), '[]'::jsonb)
  INTO v_subjects FROM (
    SELECT a.subject, sum(a.planned)::integer AS planned, sum(a.completed)::integer AS completed,
      sum(a.skipped)::integer AS skipped, sum(a.extra)::integer AS extra
    FROM (
      SELECT s->>'subject' AS subject, 1 AS planned, CASE WHEN (s->>'completed')::boolean THEN 1 ELSE 0 END AS completed,
        CASE WHEN (s->>'skipped')::boolean THEN 1 ELSE 0 END AS skipped, 0 AS extra
      FROM jsonb_array_elements(v_steps) s
      UNION ALL
      SELECT s->>'subject', 0, 0, 0, 1 FROM jsonb_array_elements(v_extra) s
    ) a GROUP BY a.subject
  ) x;

  v_totals := jsonb_build_object(
    'planned', jsonb_array_length(v_steps),
    'completed', (SELECT count(*) FROM jsonb_array_elements(v_steps) s WHERE (s->>'completed')::boolean),
    'skipped', (SELECT count(*) FROM jsonb_array_elements(v_steps) s WHERE (s->>'skipped')::boolean),
    'extra', jsonb_array_length(v_extra),
    'cents', coalesce((SELECT sum((c->>'cents')::integer) FROM jsonb_array_elements(v_cents) c), 0));

  -- Skills: replay each skill touched this week through the mastery rule
  -- (skill_step) to find the days it became mastered or slipped back.
  IF has_skills THEN
    FOR sk IN SELECT DISTINCT e.skill_id FROM public.skill_events e
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_start AND v_end ORDER BY 1 LOOP
      v_rec := NULL;
      FOR ev IN SELECT e.school_day, e.correct, e.attempts FROM public.skill_events e
        WHERE e.profile_id = p_profile_id AND e.skill_id = sk.skill_id AND e.school_day <= v_end ORDER BY e.id LOOP
        v_prev := coalesce(v_rec->>'state', 'learning');
        v_rec := public.skill_step(v_rec, sk.skill_id, ev.correct, ev.attempts, ev.school_day);
        IF ev.school_day >= v_start THEN
          IF v_rec->>'state' = 'mastered' AND v_prev <> 'mastered' THEN
            v_mastered := v_mastered || jsonb_build_object('skill_id', sk.skill_id, 'day', ev.school_day);
          ELSIF v_prev = 'mastered' AND v_rec->>'state' <> 'mastered' THEN
            v_slipped := v_slipped || jsonb_build_object('skill_id', sk.skill_id, 'day', ev.school_day);
          END IF;
        END IF;
      END LOOP;
    END LOOP;
    -- Progress rows mastered this week without a matching event history.
    SELECT v_mastered || coalesce(jsonb_agg(jsonb_build_object('skill_id', p.skill_id, 'day', p.mastered_at) ORDER BY p.mastered_at, p.skill_id), '[]'::jsonb)
    INTO v_mastered FROM public.skill_progress p
    WHERE p.profile_id = p_profile_id AND p.state = 'mastered' AND p.mastered_at BETWEEN v_start AND v_end
      AND NOT EXISTS (SELECT FROM jsonb_array_elements(v_mastered) m WHERE m->>'skill_id' = p.skill_id);
    -- Stuck: 8+ questions in the 14 days up to the week's end (or today), under 70 percent first try.
    SELECT coalesce(jsonb_agg(jsonb_build_object('skill_id', x.skill_id, 'correct', x.c, 'attempts', x.a,
        'pct', round(x.c * 100.0 / x.a)::integer, 'state', x.state) ORDER BY x.c * 1.0 / x.a, x.skill_id), '[]'::jsonb)
    INTO v_stuck FROM (
      SELECT e.skill_id, sum(e.correct)::integer AS c, sum(e.attempts)::integer AS a,
        (SELECT p.state FROM public.skill_progress p WHERE p.profile_id = p_profile_id AND p.skill_id = e.skill_id) AS state
      FROM public.skill_events e
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_ref - 13 AND v_ref
      GROUP BY e.skill_id
      HAVING sum(e.attempts) >= 8 AND sum(e.correct) * 100 < 70 * sum(e.attempts)
      ORDER BY sum(e.correct) * 1.0 / sum(e.attempts), e.skill_id LIMIT 6
    ) x;
    SELECT count(DISTINCT e.skill_id)::integer INTO v_practiced FROM public.skill_events e
    WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_start AND v_end;
    v_skills := jsonb_build_object('mastered', v_mastered, 'slipped', v_slipped, 'stuck', v_stuck, 'practiced', v_practiced,
      'mastered_total', (SELECT count(*) FROM public.skill_progress p WHERE p.profile_id = p_profile_id AND p.state = 'mastered'));
  END IF;

  -- Reading: passages read this week; first-try rates on the first sitting of
  -- each passage (a replay already knows the answers); evidence skills apart.
  IF has_reading THEN
    WITH firsts AS (
      SELECT DISTINCT ON (r.lesson_id) r.lesson_id, r.attempt_id FROM public.reading_responses r
      WHERE r.profile_id = p_profile_id ORDER BY r.lesson_id, r.created_at, r.id
    ), wk AS (
      SELECT r.* FROM public.reading_responses r
      WHERE r.profile_id = p_profile_id AND (r.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN v_start AND v_end
    ), graded AS (
      SELECT wk.* FROM wk JOIN firsts f ON f.lesson_id = wk.lesson_id AND f.attempt_id IS NOT DISTINCT FROM wk.attempt_id
      WHERE wk.first_try IS NOT NULL AND coalesce(wk.question_type, '') <> 'short_response'
    )
    SELECT jsonb_build_object('source', 'responses',
      'passages', (SELECT count(DISTINCT wk.lesson_id) FROM wk),
      'first_try', jsonb_build_object('correct', (SELECT count(*) FROM graded WHERE graded.first_try), 'total', (SELECT count(*) FROM graded)),
      'evidence', jsonb_build_object('correct', (SELECT count(*) FROM graded WHERE graded.first_try AND graded.skill IN ('comp.evidence', 'comp.inference')),
        'total', (SELECT count(*) FROM graded WHERE graded.skill IN ('comp.evidence', 'comp.inference'))),
      'by_skill', jsonb_build_object(
        'comp.evidence', jsonb_build_object('correct', (SELECT count(*) FROM graded WHERE graded.first_try AND graded.skill = 'comp.evidence'),
          'total', (SELECT count(*) FROM graded WHERE graded.skill = 'comp.evidence')),
        'comp.inference', jsonb_build_object('correct', (SELECT count(*) FROM graded WHERE graded.first_try AND graded.skill = 'comp.inference'),
          'total', (SELECT count(*) FROM graded WHERE graded.skill = 'comp.inference'))))
    INTO v_reading;
  ELSIF has_skills THEN
    WITH ev AS (
      SELECT e.* FROM public.skill_events e JOIN public.lessons l ON l.id = e.lesson_id
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN v_start AND v_end AND l.lesson_type = 'reading_passage'
    )
    SELECT jsonb_build_object('source', 'skills',
      'passages', (SELECT count(DISTINCT ev.lesson_id) FROM ev),
      'first_try', jsonb_build_object('correct', coalesce((SELECT sum(ev.correct) FROM ev), 0), 'total', coalesce((SELECT sum(ev.attempts) FROM ev), 0)),
      'evidence', jsonb_build_object('correct', coalesce((SELECT sum(ev.correct) FROM ev WHERE ev.skill_id IN ('comp.evidence', 'comp.inference')), 0),
        'total', coalesce((SELECT sum(ev.attempts) FROM ev WHERE ev.skill_id IN ('comp.evidence', 'comp.inference')), 0)),
      'by_skill', jsonb_build_object(
        'comp.evidence', jsonb_build_object('correct', coalesce((SELECT sum(ev.correct) FROM ev WHERE ev.skill_id = 'comp.evidence'), 0),
          'total', coalesce((SELECT sum(ev.attempts) FROM ev WHERE ev.skill_id = 'comp.evidence'), 0)),
        'comp.inference', jsonb_build_object('correct', coalesce((SELECT sum(ev.correct) FROM ev WHERE ev.skill_id = 'comp.inference'), 0),
          'total', coalesce((SELECT sum(ev.attempts) FROM ev WHERE ev.skill_id = 'comp.inference'), 0))))
    INTO v_reading;
  END IF;

  -- Streak: school days in a row, back from the week's last school day (or
  -- today), whose plan was finished (every step done or skipped, at least one
  -- done). Today does not break it while today's plan is still open.
  SELECT array_agg(x.d) INTO v_done FROM (
    SELECT s.school_day AS d FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day <= v_ref AND s.school_day > v_ref - 400
    GROUP BY s.school_day HAVING bool_and(s.completed OR s.skipped) AND bool_or(s.completed)
  ) x;
  v_d := v_ref;
  WHILE extract(isodow FROM v_d) >= 6 LOOP v_d := v_d - 1; END LOOP;
  IF v_d = today AND NOT (v_d = ANY(coalesce(v_done, '{}'))) THEN
    v_d := v_d - 1;
    WHILE extract(isodow FROM v_d) >= 6 LOOP v_d := v_d - 1; END LOOP;
  END IF;
  WHILE v_d = ANY(coalesce(v_done, '{}')) LOOP
    v_streak := v_streak + 1;
    v_d := v_d - 1;
    WHILE extract(isodow FROM v_d) >= 6 LOOP v_d := v_d - 1; END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'profile_id', p_profile_id, 'week_start', v_start, 'week_end', v_end, 'today', today,
    'days', v_days, 'subjects', v_subjects, 'totals', v_totals,
    'skills', v_skills, 'reading', v_reading,
    'streak', jsonb_build_object('days', v_streak, 'through', v_ref),
    'missing', to_jsonb(v_missing));
END $$;

-- Records for an export: one row per finished or skipped plan step, lesson
-- done outside the plan, and writing piece, reading-log entry or science log.
CREATE OR REPLACE FUNCTION public.child_records(p_profile_id uuid, p_from date, p_to date)
RETURNS TABLE (day date, subject text, course text, lesson_title text, kind text, result text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  has_skills boolean := to_regclass('public.skill_events') IS NOT NULL;
  has_work boolean := to_regclass('public.work_items') IS NOT NULL;
  v_results jsonb := '[]'::jsonb;
  v_rows jsonb;
  v_extra jsonb;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'Choose a start date on or before the end date'; END IF;
  IF p_to - p_from > 400 THEN RAISE EXCEPTION 'Choose at most 400 days'; END IF;
  IF has_skills THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'lesson_id', x.lesson_id, 'correct', x.c, 'attempts', x.a, 'at', x.at)), '[]'::jsonb)
    INTO v_results FROM (
      SELECT e.school_day AS d, e.lesson_id, sum(e.correct)::integer AS c, sum(e.attempts)::integer AS a, max(e.created_at) AS at
      FROM public.skill_events e
      WHERE e.profile_id = p_profile_id AND e.school_day BETWEEN p_from AND p_to AND e.lesson_id IS NOT NULL
      GROUP BY 1, 2
    ) x;
  END IF;
  -- Plan steps.
  SELECT coalesce(jsonb_agg(jsonb_build_object('day', s.school_day, 'order', s.slot,
      'subject', public.report_subject(coalesce(s.course_slug, c.slug), s.kind),
      'course', CASE WHEN s.kind = 'offline' THEN coalesce(s.label, 'Off screen') ELSE coalesce(s.course_title, c.title, '') END,
      'lesson_title', coalesce(l.title, s.title, ''),
      'kind', CASE WHEN s.kind = 'offline' THEN 'Off screen' WHEN s.kind = 'review' THEN 'Review' ELSE 'Plan lesson' END,
      'result', CASE WHEN s.skipped THEN 'Skipped'
        ELSE concat_ws(', ',
          (SELECT format('%s of %s right first try', r->>'correct', r->>'attempts') FROM jsonb_array_elements(v_results) r
            WHERE (r->>'day')::date = s.school_day AND (r->>'lesson_id')::uuid = s.lesson_id),
          CASE WHEN NOT EXISTS (SELECT FROM jsonb_array_elements(v_results) r
            WHERE (r->>'day')::date = s.school_day AND (r->>'lesson_id')::uuid = s.lesson_id) THEN 'Done' END,
          CASE WHEN s.cents > 0 THEN format('earned %s cents', s.cents) END) END)), '[]'::jsonb)
  INTO v_rows
  FROM public.child_daily_steps s
  LEFT JOIN public.lessons l ON l.id = s.lesson_id
  LEFT JOIN public.courses c ON c.id = l.course_id
  WHERE s.profile_id = p_profile_id AND s.school_day BETWEEN p_from AND p_to AND (s.completed OR s.skipped);
  -- Lessons outside the plan.
  SELECT coalesce(jsonb_agg(jsonb_build_object('day', (u.completed_at AT TIME ZONE 'America/Chicago')::date, 'lesson_id', u.lesson_id)), '[]'::jsonb)
    || coalesce((SELECT jsonb_agg(jsonb_build_object('day', r->'day', 'lesson_id', r->'lesson_id')) FROM jsonb_array_elements(v_results) r), '[]'::jsonb)
  INTO v_extra
  FROM public.user_progress u
  WHERE u.profile_id = p_profile_id AND u.status = 'completed' AND u.completed_at IS NOT NULL
    AND (u.completed_at AT TIME ZONE 'America/Chicago')::date BETWEEN p_from AND p_to;
  SELECT v_rows || coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'order', 100,
      'subject', public.report_subject(c.slug, NULL), 'course', c.title, 'lesson_title', l.title, 'kind', 'Extra practice',
      'result', coalesce((SELECT format('%s of %s right first try', r->>'correct', r->>'attempts') FROM jsonb_array_elements(v_results) r
        WHERE (r->>'day')::date = x.d AND (r->>'lesson_id')::uuid = x.lesson_id), 'Done'))), '[]'::jsonb)
  INTO v_rows
  FROM (SELECT DISTINCT (e->>'day')::date AS d, (e->>'lesson_id')::uuid AS lesson_id FROM jsonb_array_elements(v_extra) e) x
  JOIN public.lessons l ON l.id = x.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE NOT EXISTS (SELECT FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = x.d AND s.lesson_id = x.lesson_id);
  -- Writing pieces, reading-log entries and science logs (investigation,
  -- setup_investigation_log.sql); short responses belong to their passage.
  IF has_work THEN
    SELECT v_rows || coalesce(jsonb_agg(jsonb_build_object('day', (w.created_at AT TIME ZONE 'America/Chicago')::date, 'order', 200,
        'subject', CASE w.kind WHEN 'writing' THEN 'writing' WHEN 'investigation' THEN 'science' ELSE 'reading' END,
        'course', coalesce(c.title, CASE w.kind WHEN 'writing' THEN 'Writing' WHEN 'investigation' THEN 'Science log' ELSE 'Reading log' END),
        'lesson_title', coalesce(w.title, ''),
        'kind', CASE w.kind WHEN 'writing' THEN 'Writing' WHEN 'investigation' THEN 'Science log' ELSE 'Reading log' END,
        'result', concat_ws(', ', CASE WHEN w.mode = 'paper' THEN 'On paper' END,
          CASE WHEN w.reviewed_at IS NULL THEN 'Waiting for review' ELSE 'Reviewed' END,
          w.sticker, CASE WHEN w.parent_note IS NOT NULL THEN format('note: %s', w.parent_note) END))), '[]'::jsonb)
    INTO v_rows
    FROM public.work_items w
    LEFT JOIN public.lessons l ON l.id = w.lesson_id
    LEFT JOIN public.courses c ON c.id = l.course_id
    WHERE w.profile_id = p_profile_id AND w.kind IN ('writing', 'reading_log', 'investigation')
      AND (w.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN p_from AND p_to;
  END IF;
  RETURN QUERY SELECT (r->>'day')::date, r->>'subject', r->>'course', r->>'lesson_title', r->>'kind', r->>'result'
  FROM jsonb_array_elements(v_rows) r
  ORDER BY (r->>'day')::date, (r->>'order')::integer, r->>'course', r->>'lesson_title';
END $$;

-- Settings ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.child_settings_get(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_extra jsonb := '{}'::jsonb;
  v_any boolean := false;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  SELECT cs.extra, cs.any_order INTO v_extra, v_any FROM public.child_settings cs WHERE cs.profile_id = p_profile_id;
  v_extra := coalesce(v_extra, '{}'::jsonb);
  RETURN jsonb_build_object(
    'timer_visible', CASE WHEN jsonb_typeof(v_extra->'timer_visible') = 'boolean' THEN (v_extra->>'timer_visible')::boolean ELSE false END,
    'daily_minutes_budget', CASE WHEN NOT v_extra ? 'daily_minutes_budget' THEN to_jsonb(60)
      WHEN jsonb_typeof(v_extra->'daily_minutes_budget') = 'number' THEN v_extra->'daily_minutes_budget' ELSE 'null'::jsonb END,
    'any_order', coalesce(v_any, false),
    'grade', CASE WHEN jsonb_typeof(v_extra->'grade') = 'number' THEN v_extra->'grade' ELSE to_jsonb(2) END);
END $$;

-- p_settings: any of the keys above. Unknown keys and bad values raise.
CREATE OR REPLACE FUNCTION public.child_settings_set(p_profile_id uuid, p_settings jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_patch jsonb := '{}'::jsonb;
  v_any boolean;
  v_key text;
  v_val jsonb;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF jsonb_typeof(p_settings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Settings must be an object'; END IF;
  FOR v_key, v_val IN SELECT e.key, e.value FROM jsonb_each(p_settings) e LOOP
    IF v_key = 'timer_visible' THEN
      IF jsonb_typeof(v_val) <> 'boolean' THEN RAISE EXCEPTION 'timer_visible must be true or false'; END IF;
      v_patch := v_patch || jsonb_build_object('timer_visible', v_val);
    ELSIF v_key = 'daily_minutes_budget' THEN
      IF jsonb_typeof(v_val) <> 'null' AND (jsonb_typeof(v_val) <> 'number' OR v_val::text !~ '^[0-9]{1,3}$'
        OR (v_val::text)::integer NOT BETWEEN 10 AND 240) THEN
        RAISE EXCEPTION 'daily_minutes_budget must be 10 to 240 minutes, or none'; END IF;
      v_patch := v_patch || jsonb_build_object('daily_minutes_budget', v_val);
    ELSIF v_key = 'grade' THEN
      IF jsonb_typeof(v_val) <> 'number' OR v_val::text !~ '^[0-9]{1,2}$' OR (v_val::text)::integer > 8 THEN
        RAISE EXCEPTION 'grade must be 0 (kindergarten) to 8'; END IF;
      v_patch := v_patch || jsonb_build_object('grade', v_val);
    ELSIF v_key = 'any_order' THEN
      IF jsonb_typeof(v_val) <> 'boolean' THEN RAISE EXCEPTION 'any_order must be true or false'; END IF;
      v_any := (v_val::text)::boolean;
    ELSE
      RAISE EXCEPTION 'Unknown setting %', v_key;
    END IF;
  END LOOP;
  INSERT INTO public.child_settings AS cs (profile_id, any_order, extra) VALUES (p_profile_id, coalesce(v_any, false), v_patch)
  ON CONFLICT (profile_id) DO UPDATE SET extra = cs.extra || v_patch, any_order = coalesce(v_any, cs.any_order), updated_at = now();
  RETURN public.child_settings_get(p_profile_id);
END $$;

-- Today's app time inputs: the budget and when each plan step was finished.
CREATE OR REPLACE FUNCTION public.child_screen_time_today(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  RETURN jsonb_build_object('day', today,
    'daily_minutes_budget', public.child_settings_get(p_profile_id)->'daily_minutes_budget',
    'completed_at', coalesce((SELECT jsonb_agg(s.completed_at ORDER BY s.completed_at) FROM public.child_daily_steps s
      WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.completed AND s.completed_at IS NOT NULL AND s.kind <> 'offline'), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.report_subject(text, text), public.child_week_report(uuid, date),
  public.child_records(uuid, date, date), public.child_settings_get(uuid), public.child_settings_set(uuid, jsonb),
  public.child_screen_time_today(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.child_week_report(uuid, date), public.child_records(uuid, date, date),
  public.child_settings_get(uuid), public.child_settings_set(uuid, jsonb), public.child_screen_time_today(uuid)
  TO authenticated;
COMMIT;


-- ===================== setup_cog.sql =====================
-- Mind Quest (lesson_type 'cog_practice'): one row per child holding the
-- reasoning engine's progress (per-subtest levels, recent attempts, items
-- seen). The shape is lib/cog/progress.js createProgress(), stored as jsonb.
-- The app reads it to pick levels when a lesson gives none, and writes it
-- after each set. Without this table the lessons still play at level 1.
-- Run in the Supabase SQL Editor after setup_lesson_types.sql. Safe to re-run.

CREATE TABLE IF NOT EXISTS public.cog_progress (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cog_progress ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- RLS: a signed-in parent reads and writes rows only for profiles they own.
ALTER TABLE public.cog_progress ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cog_progress_select_own ON public.cog_progress;
CREATE POLICY cog_progress_select_own ON public.cog_progress FOR SELECT
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS cog_progress_insert_own ON public.cog_progress;
CREATE POLICY cog_progress_insert_own ON public.cog_progress FOR INSERT
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS cog_progress_update_own ON public.cog_progress;
CREATE POLICY cog_progress_update_own ON public.cog_progress FOR UPDATE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS cog_progress_delete_own ON public.cog_progress;
CREATE POLICY cog_progress_delete_own ON public.cog_progress FOR DELETE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- Check.
SELECT count(*) AS rows FROM public.cog_progress;


-- ===================== seed_math_facts_2.sql =====================
-- Second grade math facts: three more Math Facts sets (facts to 20, missing
-- numbers), a Math Strategies course and a Times Tables course. All are
-- math_practice lessons; the content JSONs ship with the app under /content/.
-- Run in the Supabase SQL Editor after seed_math_facts.sql. Safe to re-run.
-- Lessons 1 to 3 of math-facts are not touched (the daily plan uses them).
-- Every set keeps its per-fact stats in the existing math-facts deck, so a
-- fact like 8+5 has one record whichever course asked it. Times and division
-- facts use their own keys (3x4, 12/4), so no new deck is needed.

-- 1. Courses (kids audience).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('math-strategies', 'Math Strategies', 'Fact tricks: plus 0 and 1, doubles, near doubles, make ten, plus 9, plus 10 and fact families. A miss shows the trick.', 'English', 'English', 7, 'kids', 6),
  ('times-tables', 'Times Tables', 'Multiplication and division facts, one table at a time. Type the answer on the keypad.', 'English', 'English', 14, 'kids', 7)
ON CONFLICT (slug) DO NOTHING;
UPDATE public.courses SET lesson_count = 6 WHERE slug = 'math-facts' AND lesson_count < 6;

-- 2. Lessons.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (4, 'Adding to 20', '/content/math-facts/lesson_04.json'),
  (5, 'Subtracting from 20', '/content/math-facts/lesson_05.json'),
  (6, 'Missing Numbers', '/content/math-facts/lesson_06.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-facts'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Plus 0 and Plus 1', '/content/math-strategies/lesson_01.json'),
  (2, 'Doubles', '/content/math-strategies/lesson_02.json'),
  (3, 'Near Doubles', '/content/math-strategies/lesson_03.json'),
  (4, 'Make Ten', '/content/math-strategies/lesson_04.json'),
  (5, 'Plus 9', '/content/math-strategies/lesson_05.json'),
  (6, 'Plus 10', '/content/math-strategies/lesson_06.json'),
  (7, 'Fact Families', '/content/math-strategies/lesson_07.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-strategies'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Times 2', '/content/times-tables/lesson_01.json'),
  (2, 'Times 5', '/content/times-tables/lesson_02.json'),
  (3, 'Times 10', '/content/times-tables/lesson_03.json'),
  (4, 'Mixed 2, 5 and 10', '/content/times-tables/lesson_04.json'),
  (5, 'Times 3', '/content/times-tables/lesson_05.json'),
  (6, 'Times 4', '/content/times-tables/lesson_06.json'),
  (7, 'Times 6', '/content/times-tables/lesson_07.json'),
  (8, 'Times 7', '/content/times-tables/lesson_08.json'),
  (9, 'Times 8', '/content/times-tables/lesson_09.json'),
  (10, 'Times 9', '/content/times-tables/lesson_10.json'),
  (11, 'All Times Tables', '/content/times-tables/lesson_11.json'),
  (12, 'Divide by 2, 5 and 10', '/content/times-tables/lesson_12.json'),
  (13, 'All Division', '/content/times-tables/lesson_13.json'),
  (14, 'Multiply and Divide', '/content/times-tables/lesson_14.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'times-tables'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the two new courses (same shape as seed_math_facts.sql).
--    A parent can untick them on the parent page.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('math-strategies', 'times-tables')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('math-facts', 'math-strategies', 'times-tables')
ORDER BY c.sort_order, l.lesson_number;


-- ===================== seed_math_ideas.sql =====================
-- Math Ideas: 17 kid-theme visual concept lessons (what adding, subtracting,
-- multiplying and dividing mean, with hands-on widgets). Lessons are
-- lesson_type 'visual'; the content's "theme": "kid" switches the player to
-- the full-screen kid look, so no schema change is needed.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/math-ideas. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-ideas', 'Math Ideas', 'See and move what adding, subtracting, multiplying and dividing mean: ten frames, number lines, blocks, arrays and fair shares.', 'English', 'English', 17, 'kids', 9)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/math-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Adding Means', '/content/math-ideas/lesson_01.json'),
  (2, 'Make Ten', '/content/math-ideas/lesson_02.json'),
  (3, 'Adding on a Number Line', '/content/math-ideas/lesson_03.json'),
  (4, 'Adding Tens and Ones', '/content/math-ideas/lesson_04.json'),
  (5, 'Regrouping: Trade Ten Ones for a Ten', '/content/math-ideas/lesson_05.json'),
  (6, 'What Subtracting Means', '/content/math-ideas/lesson_06.json'),
  (7, 'Subtracting on a Number Line', '/content/math-ideas/lesson_07.json'),
  (8, 'Subtracting as Comparing', '/content/math-ideas/lesson_08.json'),
  (9, 'Breaking a Ten to Subtract', '/content/math-ideas/lesson_09.json'),
  (10, 'Fact Families', '/content/math-ideas/lesson_10.json'),
  (11, 'Equal Groups', '/content/math-ideas/lesson_11.json'),
  (12, 'Arrays', '/content/math-ideas/lesson_12.json'),
  (13, 'Skip Counting', '/content/math-ideas/lesson_13.json'),
  (14, 'Multiplying by 2, 5 and 10', '/content/math-ideas/lesson_14.json'),
  (15, 'Sharing Fairly', '/content/math-ideas/lesson_15.json'),
  (16, 'Making Groups', '/content/math-ideas/lesson_16.json'),
  (17, 'Multiplication and Division Are Partners', '/content/math-ideas/lesson_17.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-ideas'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'math-ideas' ORDER BY l.lesson_number;


-- ===================== seed_math_ideas_2.sql =====================
-- Math Ideas, part 2: lessons 18 to 52, the rest of second grade math as
-- hands-on kid lessons (place value to 1,200, even and odd, time, money,
-- measurement and area, geometry, fractions, graphs, word problems).
-- Run in the Supabase SQL Editor AFTER scripts/seed_math_ideas.sql, after the
-- release that ships the new lessons and the strand widgets. Safe to re-run.
-- Re-running seed_math_ideas.sql resets lesson_count to 17; run this one again
-- after it.
BEGIN;

-- 1. Course: make sure it exists and counts every lesson (never lowers it).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-ideas', 'Math Ideas', 'See and move what adding, subtracting, multiplying and dividing mean: ten frames, number lines, blocks, arrays and fair shares.', 'English', 'English', 52, 'kids', 9)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Lessons. Content JSON ships with the app at /content/math-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (18, 'Hundreds, Tens and Ones', '/content/math-ideas/lesson_18.json'),
  (19, 'Expanded Form and Word Form', '/content/math-ideas/lesson_19.json'),
  (20, 'Comparing Numbers', '/content/math-ideas/lesson_20.json'),
  (21, 'Ordering Numbers and the Open Number Line', '/content/math-ideas/lesson_21.json'),
  (22, '10 More, 10 Less, 100 More, 100 Less', '/content/math-ideas/lesson_22.json'),
  (23, 'Numbers Past 1,000', '/content/math-ideas/lesson_23.json'),
  (24, 'Even and Odd', '/content/math-ideas/lesson_24.json'),
  (25, 'Hours and Half Hours', '/content/math-ideas/lesson_25.json'),
  (26, 'Quarter Past and Quarter To', '/content/math-ideas/lesson_26.json'),
  (27, 'Five-Minute Steps', '/content/math-ideas/lesson_27.json'),
  (28, 'Time to the Minute', '/content/math-ideas/lesson_28.json'),
  (29, 'A.M. and P.M.', '/content/math-ideas/lesson_29.json'),
  (30, 'The Coins', '/content/math-ideas/lesson_30.json'),
  (31, 'Counting Mixed Coins', '/content/math-ideas/lesson_31.json'),
  (32, 'Making an Amount Different Ways', '/content/math-ideas/lesson_32.json'),
  (33, 'Cents, Dollars and the Decimal Point', '/content/math-ideas/lesson_33.json'),
  (34, 'One Dollar', '/content/math-ideas/lesson_34.json'),
  (35, 'Inches and Feet', '/content/math-ideas/lesson_35.json'),
  (36, 'Centimeters and Meters', '/content/math-ideas/lesson_36.json'),
  (37, 'Estimating Length', '/content/math-ideas/lesson_37.json'),
  (38, 'Bigger Units, Fewer Units', '/content/math-ideas/lesson_38.json'),
  (39, 'Area with Square Tiles', '/content/math-ideas/lesson_39.json'),
  (40, 'Sides and Vertices', '/content/math-ideas/lesson_40.json'),
  (41, 'Naming Polygons', '/content/math-ideas/lesson_41.json'),
  (42, 'Solid Shapes', '/content/math-ideas/lesson_42.json'),
  (43, 'Putting Shapes Together and Taking Them Apart', '/content/math-ideas/lesson_43.json'),
  (44, 'Equal Parts', '/content/math-ideas/lesson_44.json'),
  (45, 'Halves, Fourths and Eighths', '/content/math-ideas/lesson_45.json'),
  (46, 'More Parts, Smaller Parts', '/content/math-ideas/lesson_46.json'),
  (47, 'Counting Past One Whole', '/content/math-ideas/lesson_47.json'),
  (48, 'Reading a Pictograph', '/content/math-ideas/lesson_48.json'),
  (49, 'Reading a Bar Graph', '/content/math-ideas/lesson_49.json'),
  (50, 'Making a Graph', '/content/math-ideas/lesson_50.json'),
  (51, 'Word Problems: Draw It', '/content/math-ideas/lesson_51.json'),
  (52, 'Two-Step Problems', '/content/math-ideas/lesson_52.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Every child on a daily plan already has the course from seed_math_ideas.sql; this keeps
-- it true for children added since.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-ideas'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug = 'math-ideas' GROUP BY c.lesson_count;


-- ===================== seed_math_practice.sql =====================
-- Math Practice course: generated practice sets beyond single facts
-- (lesson type skill_practice: place value, two-digit add and subtract, word
-- problems, time, money, measuring, graphs, fractions, shapes). Each lesson
-- names a skill and level; the problems come from src/lib/mathgen.
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows the skill_practice lesson type) and after the release that ships
-- /content/math-practice. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-practice', 'Math Practice', 'Short sets of second grade math: place value, adding and subtracting big numbers, story problems, time, money, measuring, graphs, fractions and shapes.', 'English', 'English', 50, 'kids', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Practice sets. Content JSON ships with the app at /content/math-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'skill_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Tens and Ones Blocks', '/content/math-practice/lesson_01.json'),
  (2, 'Hundreds Blocks', '/content/math-practice/lesson_02.json'),
  (3, 'Greater or Less', '/content/math-practice/lesson_03.json'),
  (4, 'Number Line Jumps', '/content/math-practice/lesson_04.json'),
  (5, 'Add Without Trading', '/content/math-practice/lesson_05.json'),
  (6, 'Add Two Big Numbers', '/content/math-practice/lesson_06.json'),
  (7, 'Take Away Without Trading', '/content/math-practice/lesson_07.json'),
  (8, 'Subtract Two Big Numbers', '/content/math-practice/lesson_08.json'),
  (9, 'Even or Odd Pairs', '/content/math-practice/lesson_09.json'),
  (10, 'Skip Count by 2s and 10s', '/content/math-practice/lesson_10.json'),
  (11, 'Make a New Ten', '/content/math-practice/lesson_11.json'),
  (12, 'Add and Regroup', '/content/math-practice/lesson_12.json'),
  (13, 'Number Words', '/content/math-practice/lesson_13.json'),
  (14, 'Compare Big Numbers', '/content/math-practice/lesson_14.json'),
  (15, '10 More, 10 Less', '/content/math-practice/lesson_15.json'),
  (16, 'Trade a Ten', '/content/math-practice/lesson_16.json'),
  (17, 'Subtract and Regroup', '/content/math-practice/lesson_17.json'),
  (18, 'Find the Missing Number', '/content/math-practice/lesson_18.json'),
  (19, 'Story Problems', '/content/math-practice/lesson_19.json'),
  (20, 'Review: Add, Subtract, Compare', '/content/math-practice/lesson_20.json'),
  (21, 'Count Coins', '/content/math-practice/lesson_21.json'),
  (22, 'Coins with Quarters', '/content/math-practice/lesson_22.json'),
  (23, 'Hour and Half Hour', '/content/math-practice/lesson_23.json'),
  (24, 'Quarter Hours', '/content/math-practice/lesson_24.json'),
  (25, 'Put Numbers in Order', '/content/math-practice/lesson_25.json'),
  (26, 'Number Line by Ones', '/content/math-practice/lesson_26.json'),
  (27, 'More Story Problems', '/content/math-practice/lesson_27.json'),
  (28, 'Missing Numbers Any Place', '/content/math-practice/lesson_28.json'),
  (29, 'Skip Count by 5s', '/content/math-practice/lesson_29.json'),
  (30, 'Picture Graphs', '/content/math-practice/lesson_30.json'),
  (31, 'Bar Graphs', '/content/math-practice/lesson_31.json'),
  (32, 'Measure in Inches', '/content/math-practice/lesson_32.json'),
  (33, 'Measure in Centimeters', '/content/math-practice/lesson_33.json'),
  (34, 'Halves and Fourths', '/content/math-practice/lesson_34.json'),
  (35, 'Find the Fraction', '/content/math-practice/lesson_35.json'),
  (36, 'Count the Sides', '/content/math-practice/lesson_36.json'),
  (37, 'Sides and Vertices', '/content/math-practice/lesson_37.json'),
  (38, 'Equal Groups', '/content/math-practice/lesson_38.json'),
  (39, 'Sharing Equally', '/content/math-practice/lesson_39.json'),
  (40, 'Review: Money, Time, Graphs', '/content/math-practice/lesson_40.json'),
  (41, 'Add Past 100', '/content/math-practice/lesson_41.json'),
  (42, 'Subtract from Hundreds', '/content/math-practice/lesson_42.json'),
  (43, '100 More, 100 Less', '/content/math-practice/lesson_43.json'),
  (44, 'Time to 5 Minutes', '/content/math-practice/lesson_44.json'),
  (45, 'Count to a Dollar', '/content/math-practice/lesson_45.json'),
  (46, 'Two-Step Story Problems', '/content/math-practice/lesson_46.json'),
  (47, 'Solids and Shapes', '/content/math-practice/lesson_47.json'),
  (48, 'Fractions of a Whole', '/content/math-practice/lesson_48.json'),
  (49, 'Review: Big Mix', '/content/math-practice/lesson_49.json'),
  (50, 'Challenge: Big Numbers to 1,200', '/content/math-practice/lesson_50.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-practice'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-practice'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'math-practice' ORDER BY l.lesson_number;


-- ===================== seed_math_practice_2.sql =====================
-- Math Practice, part 2: lessons 51 to 85. New generated practice for the
-- second grade skills that had none (cents and dollars notation, adding three
-- or four numbers, estimating length, area with squares, solid shapes,
-- building and cutting shapes, comparing fractions, and money smarts:
-- earning, saving, deposits, borrowing, producers), then one cumulative
-- review per six-week block and a spiral review per strand.
-- Run in the Supabase SQL Editor AFTER scripts/seed_math_practice.sql, after
-- the release that ships the new generators and /content/math-practice
-- lessons 51 to 85. Safe to re-run. Re-running seed_math_practice.sql does
-- not touch lesson_count (it never updates an existing course row).
BEGIN;

-- 1. Course: make sure it exists and counts every lesson (never lowers it).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-practice', 'Math Practice', 'Short sets of second grade math: place value, adding and subtracting big numbers, story problems, time, money, measuring, graphs, fractions and shapes.', 'English', 'English', 85, 'kids', 6)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Practice sets. Content JSON ships with the app at /content/math-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'skill_practice', v.url
FROM public.courses c
JOIN (VALUES
  (51, 'Cents Sign', '/content/math-practice/lesson_51.json'),
  (52, 'Dollar Sign and Decimal Point', '/content/math-practice/lesson_52.json'),
  (53, 'Dollars to Cents', '/content/math-practice/lesson_53.json'),
  (54, 'Add Three Numbers', '/content/math-practice/lesson_54.json'),
  (55, 'Three Numbers with Regrouping', '/content/math-practice/lesson_55.json'),
  (56, 'Add Four Numbers', '/content/math-practice/lesson_56.json'),
  (57, 'Guess the Length', '/content/math-practice/lesson_57.json'),
  (58, 'About How Long?', '/content/math-practice/lesson_58.json'),
  (59, 'Pick the Right Unit', '/content/math-practice/lesson_59.json'),
  (60, 'Cover with Squares', '/content/math-practice/lesson_60.json'),
  (61, 'Bigger Rectangles', '/content/math-practice/lesson_61.json'),
  (62, 'Rows of Squares', '/content/math-practice/lesson_62.json'),
  (63, 'Roll or Slide', '/content/math-practice/lesson_63.json'),
  (64, 'Solids All Around', '/content/math-practice/lesson_64.json'),
  (65, 'Faces, Edges, Vertices', '/content/math-practice/lesson_65.json'),
  (66, 'Shapes Inside Shapes', '/content/math-practice/lesson_66.json'),
  (67, 'Put Shapes Together', '/content/math-practice/lesson_67.json'),
  (68, 'Cut Shapes Apart', '/content/math-practice/lesson_68.json'),
  (69, 'Bigger Parts, Smaller Parts', '/content/math-practice/lesson_69.json'),
  (70, 'Which Part Is Bigger?', '/content/math-practice/lesson_70.json'),
  (71, 'Equal Parts or Not', '/content/math-practice/lesson_71.json'),
  (72, 'Money Smart: Earn, Save, Bank', '/content/math-practice/lesson_72.json'),
  (73, 'Money Smart: Count the Dollars', '/content/math-practice/lesson_73.json'),
  (74, 'Money Smart: Plan Ahead', '/content/math-practice/lesson_74.json'),
  (75, 'Review: Weeks 1 to 6', '/content/math-practice/lesson_75.json'),
  (76, 'Review: Weeks 7 to 12', '/content/math-practice/lesson_76.json'),
  (77, 'Review: Weeks 13 to 18', '/content/math-practice/lesson_77.json'),
  (78, 'Spiral: Place Value', '/content/math-practice/lesson_78.json'),
  (79, 'Spiral: Add and Subtract', '/content/math-practice/lesson_79.json'),
  (80, 'Spiral: Story Problems', '/content/math-practice/lesson_80.json'),
  (81, 'Spiral: Groups and Patterns', '/content/math-practice/lesson_81.json'),
  (82, 'Spiral: Time and Money', '/content/math-practice/lesson_82.json'),
  (83, 'Spiral: Measuring', '/content/math-practice/lesson_83.json'),
  (84, 'Spiral: Shapes', '/content/math-practice/lesson_84.json'),
  (85, 'Spiral: Fractions and Graphs', '/content/math-practice/lesson_85.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Every child on a daily plan already has the course from seed_math_practice.sql; this keeps
-- it true for children added since.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-practice'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug = 'math-practice' GROUP BY c.lesson_count;


-- ===================== seed_reading.sql =====================
-- Reading course: ten second grade passages (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 10, 'kids', 4)
ON CONFLICT (slug) DO NOTHING;

-- 2. Ten passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Pancake Surprise', '/content/reading-2/lesson_01.json'),
  (2, 'Armadillos: Little Armored Ones', '/content/reading-2/lesson_02.json'),
  (3, 'The Lion and the Mouse', '/content/reading-2/lesson_03.json'),
  (4, 'The Blanket Fort', '/content/reading-2/lesson_04.json'),
  (5, 'Where Does Rain Come From?', '/content/reading-2/lesson_05.json'),
  (6, 'Snow in Texas', '/content/reading-2/lesson_06.json'),
  (7, 'How to Plant a Bean Seed', '/content/reading-2/lesson_07.json'),
  (8, 'Stone Soup', '/content/reading-2/lesson_08.json'),
  (9, 'How a Bike Moves', '/content/reading-2/lesson_09.json'),
  (10, 'The Wiggly Tooth', '/content/reading-2/lesson_10.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' ORDER BY l.lesson_number;


-- ===================== seed_reading_2.sql =====================
-- Reading course, batch 2: passages 11 to 30 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_11.json to lesson_30.json. Safe to re-run, and
-- safe to run before or after scripts/seed_reading.sql.

-- 1. Course row (same as seed_reading.sql), then make sure lesson_count
--    covers this batch. GREATEST keeps a higher count from a later batch.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 30, 'kids', 4)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.courses SET lesson_count = GREATEST(COALESCE(lesson_count, 0), 30)
WHERE slug = 'reading-2';

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (11, 'The Birdhouse', '/content/reading-2/lesson_11.json'),
  (12, 'What Is Matter?', '/content/reading-2/lesson_12.json'),
  (13, 'The Ice Pop', '/content/reading-2/lesson_13.json'),
  (14, 'The Ant and the Grasshopper', '/content/reading-2/lesson_14.json'),
  (15, 'Solids, Liquids, and a Hot Day', '/content/reading-2/lesson_15.json'),
  (16, 'Camping in the Backyard', '/content/reading-2/lesson_16.json'),
  (17, 'How to Make a Map of Your Room', '/content/reading-2/lesson_17.json'),
  (18, 'Seven Continents, Five Oceans', '/content/reading-2/lesson_18.json'),
  (19, 'The Giant Turnip', '/content/reading-2/lesson_19.json'),
  (20, 'Pushes and Pulls', '/content/reading-2/lesson_20.json'),
  (21, 'The Cardboard Robot', '/content/reading-2/lesson_21.json'),
  (22, 'Something Had to Shake', '/content/reading-2/lesson_22.json'),
  (23, 'Why Can You Hear a Drum?', '/content/reading-2/lesson_23.json'),
  (24, 'The Messy Park', '/content/reading-2/lesson_24.json'),
  (25, 'Ollie at Bat', '/content/reading-2/lesson_25.json'),
  (26, 'Every Kid Needs a Library Card', '/content/reading-2/lesson_26.json'),
  (27, 'The Wind and the Sun', '/content/reading-2/lesson_27.json'),
  (28, 'Mayor, Governor, and President', '/content/reading-2/lesson_28.json'),
  (29, 'A Letter from Austin', '/content/reading-2/lesson_29.json'),
  (30, 'The Night of Shooting Stars', '/content/reading-2/lesson_30.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same as seed_reading.sql; a no-op if done).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.lesson_count, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 11 AND 30 ORDER BY l.lesson_number;


-- ===================== seed_reading_3.sql =====================
-- Reading course, batch 3: passages 31 to 50 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_31.json to lesson_50.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 50, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 50);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (31, 'The Crow and the Pitcher', '/content/reading-2/lesson_31.json'),
  (32, 'The Sun, the Moon, and the Stars', '/content/reading-2/lesson_32.json'),
  (33, 'The Stomp Rocket', '/content/reading-2/lesson_33.json'),
  (34, 'Why the Sun and the Moon Live in the Sky', '/content/reading-2/lesson_34.json'),
  (35, 'Rocks All Around', '/content/reading-2/lesson_35.json'),
  (36, 'How to Make a Rain Gauge', '/content/reading-2/lesson_36.json'),
  (37, 'Pecos Bill Rides a Tornado', '/content/reading-2/lesson_37.json'),
  (38, 'Hurricanes and Tornadoes', '/content/reading-2/lesson_38.json'),
  (39, 'Campfire Stars', '/content/reading-2/lesson_39.json'),
  (40, 'The Raccoon Who Came to Camp', '/content/reading-2/lesson_40.json'),
  (41, 'Anansi and the Pot of Wisdom', '/content/reading-2/lesson_41.json'),
  (42, 'The Case of the Missing Cookies', '/content/reading-2/lesson_42.json'),
  (43, 'Nana June''s Timeline', '/content/reading-2/lesson_43.json'),
  (44, 'A Birthday for Texas', '/content/reading-2/lesson_44.json'),
  (45, 'George Washington Carver, the Plant Doctor', '/content/reading-2/lesson_45.json'),
  (46, 'Gifts from the Earth', '/content/reading-2/lesson_46.json'),
  (47, 'Bats Make Great Neighbors', '/content/reading-2/lesson_47.json'),
  (48, 'The Roly-Poly', '/content/reading-2/lesson_48.json'),
  (49, 'Who Eats What? Food Chains', '/content/reading-2/lesson_49.json'),
  (50, 'Built for the Desert', '/content/reading-2/lesson_50.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 31 AND 50
ORDER BY l.lesson_number;


-- ===================== seed_reading_4.sql =====================
-- Reading course, batch 4: passages 51 to 70 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_51.json to lesson_70.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 70, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 70);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (51, 'The Saving Jar, Part 1', '/content/reading-2/lesson_51.json'),
  (52, 'The Saving Jar, Part 2', '/content/reading-2/lesson_52.json'),
  (53, 'Beaks, Feet, and Tails', '/content/reading-2/lesson_53.json'),
  (54, 'The Elves and the Shoemaker', '/content/reading-2/lesson_54.json'),
  (55, 'What the Barn Owl Has', '/content/reading-2/lesson_55.json'),
  (56, 'Telling Time, Then and Now', '/content/reading-2/lesson_56.json'),
  (57, 'The Pizza Timer', '/content/reading-2/lesson_57.json'),
  (58, 'Coins in Your Pocket', '/content/reading-2/lesson_58.json'),
  (59, 'Three Tacos, Four Cousins', '/content/reading-2/lesson_59.json'),
  (60, 'How to Measure a Room with Your Feet', '/content/reading-2/lesson_60.json'),
  (61, 'Who Made My Breakfast?', '/content/reading-2/lesson_61.json'),
  (62, 'The Town Mouse and the Country Mouse', '/content/reading-2/lesson_62.json'),
  (63, 'Mutton Busting', '/content/reading-2/lesson_63.json'),
  (64, 'Let Kids Help Cook Dinner', '/content/reading-2/lesson_64.json'),
  (65, 'Shapes That Hold Up Buildings', '/content/reading-2/lesson_65.json'),
  (66, 'Saturday at the Farmers Market', '/content/reading-2/lesson_66.json'),
  (67, 'Bessie Coleman Takes to the Sky', '/content/reading-2/lesson_67.json'),
  (68, 'A Food Chain in the Gulf', '/content/reading-2/lesson_68.json'),
  (69, 'The Lizard in the Laundry', '/content/reading-2/lesson_69.json'),
  (70, 'Rabbit and Coyote at the Pond', '/content/reading-2/lesson_70.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Lesson 31 was rewritten: it repeated the fable in lesson 27 and is now
--    "The Crow and the Pitcher" (same file, /content/reading-2/lesson_31.json).
--    A database seeded with the old title gets the new one here.
UPDATE public.lessons l SET title = 'The Crow and the Pitcher'
FROM public.courses c
WHERE c.id = l.course_id AND c.slug = 'reading-2' AND l.lesson_number = 31
  AND l.title IS DISTINCT FROM 'The Crow and the Pitcher';

-- 4. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND (l.lesson_number = 31 OR l.lesson_number BETWEEN 51 AND 70)
ORDER BY l.lesson_number;


-- ===================== seed_reading_5.sql =====================
-- Reading course, batch 5: passages 71 to 90 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_71.json to lesson_90.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 90, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 90);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (71, 'Eight Fair Slices', '/content/reading-2/lesson_71.json'),
  (72, 'From Egg to Butterfly', '/content/reading-2/lesson_72.json'),
  (73, 'The Tortoise and the Hare', '/content/reading-2/lesson_73.json'),
  (74, 'Frogs: An Article and a Poem', '/content/reading-2/lesson_74.json'),
  (75, 'How to Do a Research Project', '/content/reading-2/lesson_75.json'),
  (76, 'The Puppy Name Vote', '/content/reading-2/lesson_76.json'),
  (77, 'Four Seasons on Our Street', '/content/reading-2/lesson_77.json'),
  (78, 'Why Do We Have Seasons?', '/content/reading-2/lesson_78.json'),
  (79, 'The Boy Who Cried Wolf', '/content/reading-2/lesson_79.json'),
  (80, 'Mae Jemison, Doctor in Space', '/content/reading-2/lesson_80.json'),
  (81, 'Inventors Solve Problems', '/content/reading-2/lesson_81.json'),
  (82, 'The One That Got Away', '/content/reading-2/lesson_82.json'),
  (83, 'Symbols of Texas', '/content/reading-2/lesson_83.json'),
  (84, 'Our Town Needs a Bike Path', '/content/reading-2/lesson_84.json'),
  (85, 'Helpers Who Keep a City Running', '/content/reading-2/lesson_85.json'),
  (86, 'The Sock-Finder 3000', '/content/reading-2/lesson_86.json'),
  (87, 'Dogs or Cats? Two Opinions', '/content/reading-2/lesson_87.json'),
  (88, 'Why the Bear Has a Short Tail', '/content/reading-2/lesson_88.json'),
  (89, 'The Sunflower''s Year', '/content/reading-2/lesson_89.json'),
  (90, 'The Last Day of Second Grade', '/content/reading-2/lesson_90.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 71 AND 90
ORDER BY l.lesson_number;


-- ===================== seed_reading_6.sql =====================
-- Reading course, batch 6: passages 91 to 120 (reading_passage lessons).
-- A top level past the 90-passage semester: 250 to 360 words, about 580L to
-- 700L. Targets setting, predicting and point of view, and every passage has
-- an "It does not say" question whose tempting answer is a made-up fact.
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_91.json to lesson_120.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 120, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 120);

-- 2. Thirty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (91, 'The Night the Lights Went Out', '/content/reading-2/lesson_91.json'),
  (92, 'Caves Under Texas', '/content/reading-2/lesson_92.json'),
  (93, 'The Fox and the Grapes', '/content/reading-2/lesson_93.json'),
  (94, 'Thunder on the Porch', '/content/reading-2/lesson_94.json'),
  (95, 'The Garden Thief', '/content/reading-2/lesson_95.json'),
  (96, 'How Seeds Travel', '/content/reading-2/lesson_96.json'),
  (97, 'The Lemonade Stand', '/content/reading-2/lesson_97.json'),
  (98, 'The New Kid From Monterrey', '/content/reading-2/lesson_98.json'),
  (99, 'Mary Anning, Fossil Hunter', '/content/reading-2/lesson_99.json'),
  (100, 'How to Make a Sundial', '/content/reading-2/lesson_100.json'),
  (101, 'The Mitten', '/content/reading-2/lesson_101.json'),
  (102, 'Prairie Dog Towns', '/content/reading-2/lesson_102.json'),
  (103, 'Tamales With Tía Rosa', '/content/reading-2/lesson_103.json'),
  (104, 'Our School Needs a Garden', '/content/reading-2/lesson_104.json'),
  (105, 'Fireflies: A Poem and an Article', '/content/reading-2/lesson_105.json'),
  (106, 'Lost at the State Fair', '/content/reading-2/lesson_106.json'),
  (107, 'Why Leaves Change Color', '/content/reading-2/lesson_107.json'),
  (108, 'The Cardinal at the Feeder', '/content/reading-2/lesson_108.json'),
  (109, 'The Milkmaid and Her Pail', '/content/reading-2/lesson_109.json'),
  (110, 'Peanut Goes Missing', '/content/reading-2/lesson_110.json'),
  (111, 'Wind Power on the Plains', '/content/reading-2/lesson_111.json'),
  (112, 'A Letter From Big Bend', '/content/reading-2/lesson_112.json'),
  (113, 'The Pumpkin Contest', '/content/reading-2/lesson_113.json'),
  (114, 'The Week I Lost My Voice', '/content/reading-2/lesson_114.json'),
  (115, 'Sea Turtles on Padre Island', '/content/reading-2/lesson_115.json'),
  (116, 'The Clever Rabbit and the Lion', '/content/reading-2/lesson_116.json'),
  (117, 'One Snow Day, Two Stories', '/content/reading-2/lesson_117.json'),
  (118, 'The Swimming Hole', '/content/reading-2/lesson_118.json'),
  (119, 'How Bees Make Honey', '/content/reading-2/lesson_119.json'),
  (120, 'The Birthday Clue Hunt', '/content/reading-2/lesson_120.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 91 AND 120
ORDER BY l.lesson_number;


-- ===================== seed_reading_skills.sql =====================
-- Reading Detective (reading-skills): 13 short kid-theme visual lessons that
-- TEACH the comprehension moves the reading-2 passages practice: the text
-- says versus I think, proof sentences, question words, right there versus
-- think and search, main idea, order words, feelings from clues, figuring it
-- out versus making it up, setting, predicting, who is telling, word clues
-- and text features. Built for a reader who sometimes imagines facts instead
-- of finding them. No read-aloud: no step carries "say".
-- Lessons are lesson_type 'visual'; the content's "theme": "kid" switches the
-- player to the full-screen kid look, so no schema change is needed.
-- Run in the Supabase SQL Editor after setup_lesson_types.sql (it defines
-- is_planned_child) and after the release that ships /content/reading-skills.
-- Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned). The slug
--    starts with "reading", so reports file it under Reading.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-skills', 'Reading Detective', 'Short lessons on how good readers find proof: what the text says versus what I think, proof sentences, question words, clues for feelings and setting, predictions, who is telling, word clues and text features.', 'English', 'English', 13, 'kids', 5)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/reading-skills/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Text Says, or I Think?', '/content/reading-skills/lesson_01.json'),
  (2, 'Find the Proof Sentence', '/content/reading-skills/lesson_02.json'),
  (3, 'Question Words', '/content/reading-skills/lesson_03.json'),
  (4, 'Right There or Think and Search', '/content/reading-skills/lesson_04.json'),
  (5, 'Main Idea and Details', '/content/reading-skills/lesson_05.json'),
  (6, 'First, Next, Then, Last', '/content/reading-skills/lesson_06.json'),
  (7, 'Feelings From Clues', '/content/reading-skills/lesson_07.json'),
  (8, 'Figure It Out, Don''t Make It Up', '/content/reading-skills/lesson_08.json'),
  (9, 'Where and When: Setting', '/content/reading-skills/lesson_09.json'),
  (10, 'Predict, Then Check', '/content/reading-skills/lesson_10.json'),
  (11, 'Who Is Telling?', '/content/reading-skills/lesson_11.json'),
  (12, 'Word Clues', '/content/reading-skills/lesson_12.json'),
  (13, 'Text Features', '/content/reading-skills/lesson_13.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-skills'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_science.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-skills'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-skills' ORDER BY l.lesson_number;


-- ===================== seed_word_work.sql =====================
-- Word Work course: 18 weeks of spelling, phonics and vocabulary, two
-- word_work lessons a week (odd numbers teach the pattern, even numbers are
-- the spelling check plus vocabulary). Run in the Supabase SQL Editor AFTER
-- scripts/setup_lesson_types.sql (which already allows 'word_work') and after
-- the release that ships /content/word-work-2. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('word-work-2', 'Word Work', 'Spelling, phonics and word meanings. Sort, build and spell the pattern of the week.', 'English', 'English', 36, 'kids', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Thirty-six lessons. Content JSON ships with the app at /content/word-work-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'word_work', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Vowel teams: ai and ay', '/content/word-work-2/lesson_01.json'),
  (2, 'Spelling check: ai and ay', '/content/word-work-2/lesson_02.json'),
  (3, 'Vowel teams: ee, ea and oa', '/content/word-work-2/lesson_03.json'),
  (4, 'Spelling check: ee, ea and oa', '/content/word-work-2/lesson_04.json'),
  (5, 'Bossy r: ar and or', '/content/word-work-2/lesson_05.json'),
  (6, 'Spelling check: ar and or', '/content/word-work-2/lesson_06.json'),
  (7, 'Bossy r: er, ir and ur', '/content/word-work-2/lesson_07.json'),
  (8, 'Spelling check: er, ir and ur', '/content/word-work-2/lesson_08.json'),
  (9, 'Silent e makes the vowel say its name', '/content/word-work-2/lesson_09.json'),
  (10, 'Spelling check: silent e', '/content/word-work-2/lesson_10.json'),
  (11, 'Syllables: closed, open and -le', '/content/word-work-2/lesson_11.json'),
  (12, 'Spelling check: syllables: closed, open and -le', '/content/word-work-2/lesson_12.json'),
  (13, 'Compound words: two words in one', '/content/word-work-2/lesson_13.json'),
  (14, 'Spelling check: compound words', '/content/word-work-2/lesson_14.json'),
  (15, 'Contractions: two words made short', '/content/word-work-2/lesson_15.json'),
  (16, 'Spelling check: contractions', '/content/word-work-2/lesson_16.json'),
  (17, 'Prefixes: un-, re- and dis-', '/content/word-work-2/lesson_17.json'),
  (18, 'Spelling check: prefixes un-, re- and dis-', '/content/word-work-2/lesson_18.json'),
  (19, 'Endings: -s, -es, -ed, -ing, -er and -est', '/content/word-work-2/lesson_19.json'),
  (20, 'Spelling check: endings -s, -es, -ed, -ing, -er, -est', '/content/word-work-2/lesson_20.json'),
  (21, 'Synonyms and antonyms', '/content/word-work-2/lesson_21.json'),
  (22, 'Spelling check: synonyms and antonyms', '/content/word-work-2/lesson_22.json'),
  (23, 'Opposites and word clues', '/content/word-work-2/lesson_23.json'),
  (24, 'Spelling check: more synonyms, antonyms and context clues', '/content/word-work-2/lesson_24.json'),
  (25, 'Clap the syllables', '/content/word-work-2/lesson_25.json'),
  (26, 'Spelling check: two-syllable words', '/content/word-work-2/lesson_26.json'),
  (27, 'Two syllables: -le and -y endings', '/content/word-work-2/lesson_27.json'),
  (28, 'Spelling check: words that end in -le and -y', '/content/word-work-2/lesson_28.json'),
  (29, 'Homographs: same spelling, different meaning', '/content/word-work-2/lesson_29.json'),
  (30, 'Spelling check: homographs', '/content/word-work-2/lesson_30.json'),
  (31, 'More homographs, and idioms', '/content/word-work-2/lesson_31.json'),
  (32, 'Spelling check: homographs and idioms', '/content/word-work-2/lesson_32.json'),
  (33, 'Review: vowel teams, bossy r and silent e', '/content/word-work-2/lesson_33.json'),
  (34, 'Spelling check: review: vowel teams, bossy r, silent e', '/content/word-work-2/lesson_34.json'),
  (35, 'Review: word parts and long words', '/content/word-work-2/lesson_35.json'),
  (36, 'Spelling check: review: word parts and long words', '/content/word-work-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'word-work-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Deck that holds per-child spelling stats in flashcard_progress
--    (card_key = the word; missed words come up more often).
INSERT INTO public.flashcard_decks (slug, title, description, category, card_count, sort_order)
VALUES ('spelling-2', 'Spelling (grade 2)', 'Word Work spelling words: weekly pattern words and high-frequency words', 'spelling', 180, 1)
ON CONFLICT (slug) DO NOTHING;

-- 4. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'word-work-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'word-work-2' ORDER BY l.lesson_number;


-- ===================== seed_grammar_writing.sql =====================
-- Grammar and Writing courses for second grade (plan section 7.6).
-- Grammar: 18 quiz_game rounds (fix the sentence, sort the words, choose the
-- word, sentence or not, build the sentence). Writing: 36 writing_prompt
-- lessons, two a week for 18 weeks; finished pieces land in the parent review
-- queue (scripts/setup_review.sql).
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows writing_prompt), scripts/setup_review.sql, and after the release that
-- ships /content/grammar-2 and /content/writing-2. Safe to re-run.

-- 1. Course rows (kids audience so they are hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('grammar-2', 'Grammar', 'Short rounds about sentences, capitals, end marks, nouns, verbs and more. Fix it, sort it, pick the word.', 'English', 'English', 18, 'kids', 6),
  ('writing-2', 'Writing', 'Two writing prompts a week: stories, facts, letters, poems. Plan it, write it on paper or type it, then check it.', 'English', 'English', 36, 'kids', 7)
ON CONFLICT (slug) DO NOTHING;

-- 2. Grammar rounds. Content JSON ships with the app at /content/grammar-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Complete Sentences', '/content/grammar-2/lesson_01.json'),
  (2, 'Nouns and Capitals', '/content/grammar-2/lesson_02.json'),
  (3, 'Names, Days and Months', '/content/grammar-2/lesson_03.json'),
  (4, 'Verbs: Now and Before', '/content/grammar-2/lesson_04.json'),
  (5, 'Verbs: Past, Present, Future', '/content/grammar-2/lesson_05.json'),
  (6, 'Verbs That Match', '/content/grammar-2/lesson_06.json'),
  (7, 'End Marks', '/content/grammar-2/lesson_07.json'),
  (8, 'Apostrophes in Contractions', '/content/grammar-2/lesson_08.json'),
  (9, 'Adjectives', '/content/grammar-2/lesson_09.json'),
  (10, 'Adverbs', '/content/grammar-2/lesson_10.json'),
  (11, 'Pronouns', '/content/grammar-2/lesson_11.json'),
  (12, 'Prepositions', '/content/grammar-2/lesson_12.json'),
  (13, 'Conjunctions', '/content/grammar-2/lesson_13.json'),
  (14, 'Commas in a List', '/content/grammar-2/lesson_14.json'),
  (15, 'Commas in Dates and Letters', '/content/grammar-2/lesson_15.json'),
  (16, 'Plural Nouns', '/content/grammar-2/lesson_16.json'),
  (17, 'Grammar Review 1', '/content/grammar-2/lesson_17.json'),
  (18, 'Grammar Review 2', '/content/grammar-2/lesson_18.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Writing prompts. Content JSON ships with the app at /content/writing-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'writing_prompt', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Day My Shoes Could Talk', '/content/writing-2/lesson_01.json'),
  (2, 'A Dinosaur in the Backyard', '/content/writing-2/lesson_02.json'),
  (3, 'The Runaway Soccer Ball', '/content/writing-2/lesson_03.json'),
  (4, 'The Best Blanket Fort', '/content/writing-2/lesson_04.json'),
  (5, 'My Best Day Ever', '/content/writing-2/lesson_05.json'),
  (6, 'If My Dog Could Drive', '/content/writing-2/lesson_06.json'),
  (7, 'Retell a Favorite Story', '/content/writing-2/lesson_07.json'),
  (8, 'The Robot Who Made Pancakes', '/content/writing-2/lesson_08.json'),
  (9, 'All About an Animal', '/content/writing-2/lesson_09.json'),
  (10, 'All About Me', '/content/writing-2/lesson_10.json'),
  (11, 'Pushes and Pulls', '/content/writing-2/lesson_11.json'),
  (12, 'My Favorite Sport', '/content/writing-2/lesson_12.json'),
  (13, 'The New Kid', '/content/writing-2/lesson_13.json'),
  (14, 'Good Citizens', '/content/writing-2/lesson_14.json'),
  (15, 'The Case of the Missing Cookies', '/content/writing-2/lesson_15.json'),
  (16, 'The Best House Rule', '/content/writing-2/lesson_16.json'),
  (17, 'Write a Fable', '/content/writing-2/lesson_17.json'),
  (18, 'Weather Watch', '/content/writing-2/lesson_18.json'),
  (19, 'A Fable About Sharing', '/content/writing-2/lesson_19.json'),
  (20, 'Lost in Space', '/content/writing-2/lesson_20.json'),
  (21, 'A Rhyming Animal Poem', '/content/writing-2/lesson_21.json'),
  (22, 'My Timeline', '/content/writing-2/lesson_22.json'),
  (23, 'A Noisy Poem', '/content/writing-2/lesson_23.json'),
  (24, 'My Name Poem', '/content/writing-2/lesson_24.json'),
  (25, 'A Letter to Grandma or Grandpa', '/content/writing-2/lesson_25.json'),
  (26, 'Try My Favorite Food!', '/content/writing-2/lesson_26.json'),
  (27, 'A Thank-You Note', '/content/writing-2/lesson_27.json'),
  (28, 'A Letter to a Helper', '/content/writing-2/lesson_28.json'),
  (29, 'Goods and Services', '/content/writing-2/lesson_29.json'),
  (30, 'How to Fold a Paper Airplane', '/content/writing-2/lesson_30.json'),
  (31, 'Saving Up', '/content/writing-2/lesson_31.json'),
  (32, 'How to Build Something Cool', '/content/writing-2/lesson_32.json'),
  (33, 'Research Project, Part 1: Ask Questions', '/content/writing-2/lesson_33.json'),
  (34, 'Research Project, Part 2: Share What I Learned', '/content/writing-2/lesson_34.json'),
  (35, 'A Letter to Third Grade Me', '/content/writing-2/lesson_35.json'),
  (36, 'Summer Is Coming', '/content/writing-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'writing-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 4. Give every child on a daily plan (not free choice) both courses (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('grammar-2', 'writing-2')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('grammar-2', 'writing-2') ORDER BY c.slug, l.lesson_number;


-- ===================== seed_grammar_writing_2.sql =====================
-- Grammar and Writing, part 2, and Grammar Ideas.
--   grammar-2 rounds 19 to 36: a second pass over every grammar skill at
--     rising difficulty (level 2, then level 3), with "fix the sentence"
--     editing rounds and an Editor's Challenge (lesson 36).
--   writing-2 prompts 37 to 42: sentence building (write.sentences) and
--     making a piece better (write.revise).
--   grammar-ideas 1 to 17: short kid concept lessons, one per grammar skill;
--     the path lists them under Learn.
-- Run in the Supabase SQL Editor AFTER scripts/seed_grammar_writing.sql (and
-- what it needs: setup_lesson_types.sql, setup_review.sql), after the release
-- that ships the new content. Safe to re-run. Re-running
-- seed_grammar_writing.sql does not lower the lesson counts set here.
BEGIN;

-- 1. Courses: grammar-2 and writing-2 grow (never lowered); grammar-ideas is new.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('grammar-2', 'Grammar', 'Short rounds about sentences, capitals, end marks, nouns, verbs and more. Fix it, sort it, pick the word.', 'English', 'English', 36, 'kids', 6),
  ('writing-2', 'Writing', 'Two writing prompts a week: stories, facts, letters, poems. Plan it, write it on paper or type it, then check it.', 'English', 'English', 42, 'kids', 7),
  ('grammar-ideas', 'Grammar Ideas', 'Short picture lessons that show what each grammar idea means: sentences, nouns, verbs, capitals, commas and more.', 'English', 'English', 17, 'kids', 6)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Grammar rounds 19 to 36. Content JSON ships with the app at /content/grammar-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (19, 'Sentences and End Marks, Level 2', '/content/grammar-2/lesson_19.json'),
  (20, 'Nouns: One, Many and Names', '/content/grammar-2/lesson_20.json'),
  (21, 'Capital Letters, Level 2', '/content/grammar-2/lesson_21.json'),
  (22, 'Verbs and Tense, Level 2', '/content/grammar-2/lesson_22.json'),
  (23, 'Verbs That Match, Level 2', '/content/grammar-2/lesson_23.json'),
  (24, 'Apostrophes and End Marks', '/content/grammar-2/lesson_24.json'),
  (25, 'Describing Words, Level 2', '/content/grammar-2/lesson_25.json'),
  (26, 'Commas, Level 2', '/content/grammar-2/lesson_26.json'),
  (27, 'Pronouns and Where Words', '/content/grammar-2/lesson_27.json'),
  (28, 'Joining Words, Level 2', '/content/grammar-2/lesson_28.json'),
  (29, 'Sentence Detective, Level 3', '/content/grammar-2/lesson_29.json'),
  (30, 'Nouns, Level 3', '/content/grammar-2/lesson_30.json'),
  (31, 'Tricky Past Tense, Level 3', '/content/grammar-2/lesson_31.json'),
  (32, 'Contractions and Capitals, Level 3', '/content/grammar-2/lesson_32.json'),
  (33, 'Describing Words, Level 3', '/content/grammar-2/lesson_33.json'),
  (34, 'Commas and Letters, Level 3', '/content/grammar-2/lesson_34.json'),
  (35, 'Little Words, Level 3', '/content/grammar-2/lesson_35.json'),
  (36, 'Editor''s Challenge', '/content/grammar-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Writing prompts 37 to 42. Content JSON ships with the app at /content/writing-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'writing_prompt', v.url
FROM public.courses c
JOIN (VALUES
  (37, 'Build a Sentence', '/content/writing-2/lesson_37.json'),
  (38, 'Make It Bigger', '/content/writing-2/lesson_38.json'),
  (39, 'Join Two Sentences', '/content/writing-2/lesson_39.json'),
  (40, 'Fix Up a Draft', '/content/writing-2/lesson_40.json'),
  (41, 'Make My Story Better', '/content/writing-2/lesson_41.json'),
  (42, 'Add Juicy Details', '/content/writing-2/lesson_42.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'writing-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 4. Grammar Ideas: kid visual lessons. Content JSON ships with the app at /content/grammar-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Makes a Sentence?', '/content/grammar-ideas/lesson_01.json'),
  (2, 'End Marks', '/content/grammar-ideas/lesson_02.json'),
  (3, 'Nouns Name Things', '/content/grammar-ideas/lesson_03.json'),
  (4, 'Special Names', '/content/grammar-ideas/lesson_04.json'),
  (5, 'One and More Than One', '/content/grammar-ideas/lesson_05.json'),
  (6, 'Capital Letters', '/content/grammar-ideas/lesson_06.json'),
  (7, 'Verbs Are Action Words', '/content/grammar-ideas/lesson_07.json'),
  (8, 'Past, Present, Future', '/content/grammar-ideas/lesson_08.json'),
  (9, 'Words That Match', '/content/grammar-ideas/lesson_09.json'),
  (10, 'Contractions', '/content/grammar-ideas/lesson_10.json'),
  (11, 'Adjectives Describe', '/content/grammar-ideas/lesson_11.json'),
  (12, 'Adverbs Tell How, When and Where', '/content/grammar-ideas/lesson_12.json'),
  (13, 'Commas in a List', '/content/grammar-ideas/lesson_13.json'),
  (14, 'Commas in Dates and Letters', '/content/grammar-ideas/lesson_14.json'),
  (15, 'Pronouns', '/content/grammar-ideas/lesson_15.json'),
  (16, 'Where Words', '/content/grammar-ideas/lesson_16.json'),
  (17, 'Joining Words', '/content/grammar-ideas/lesson_17.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 5. Every child on a daily plan (not free choice) gets all three courses
-- (grammar-2 and writing-2 already, from seed_grammar_writing.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('grammar-2', 'writing-2', 'grammar-ideas')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug IN ('grammar-2', 'writing-2', 'grammar-ideas') GROUP BY c.slug, c.lesson_count ORDER BY c.slug;


-- ===================== seed_science.sql =====================
-- Science (second grade): 20 kid-theme visual lessons in four units
-- (matter; force, motion and sound; Earth and space; living things), with
-- science widgets (sort bins, food chain, life cycle, weather chart, label a
-- diagram, change matter) and a Try it at home activity card at the end of
-- each lesson. Lessons are lesson_type 'visual'; the content's
-- "theme": "kid" switches the player to the full-screen kid look, so no
-- schema change is needed.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/science-2. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('science-2', 'Science', 'Second grade science in short picture lessons: matter, pushes and pulls, sound, the Sun and Moon, rocks, weather, and living things. Each lesson ends with a hands-on idea to try at home.', 'English', 'English', 20, 'kids', 10)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/science-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Is It Like?', '/content/science-2/lesson_01.json'),
  (2, 'Solids and Liquids', '/content/science-2/lesson_02.json'),
  (3, 'Heating and Cooling', '/content/science-2/lesson_03.json'),
  (4, 'Cut, Fold and Sand', '/content/science-2/lesson_04.json'),
  (5, 'Build With Materials', '/content/science-2/lesson_05.json'),
  (6, 'Pushes and Pulls', '/content/science-2/lesson_06.json'),
  (7, 'Bigger Push, Bigger Change', '/content/science-2/lesson_07.json'),
  (8, 'Ramps and Rough Roads', '/content/science-2/lesson_08.json'),
  (9, 'Sound Is Shaking', '/content/science-2/lesson_09.json'),
  (10, 'Loud, Soft, High and Low', '/content/science-2/lesson_10.json'),
  (11, 'Our Star, the Sun', '/content/science-2/lesson_11.json'),
  (12, 'The Moon and the Night Sky', '/content/science-2/lesson_12.json'),
  (13, 'Rocks Rock', '/content/science-2/lesson_13.json'),
  (14, 'Water Shapes the Land', '/content/science-2/lesson_14.json'),
  (15, 'Weather Watchers', '/content/science-2/lesson_15.json'),
  (16, 'What Living Things Need', '/content/science-2/lesson_16.json'),
  (17, 'Food Chains', '/content/science-2/lesson_17.json'),
  (18, 'Plant Parts', '/content/science-2/lesson_18.json'),
  (19, 'Body Parts That Help Animals', '/content/science-2/lesson_19.json'),
  (20, 'Life Cycles', '/content/science-2/lesson_20.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'science-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_ideas.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'science-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'science-2' ORDER BY l.lesson_number;


-- ===================== seed_social.sql =====================
-- Social Studies (second grade, Texas): 20 kid-theme visual lessons in four
-- units of five. Unit 1 maps and geography (lessons 1 to 5), unit 2 citizens
-- and government, including good citizenship (6 to 10), unit 3 history (11 to
-- 15), unit 4 economics (16 to 20). Lessons are lesson_type 'visual'; the
-- content's "theme": "kid" switches the player to the full-screen kid look,
-- so no schema change is needed. Widgets: docs/KID_WIDGETS.md, Social Studies.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/social-2. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('social-2', 'Social Studies', 'Maps and geography, good citizens and government, history and holidays, and money choices: short lessons with maps, timelines, symbols and a tiny shop.', 'English', 'English', 20, 'kids', 11)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/social-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Is a Map?', '/content/social-2/lesson_01.json'),
  (2, 'Using a Map', '/content/social-2/lesson_02.json'),
  (3, 'Continents and Oceans', '/content/social-2/lesson_03.json'),
  (4, 'Landforms and Water', '/content/social-2/lesson_04.json'),
  (5, 'Where We Live', '/content/social-2/lesson_05.json'),
  (6, 'Good Citizens', '/content/social-2/lesson_06.json'),
  (7, 'Rules and Laws', '/content/social-2/lesson_07.json'),
  (8, 'Government and Community Helpers', '/content/social-2/lesson_08.json'),
  (9, 'Mayor, Governor, President', '/content/social-2/lesson_09.json'),
  (10, 'Symbols, Pledges, and Voting', '/content/social-2/lesson_10.json'),
  (11, 'Past, Present, and Future', '/content/social-2/lesson_11.json'),
  (12, 'Timelines', '/content/social-2/lesson_12.json'),
  (13, 'Long Ago and Today', '/content/social-2/lesson_13.json'),
  (14, 'People Who Made a Difference', '/content/social-2/lesson_14.json'),
  (15, 'Holidays and Why We Celebrate', '/content/social-2/lesson_15.json'),
  (16, 'Needs and Wants', '/content/social-2/lesson_16.json'),
  (17, 'Goods and Services', '/content/social-2/lesson_17.json'),
  (18, 'Producers and Consumers', '/content/social-2/lesson_18.json'),
  (19, 'Work, Earning, and Income', '/content/social-2/lesson_19.json'),
  (20, 'Scarcity, Choices, and Saving', '/content/social-2/lesson_20.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'social-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_ideas.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'social-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'social-2' ORDER BY l.lesson_number;


-- ===================== seed_science_social_practice.sql =====================
-- Science and social studies practice (second grade): quiz_game rounds that
-- practise every sci.* and soc.* skill after its concept lesson in science-2
-- and social-2. Per unit: practice rounds (two skills each, five or more
-- questions per skill), one mixed review and one words round. Question types:
-- pick-one, true-or-not, put-in-order, match-up (src/lib/practice.js) plus the
-- grammar types sort-words and choose-word. Round N only practises skills
-- taught by concept lessons 1 to N, so the two courses can move at the same
-- pace (tests/practice-content.test.js).
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (it
-- defines is_planned_child()), scripts/seed_science.sql and
-- scripts/seed_social.sql, and after the release that ships
-- /content/science-practice and /content/social-practice. Safe to re-run.
BEGIN;

-- 1. Courses (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('science-practice', 'Science Practice', 'Quick rounds that practise each science lesson: pick the picture, true or not, sort it, put it in order. Each unit ends with a review and a science words round.', 'English', 'English', 31, 'kids', 10),
  ('social-practice', 'Social Studies Practice', 'Quick rounds that practise each social studies lesson: maps, citizens, long ago, money and work. Each unit ends with a review and a social studies words round.', 'English', 'English', 33, 'kids', 11)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Rounds. Content JSON ships with the app at /content/science-practice/
--    and /content/social-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Property Detective', '/content/science-practice/lesson_01.json'),
  (2, 'Solid, Liquid or Gas?', '/content/science-practice/lesson_02.json'),
  (3, 'Melt and Freeze', '/content/science-practice/lesson_03.json'),
  (4, 'Change the Shape', '/content/science-practice/lesson_04.json'),
  (5, 'Build It Better', '/content/science-practice/lesson_05.json'),
  (6, 'Pick the Material', '/content/science-practice/lesson_06.json'),
  (7, 'Matter Review', '/content/science-practice/lesson_07.json'),
  (8, 'Matter Words', '/content/science-practice/lesson_08.json'),
  (9, 'Push or Pull?', '/content/science-practice/lesson_09.json'),
  (10, 'Ramps and Rubbing', '/content/science-practice/lesson_10.json'),
  (11, 'Good Vibrations', '/content/science-practice/lesson_11.json'),
  (12, 'High, Low, Loud, Soft', '/content/science-practice/lesson_12.json'),
  (13, 'Sound Lab', '/content/science-practice/lesson_13.json'),
  (14, 'Force and Sound Review', '/content/science-practice/lesson_14.json'),
  (15, 'Force and Sound Words', '/content/science-practice/lesson_15.json'),
  (16, 'Sun, Moon and Stars', '/content/science-practice/lesson_16.json'),
  (17, 'Rock Hounds', '/content/science-practice/lesson_17.json'),
  (18, 'Water Moves the Land', '/content/science-practice/lesson_18.json'),
  (19, 'Weather and Rocks', '/content/science-practice/lesson_19.json'),
  (20, 'Earth Gifts', '/content/science-practice/lesson_20.json'),
  (21, 'Weather Wise', '/content/science-practice/lesson_21.json'),
  (22, 'Earth and Space Review', '/content/science-practice/lesson_22.json'),
  (23, 'Earth and Space Words', '/content/science-practice/lesson_23.json'),
  (24, 'Alive and Growing', '/content/science-practice/lesson_24.json'),
  (25, 'Who Eats What?', '/content/science-practice/lesson_25.json'),
  (26, 'Plant Parts at Work', '/content/science-practice/lesson_26.json'),
  (27, 'Animal Superpowers', '/content/science-practice/lesson_27.json'),
  (28, 'Life Cycle Loop', '/content/science-practice/lesson_28.json'),
  (29, 'Grow and Survive', '/content/science-practice/lesson_29.json'),
  (30, 'Living Things Review', '/content/science-practice/lesson_30.json'),
  (31, 'Living Things Words', '/content/science-practice/lesson_31.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'science-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Map Parts Hunt', '/content/social-practice/lesson_01.json'),
  (2, 'Which Way?', '/content/social-practice/lesson_02.json'),
  (3, 'Around the World', '/content/social-practice/lesson_03.json'),
  (4, 'Land and Water', '/content/social-practice/lesson_04.json'),
  (5, 'My Place in the World', '/content/social-practice/lesson_05.json'),
  (6, 'Texas on the Map', '/content/social-practice/lesson_06.json'),
  (7, 'Maps and Places Review', '/content/social-practice/lesson_07.json'),
  (8, 'Map Words', '/content/social-practice/lesson_08.json'),
  (9, 'Good Citizens, Fair Rules', '/content/social-practice/lesson_09.json'),
  (10, 'Who Helps Our Town?', '/content/social-practice/lesson_10.json'),
  (11, 'Leaders and Good Choices', '/content/social-practice/lesson_11.json'),
  (12, 'Votes and Laws', '/content/social-practice/lesson_12.json'),
  (13, 'Symbols of Our Land', '/content/social-practice/lesson_13.json'),
  (14, 'Pledges and Helpers', '/content/social-practice/lesson_14.json'),
  (15, 'Leaders and Symbols', '/content/social-practice/lesson_15.json'),
  (16, 'Promises and Votes', '/content/social-practice/lesson_16.json'),
  (17, 'Citizens Review', '/content/social-practice/lesson_17.json'),
  (18, 'Citizen Words', '/content/social-practice/lesson_18.json'),
  (19, 'Then and Next', '/content/social-practice/lesson_19.json'),
  (20, 'Long Ago and Today', '/content/social-practice/lesson_20.json'),
  (21, 'Heroes on a Timeline', '/content/social-practice/lesson_21.json'),
  (22, 'Holidays Then and Now', '/content/social-practice/lesson_22.json'),
  (23, 'Heroes and Holidays', '/content/social-practice/lesson_23.json'),
  (24, 'Long Ago Review', '/content/social-practice/lesson_24.json'),
  (25, 'Long Ago Words', '/content/social-practice/lesson_25.json'),
  (26, 'Needs, Wants, Goods', '/content/social-practice/lesson_26.json'),
  (27, 'Makers and Buyers', '/content/social-practice/lesson_27.json'),
  (28, 'Jobs and Services', '/content/social-practice/lesson_28.json'),
  (29, 'Choices and Chains', '/content/social-practice/lesson_29.json'),
  (30, 'Earn and Save', '/content/social-practice/lesson_30.json'),
  (31, 'Spend or Save?', '/content/social-practice/lesson_31.json'),
  (32, 'Money and Work Review', '/content/social-practice/lesson_32.json'),
  (33, 'Money Words', '/content/social-practice/lesson_33.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'social-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) both courses (same
--    shape as seed_science.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('science-practice', 'social-practice')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, count(l.id) AS rounds
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug IN ('science-practice', 'social-practice') GROUP BY c.slug ORDER BY c.slug;


-- ===================== seed_enrichment.sql =====================
-- Enrichment courses for second grade (SECOND_GRADE_PLAN.md 7.8):
--   mind-quest   Mind Quest: reasoning puzzles from the lib/cog engine (cog_practice)
--   typing-1     Typing: home row to sentences on a real keyboard (typing_practice)
--   money-smart  Money Smart: kid visual lessons tied to the app wallet (visual, theme kid)
-- Run in the Supabase SQL Editor after scripts/setup_lesson_types.sql (it
-- allows cog_practice and typing_practice) and, for stored Mind Quest levels,
-- scripts/setup_cog.sql. Safe to re-run.
BEGIN;

-- 1. Mind Quest
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('mind-quest', 'Mind Quest', 'Thinking puzzles: number patterns, word pairs, picture puzzles, shape families and paper folding.', 'English', 'English', 12, 'kids', 20)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Number Patterns', 'cog_practice', '/content/mind-quest/lesson_01.json'),
  (2, 'Word Pairs', 'cog_practice', '/content/mind-quest/lesson_02.json'),
  (3, 'Picture Puzzles', 'cog_practice', '/content/mind-quest/lesson_03.json'),
  (4, 'Word Families', 'cog_practice', '/content/mind-quest/lesson_04.json'),
  (5, 'Finish the Sentence', 'cog_practice', '/content/mind-quest/lesson_05.json'),
  (6, 'Number Pairs', 'cog_practice', '/content/mind-quest/lesson_06.json'),
  (7, 'Number Puzzles', 'cog_practice', '/content/mind-quest/lesson_07.json'),
  (8, 'Shape Families', 'cog_practice', '/content/mind-quest/lesson_08.json'),
  (9, 'Paper Folding', 'cog_practice', '/content/mind-quest/lesson_09.json'),
  (10, 'Mixed Numbers', 'cog_practice', '/content/mind-quest/lesson_10.json'),
  (11, 'Mixed Words', 'cog_practice', '/content/mind-quest/lesson_11.json'),
  (12, 'Mixed Shapes', 'cog_practice', '/content/mind-quest/lesson_12.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'mind-quest'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 2. Typing
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('typing-1', 'Typing', 'Learn to type on a real keyboard: home row, top row, bottom row, words, then sentences.', 'English', 'English', 16, 'kids', 21)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'F and J', 'typing_practice', '/content/typing-1/lesson_01.json'),
  (2, 'D and K', 'typing_practice', '/content/typing-1/lesson_02.json'),
  (3, 'S and L', 'typing_practice', '/content/typing-1/lesson_03.json'),
  (4, 'A and ;', 'typing_practice', '/content/typing-1/lesson_04.json'),
  (5, 'Home Row Together', 'typing_practice', '/content/typing-1/lesson_05.json'),
  (6, 'G and H', 'typing_practice', '/content/typing-1/lesson_06.json'),
  (7, 'E and I', 'typing_practice', '/content/typing-1/lesson_07.json'),
  (8, 'R and U', 'typing_practice', '/content/typing-1/lesson_08.json'),
  (9, 'T and Y', 'typing_practice', '/content/typing-1/lesson_09.json'),
  (10, 'W, O, Q and P', 'typing_practice', '/content/typing-1/lesson_10.json'),
  (11, 'V, B, N and M', 'typing_practice', '/content/typing-1/lesson_11.json'),
  (12, 'C, X, Z, Comma, Period', 'typing_practice', '/content/typing-1/lesson_12.json'),
  (13, 'Short Words', 'typing_practice', '/content/typing-1/lesson_13.json'),
  (14, 'More Words', 'typing_practice', '/content/typing-1/lesson_14.json'),
  (15, 'Capital Letters', 'typing_practice', '/content/typing-1/lesson_15.json'),
  (16, 'Sentences', 'typing_practice', '/content/typing-1/lesson_16.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'typing-1'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Money Smart
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('money-smart', 'Money Smart', 'Earning, saving, spending, deposits and withdrawals, borrowing, and producers and consumers, with your own wallet.', 'English', 'English', 6, 'kids', 22)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Earning Money by Working', 'visual', '/content/money-smart/lesson_01.json'),
  (2, 'Saving for a Goal', 'visual', '/content/money-smart/lesson_02.json'),
  (3, 'Spending and Choices', 'visual', '/content/money-smart/lesson_03.json'),
  (4, 'Deposit and Withdrawal', 'visual', '/content/money-smart/lesson_04.json'),
  (5, 'Borrowing and Lending', 'visual', '/content/money-smart/lesson_05.json'),
  (6, 'Producers and Consumers', 'visual', '/content/money-smart/lesson_06.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'money-smart'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 4. Give every child on a daily plan (not free choice) the three courses (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('mind-quest', 'typing-1', 'money-smart')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('mind-quest', 'typing-1', 'money-smart') ORDER BY c.slug, l.lesson_number;


-- ===================== seed_checkups.sql =====================
-- Check-ups course: the week 1 placement check and the six-week checkpoints
-- (lesson type checkpoint, SECOND_GRADE_PLAN.md 7.9). Each lesson is a JSON
-- definition read by src/lib/checkpoint.js; answers go to checkpoint_runs.
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows the checkpoint lesson type), scripts/setup_checkpoints.sql, and the
-- release that ships /content/checkups. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('checkups', 'Check-ups', 'Short checks that show what you know, so your lessons start in the right place. Not a test you pass or fail.', 'English', 'English', 4, 'kids', 3)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.courses SET lesson_count = GREATEST(COALESCE(lesson_count, 0), 4) WHERE slug = 'checkups';

-- 2. The check-ups. Content JSON ships with the app at /content/checkups/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'checkpoint', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Getting Started Check-up', '/content/checkups/lesson_01.json'),
  (2, 'Week 6 Check-up', '/content/checkups/lesson_02.json'),
  (3, 'Week 12 Check-up', '/content/checkups/lesson_03.json'),
  (4, 'Week 18 Check-up', '/content/checkups/lesson_04.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'checkups'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'checkups'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'checkups' ORDER BY l.lesson_number;


-- ===================== setup_plan_order.sql =====================
-- Plan order: where the daily plan serves a lesson inside its course, for
-- lessons appended after a course's original numbering (lessons.plan_order;
-- plan_next_lesson() and rotations order unfinished lessons by
-- coalesce(plan_order, lesson_number)). The Course page and the path stay in
-- lesson_number order. Values (src/lib/planOrder.js is the same table, with
-- the reason for each; tests/plan-order.test.js checks they agree):
--   math-practice 51 to 77  gap skills next to the practice of their strand,
--                            at the week SECOND_GRADE_PLAN.md section 5 teaches
--                            them; each block review right after the last
--                            practice of a skill it reviews (its block's end).
--                            78 to 85 (strand spirals) stay at the end.
--   writing-2 37 to 42      one writing day a week in the default plan:
--                            sentence building on writing days 1, 3, 5;
--                            revising on writing days 7, 12, 17.
--   grammar-ideas 1 to 17   just before the first grammar-2 round that uses the
--                            skill. The default plan pairs grammar-2 with
--                            grammar-ideas, so these are on grammar-2's
--                            lesson_number scale.
--   science-practice 1 to 31,
--   social-practice 1 to 33  round N right after concept lesson 2N (2N + 0.5):
--                            two concept lessons, then a round, so the 20
--                            concept lessons fit the semester. Paired with
--                            science-2 and social-2, same scale.
-- A value of 12.5 means after lesson 12, before lesson 13.
--
-- Run in the Supabase SQL Editor AFTER scripts/daily_plan_v2.sql (it adds the
-- column; this file adds it too, so the order between them does not matter)
-- and AFTER the seeds of the courses it orders: seed_math_practice_2.sql,
-- seed_grammar_writing_2.sql and seed_science_social_practice.sql. Safe to re-run; re-run it after re-running any
-- of those seeds. It owns plan_order for the five courses: lessons of those
-- courses not in the table are set back to NULL (lesson_number order).
BEGIN;

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS plan_order numeric;

CREATE TEMP TABLE plan_order_values (course text, lesson_number integer, plan_order numeric) ON COMMIT DROP;
INSERT INTO plan_order_values VALUES
  ('math-practice', 51, 22.1),
  ('math-practice', 52, 45.1),
  ('math-practice', 53, 45.2),
  ('math-practice', 54, 48.1),
  ('math-practice', 55, 48.2),
  ('math-practice', 56, 48.3),
  ('math-practice', 57, 33.1),
  ('math-practice', 58, 33.2),
  ('math-practice', 59, 33.3),
  ('math-practice', 60, 33.4),
  ('math-practice', 61, 33.5),
  ('math-practice', 62, 33.6),
  ('math-practice', 63, 37.1),
  ('math-practice', 64, 37.2),
  ('math-practice', 65, 37.3),
  ('math-practice', 66, 37.4),
  ('math-practice', 67, 37.5),
  ('math-practice', 68, 37.6),
  ('math-practice', 69, 35.1),
  ('math-practice', 70, 35.2),
  ('math-practice', 71, 35.3),
  ('math-practice', 72, 45.3),
  ('math-practice', 73, 45.4),
  ('math-practice', 74, 45.5),
  ('math-practice', 75, 26.5),
  ('math-practice', 76, 46.5),
  ('math-practice', 77, 48.9),
  ('writing-2', 37, 0.5),
  ('writing-2', 38, 1.5),
  ('writing-2', 39, 2.5),
  ('writing-2', 40, 3.5),
  ('writing-2', 41, 7.5),
  ('writing-2', 42, 11.5),
  ('grammar-ideas', 1, 0.1),
  ('grammar-ideas', 2, 0.2),
  ('grammar-ideas', 3, 1.1),
  ('grammar-ideas', 4, 2.1),
  ('grammar-ideas', 5, 15.1),
  ('grammar-ideas', 6, 0.3),
  ('grammar-ideas', 7, 3.1),
  ('grammar-ideas', 8, 3.2),
  ('grammar-ideas', 9, 5.1),
  ('grammar-ideas', 10, 7.1),
  ('grammar-ideas', 11, 8.1),
  ('grammar-ideas', 12, 9.1),
  ('grammar-ideas', 13, 13.1),
  ('grammar-ideas', 14, 14.1),
  ('grammar-ideas', 15, 10.1),
  ('grammar-ideas', 16, 11.1),
  ('grammar-ideas', 17, 12.1),
  ('science-practice', 1, 2.5),
  ('science-practice', 2, 4.5),
  ('science-practice', 3, 6.5),
  ('science-practice', 4, 8.5),
  ('science-practice', 5, 10.5),
  ('science-practice', 6, 12.5),
  ('science-practice', 7, 14.5),
  ('science-practice', 8, 16.5),
  ('science-practice', 9, 18.5),
  ('science-practice', 10, 20.5),
  ('science-practice', 11, 22.5),
  ('science-practice', 12, 24.5),
  ('science-practice', 13, 26.5),
  ('science-practice', 14, 28.5),
  ('science-practice', 15, 30.5),
  ('science-practice', 16, 32.5),
  ('science-practice', 17, 34.5),
  ('science-practice', 18, 36.5),
  ('science-practice', 19, 38.5),
  ('science-practice', 20, 40.5),
  ('science-practice', 21, 42.5),
  ('science-practice', 22, 44.5),
  ('science-practice', 23, 46.5),
  ('science-practice', 24, 48.5),
  ('science-practice', 25, 50.5),
  ('science-practice', 26, 52.5),
  ('science-practice', 27, 54.5),
  ('science-practice', 28, 56.5),
  ('science-practice', 29, 58.5),
  ('science-practice', 30, 60.5),
  ('science-practice', 31, 62.5),
  ('social-practice', 1, 2.5),
  ('social-practice', 2, 4.5),
  ('social-practice', 3, 6.5),
  ('social-practice', 4, 8.5),
  ('social-practice', 5, 10.5),
  ('social-practice', 6, 12.5),
  ('social-practice', 7, 14.5),
  ('social-practice', 8, 16.5),
  ('social-practice', 9, 18.5),
  ('social-practice', 10, 20.5),
  ('social-practice', 11, 22.5),
  ('social-practice', 12, 24.5),
  ('social-practice', 13, 26.5),
  ('social-practice', 14, 28.5),
  ('social-practice', 15, 30.5),
  ('social-practice', 16, 32.5),
  ('social-practice', 17, 34.5),
  ('social-practice', 18, 36.5),
  ('social-practice', 19, 38.5),
  ('social-practice', 20, 40.5),
  ('social-practice', 21, 42.5),
  ('social-practice', 22, 44.5),
  ('social-practice', 23, 46.5),
  ('social-practice', 24, 48.5),
  ('social-practice', 25, 50.5),
  ('social-practice', 26, 52.5),
  ('social-practice', 27, 54.5),
  ('social-practice', 28, 56.5),
  ('social-practice', 29, 58.5),
  ('social-practice', 30, 60.5),
  ('social-practice', 31, 62.5),
  ('social-practice', 32, 64.5),
  ('social-practice', 33, 66.5)
;

UPDATE public.lessons l SET plan_order = v.plan_order
FROM public.courses c, plan_order_values v
WHERE c.id = l.course_id AND c.slug = v.course AND l.lesson_number = v.lesson_number
  AND l.plan_order IS DISTINCT FROM v.plan_order;

UPDATE public.lessons l SET plan_order = NULL
FROM public.courses c
WHERE c.id = l.course_id AND c.slug IN (SELECT DISTINCT v.course FROM plan_order_values v)
  AND l.plan_order IS NOT NULL
  AND NOT EXISTS (SELECT FROM plan_order_values v WHERE v.course = c.slug AND v.lesson_number = l.lesson_number);

COMMIT;

-- Check: the order the plan serves, per course.
SELECT c.slug, string_agg(l.lesson_number::text, ' ' ORDER BY coalesce(l.plan_order, l.lesson_number), l.lesson_number) AS plan_sequence
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('math-practice', 'writing-2', 'grammar-ideas', 'science-practice', 'social-practice')
GROUP BY c.slug ORDER BY c.slug;


-- ===================== seed_communication_course.sql =====================
-- Business Communication course (visual lessons, adult audience).
-- Run in Supabase SQL Editor AFTER setup_db.sql + migrate_visual_lessons.sql.
-- Content JSONs ship with the app under public/content/business-communication/.

INSERT INTO courses (slug, title, description, language_from, language_to, lesson_count, sort_order, audience) VALUES
  ('business-communication', 'Business Communication — Speak & Write with Structure',
   'Structured thinking and communication for work: the Pyramid Principle, MECE, impromptu-speaking frameworks, vocal delivery (pace, pauses, fillers), SCQA presentations, business writing, meetings & feedback, Q&A under pressure, persuasion, data storytelling, and remote presence. Interactive drills throughout.',
   'English', 'English', 11, 13, 'adult')
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count;

INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 1, 'Answer First: The Pyramid Principle', 'visual', '/content/business-communication/lesson_01.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 2, 'Structured Thinking: MECE, Grouping & Order', 'visual', '/content/business-communication/lesson_02.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 3, 'Think on Your Feet: Impromptu Speaking Frameworks', 'visual', '/content/business-communication/lesson_03.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 4, 'Vocal Delivery: Pace, Pauses & Filler Words', 'visual', '/content/business-communication/lesson_04.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 5, 'Presentations That Land: SCQA & Storylining', 'visual', '/content/business-communication/lesson_05.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 6, 'Writing That Gets Read: Email, Memos & Chat', 'visual', '/content/business-communication/lesson_06.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 7, 'Meetings, Feedback & Disagreeing Well', 'visual', '/content/business-communication/lesson_07.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 8, 'Listening & Q&A Under Pressure', 'visual', '/content/business-communication/lesson_08.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 9, 'Persuasion: Winning the Room Before You Enter It', 'visual', '/content/business-communication/lesson_09.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 10, 'Storytelling with Data', 'visual', '/content/business-communication/lesson_10.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
INSERT INTO lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT id, 11, 'Remote Presence: Video Calls & Async', 'visual', '/content/business-communication/lesson_11.json'
FROM courses WHERE slug = 'business-communication'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

