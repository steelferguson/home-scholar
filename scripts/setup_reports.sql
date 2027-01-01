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
  -- Reports are a family feature: no other account sees lesson titles here.
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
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
      -- Setup also runs before the optional offline review columns exist.
      'review_state', CASE WHEN s.kind='offline' THEN to_jsonb(s)->>'review_state' END,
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
  IF to_regclass('scholar_wallet_private.wallet_all_entries') IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'cents', x.c)), '[]'::jsonb) INTO v_cents FROM (
      SELECT (w.created_at AT TIME ZONE 'America/Chicago')::date AS d, sum(w.cents)::integer AS c
      FROM scholar_wallet_private.wallet_all_entries w
      WHERE w.profile_id = p_profile_id AND w.kind <> 'adjustment'
        AND (w.created_at AT TIME ZONE 'America/Chicago')::date BETWEEN v_start AND v_end
      GROUP BY 1
    ) x;
  ELSIF has_wallet THEN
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
      'first_done_at', (SELECT min((s->>'completed_at')::timestamptz) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d
        AND s->>'review_state' IS DISTINCT FROM 'approved'
        AND ((s->>'completed_at')::timestamptz AT TIME ZONE 'America/Chicago')::date = g.d),
      'last_done_at', (SELECT max((s->>'completed_at')::timestamptz) FROM jsonb_array_elements(v_steps) s WHERE (s->>'day')::date = g.d
        AND s->>'review_state' IS DISTINCT FROM 'approved'
        AND ((s->>'completed_at')::timestamptz AT TIME ZONE 'America/Chicago')::date = g.d),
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
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT public.is_family_account() THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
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
