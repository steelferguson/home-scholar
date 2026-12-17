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
