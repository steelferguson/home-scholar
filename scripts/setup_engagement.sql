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
