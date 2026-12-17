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
