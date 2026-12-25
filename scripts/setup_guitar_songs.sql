-- Guitar: Chords, Songs and Theory. One row per song a person has marked as
-- learned in the song library (song ids are in public/guitar/data/songs.json).
-- Without this table the ticks stay in the browser.
-- Run in the Supabase SQL Editor after setup_profiles.sql. Safe to re-run.

CREATE TABLE IF NOT EXISTS public.guitar_songs_learned (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  song_id text NOT NULL,
  learned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, song_id)
);

-- RLS: a signed-in parent reads and writes rows only for profiles they own.
ALTER TABLE public.guitar_songs_learned ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guitar_songs_learned_select_own ON public.guitar_songs_learned;
CREATE POLICY guitar_songs_learned_select_own ON public.guitar_songs_learned FOR SELECT
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS guitar_songs_learned_insert_own ON public.guitar_songs_learned;
CREATE POLICY guitar_songs_learned_insert_own ON public.guitar_songs_learned FOR INSERT
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS guitar_songs_learned_update_own ON public.guitar_songs_learned;
CREATE POLICY guitar_songs_learned_update_own ON public.guitar_songs_learned FOR UPDATE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
DROP POLICY IF EXISTS guitar_songs_learned_delete_own ON public.guitar_songs_learned;
CREATE POLICY guitar_songs_learned_delete_own ON public.guitar_songs_learned FOR DELETE
  USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));

-- Check.
SELECT count(*) AS rows FROM public.guitar_songs_learned;
