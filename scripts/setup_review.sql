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
    -- The review queue is a family feature: no other account gets a lesson title back.
    IF to_regclass('public.family_accounts') IS NOT NULL THEN
      IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
    END IF;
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
