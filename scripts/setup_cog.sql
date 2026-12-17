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
