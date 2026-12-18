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
