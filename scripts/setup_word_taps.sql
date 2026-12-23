-- Words he asked to hear: when a child taps an underlined word in a lesson to
-- hear it, the app saves the word so a parent can see which words to practice
-- (src/lib/wordTaps.js, src/components/family/words/WordsHeard.jsx).
-- Run in the Supabase SQL Editor AFTER scripts/daily_plan_v2.sql (it uses
-- plan_child_user() to check that the child belongs to the signed-in family).
-- Additive and safe to re-run. Until it is run, tapping words works the same
-- and nothing is saved.
--
-- One row per child, word, lesson and school day (Chicago date). Tapping again
-- the same day raises the count, up to 50, so a child tapping one word over and
-- over cannot fill the table; 200 different rows a day is the most one child
-- can add.
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.plan_child_user(uuid)') IS NULL THEN
    RAISE EXCEPTION 'plan_child_user is missing: run scripts/daily_plan_v2.sql first';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.word_taps (
  profile_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
  word text NOT NULL CHECK (length(word) BETWEEN 1 AND 60),
  lesson_id uuid NOT NULL REFERENCES public.lessons ON DELETE CASCADE,
  school_day date NOT NULL,
  taps integer NOT NULL DEFAULT 1 CHECK (taps BETWEEN 1 AND 50),
  meaning text CHECK (meaning IS NULL OR length(meaning) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, word, lesson_id, school_day)
);
CREATE INDEX IF NOT EXISTS word_taps_profile_day ON public.word_taps (profile_id, school_day DESC);
-- Read and written only through the two functions below.
ALTER TABLE public.word_taps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.word_taps FROM PUBLIC, anon, authenticated;

-- Saves one tap and returns how many times the word was tapped today in this
-- lesson. Words are kept in lower case.
CREATE OR REPLACE FUNCTION public.log_word_tap(p_profile_id uuid, p_lesson_id uuid, p_word text, p_meaning text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_word text := lower(trim(p_word));
  v_day date := (now() AT TIME ZONE 'America/Chicago')::date;
  v_taps integer;
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  IF v_word IS NULL OR length(v_word) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Word must be 1 to 60 letters'; END IF;
  IF NOT EXISTS (SELECT FROM public.lessons l WHERE l.id = p_lesson_id) THEN RAISE EXCEPTION 'Unknown lesson'; END IF;
  UPDATE public.word_taps t SET taps = least(50, t.taps + 1), meaning = coalesce(left(nullif(trim(p_meaning), ''), 300), t.meaning)
  WHERE t.profile_id = p_profile_id AND t.word = v_word AND t.lesson_id = p_lesson_id AND t.school_day = v_day
  RETURNING t.taps INTO v_taps;
  IF FOUND THEN RETURN v_taps; END IF;
  IF (SELECT count(*) FROM public.word_taps t WHERE t.profile_id = p_profile_id AND t.school_day = v_day) >= 200 THEN
    RAISE EXCEPTION 'Enough words for today';
  END IF;
  INSERT INTO public.word_taps AS t (profile_id, word, lesson_id, school_day, meaning)
  VALUES (p_profile_id, v_word, p_lesson_id, v_day, left(nullif(trim(p_meaning), ''), 300))
  ON CONFLICT (profile_id, word, lesson_id, school_day) DO UPDATE SET taps = least(50, t.taps + 1)
  RETURNING t.taps INTO v_taps;
  RETURN v_taps;
END $$;

-- A child's words between two school days (either may be null: no limit), one
-- entry per word and lesson, most tapped first, at most 500.
CREATE OR REPLACE FUNCTION public.child_word_taps(p_profile_id uuid, p_from date DEFAULT NULL, p_to date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_child_user(p_profile_id);
  -- A parent-side read with lesson titles: a family feature, like the reports.
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(w) ORDER BY w.taps DESC, w.last_day DESC, w.word)
    FROM (
      SELECT t.word, (array_agg(t.meaning ORDER BY t.school_day DESC) FILTER (WHERE t.meaning IS NOT NULL))[1] AS meaning,
        sum(t.taps)::integer AS taps, count(*)::integer AS days, max(t.school_day)::text AS last_day,
        t.lesson_id, l.title AS lesson_title, l.lesson_number, c.slug AS course_slug, c.title AS course_title
      FROM public.word_taps t JOIN public.lessons l ON l.id = t.lesson_id JOIN public.courses c ON c.id = l.course_id
      WHERE t.profile_id = p_profile_id AND (p_from IS NULL OR t.school_day >= p_from) AND (p_to IS NULL OR t.school_day <= p_to)
      GROUP BY t.word, t.lesson_id, l.title, l.lesson_number, c.slug, c.title
      ORDER BY sum(t.taps) DESC, max(t.school_day) DESC, t.word LIMIT 500
    ) w), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.log_word_tap(uuid, uuid, text, text), public.child_word_taps(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_word_tap(uuid, uuid, text, text), public.child_word_taps(uuid, date, date) TO authenticated;
COMMIT;
