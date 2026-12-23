-- Investigation log: lets work_items hold kind 'investigation', the science
-- log a child fills in after a "Try it at home" activity (what I predicted,
-- what happened, a tick for a drawing on paper). The app inserts it like a
-- reading log (src/lib/investigation.js, src/components/visual/InvestigationLog.jsx)
-- and the parent review queue shows it as "Science log".
-- Run in the Supabase SQL Editor AFTER scripts/setup_review.sql. Additive and
-- safe to re-run: it only widens the kind check, keeping every older kind.
-- If a later script also widens work_items_kind_check, its list must keep
-- 'investigation' (and this list must keep its kinds: 'paper' comes from
-- scripts/setup_paper_photos.sql).
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.work_items') IS NULL THEN
    RAISE EXCEPTION 'work_items is missing: run scripts/setup_review.sql first';
  END IF;
END $$;

ALTER TABLE public.work_items DROP CONSTRAINT IF EXISTS work_items_kind_check;
ALTER TABLE public.work_items ADD CONSTRAINT work_items_kind_check
  CHECK (kind IN ('writing', 'short_response', 'reading_log', 'investigation', 'paper'));

COMMIT;

-- Check.
SELECT pg_get_constraintdef(oid) AS kind_check FROM pg_constraint
WHERE conrelid = 'public.work_items'::regclass AND conname = 'work_items_kind_check';
