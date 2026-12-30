-- Run after the wallet, daily plan, free choice and Home Base setup scripts.
-- This file adds optional per-activity awards and leaves existing entries intact.
BEGIN;

ALTER TABLE public.wallet_entries
  ADD COLUMN IF NOT EXISTS stars integer NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 50),
  ADD COLUMN IF NOT EXISTS assigned_lesson boolean NOT NULL DEFAULT false;
ALTER TABLE public.wallet_entries
  DROP CONSTRAINT IF EXISTS wallet_entries_kind_check,
  DROP CONSTRAINT IF EXISTS wallet_entries_cents_check,
  DROP CONSTRAINT IF EXISTS wallet_entry_award;
ALTER TABLE public.wallet_entries
  ADD CONSTRAINT wallet_entries_kind_check CHECK (kind IN ('lesson', 'replay', 'practice', 'adjustment', 'custom')),
  ADD CONSTRAINT wallet_entry_award CHECK (
    (kind = 'custom' AND cents >= 0 AND (cents > 0 OR stars > 0))
    OR (kind <> 'custom' AND cents <> 0 AND stars = 0 AND NOT assigned_lesson)
  );
CREATE UNIQUE INDEX IF NOT EXISTS wallet_entries_assigned_lesson
  ON public.wallet_entries(profile_id, lesson_id) WHERE assigned_lesson;
CREATE INDEX IF NOT EXISTS wallet_entries_history
  ON public.wallet_entries(profile_id, created_at DESC, id DESC);

-- All manual writes go through the recently authenticated parent operation.
DROP POLICY IF EXISTS wallet_insert_adjustment ON public.wallet_entries;
REVOKE ALL ON public.wallet_entries FROM public, anon, authenticated;
GRANT SELECT ON public.wallet_entries TO authenticated;

CREATE TABLE IF NOT EXISTS public.wallet_lesson_rewards (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  cents integer CHECK (cents BETWEEN 0 AND 1000000),
  stars integer CHECK (stars BETWEEN 0 AND 50),
  CHECK (cents IS NOT NULL OR stars IS NOT NULL),
  PRIMARY KEY (profile_id, lesson_id)
);
ALTER TABLE public.wallet_lesson_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wallet_lesson_rewards FROM public, anon, authenticated;

ALTER TABLE public.child_daily_steps
  ADD COLUMN IF NOT EXISTS reward_step_id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS reward_cents integer CHECK (reward_cents BETWEEN 0 AND 1000000),
  ADD COLUMN IF NOT EXISTS reward_stars integer CHECK (reward_stars BETWEEN 0 AND 50),
  ADD COLUMN IF NOT EXISTS earned_kind text;
CREATE UNIQUE INDEX IF NOT EXISTS child_daily_steps_reward_step ON public.child_daily_steps(reward_step_id);

ALTER TABLE public.free_choice_completions DROP CONSTRAINT IF EXISTS free_choice_completions_cents_check;
ALTER TABLE public.free_choice_completions ADD CONSTRAINT free_choice_completions_cents_check CHECK (cents BETWEEN 0 AND 1000000);

-- The daily cap still applies to the standard rates. A parent-specified award
-- does not affect the normal math practice allowance.
CREATE OR REPLACE FUNCTION public.wallet_today(p_profile_id uuid)
RETURNS int LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(sum(cents), 0)::int FROM public.wallet_entries
  WHERE profile_id = p_profile_id AND kind IN ('lesson', 'practice', 'replay')
    AND created_at >= ((now() AT TIME ZONE 'America/Chicago')::date::timestamp AT TIME ZONE 'America/Chicago')
$$;

CREATE OR REPLACE FUNCTION public.wallet_reward_check(p_cents integer, p_stars integer)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  -- Both null removes an assignment. Zero is an explicit amount.
  IF p_cents NOT BETWEEN 0 AND 1000000 OR p_stars NOT BETWEEN 0 AND 50 THEN
    RAISE EXCEPTION 'Enter between 0 and 1,000,000 cents and between 0 and 50 stars' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_wallet_lesson_reward(
  p_profile_id uuid, p_lesson_id uuid, p_cents integer, p_stars integer
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.home_base_parent_reauthenticated() THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM public.wallet_reward_check(p_cents, p_stars);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF p_cents IS NULL AND p_stars IS NULL THEN
    DELETE FROM public.wallet_lesson_rewards WHERE profile_id = p_profile_id AND lesson_id = p_lesson_id;
  ELSE
    INSERT INTO public.wallet_lesson_rewards(profile_id, lesson_id, cents, stars)
    VALUES (p_profile_id, p_lesson_id, p_cents, p_stars)
    ON CONFLICT (profile_id, lesson_id) DO UPDATE SET cents = excluded.cents, stars = excluded.stars;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_wallet_step_reward(
  p_profile_id uuid, p_step_id uuid, p_cents integer, p_stars integer
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.home_base_parent_reauthenticated() THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM public.wallet_reward_check(p_cents, p_stars);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  UPDATE public.child_daily_steps
    SET reward_cents = p_cents, reward_stars = p_stars
    WHERE profile_id = p_profile_id AND reward_step_id = p_step_id
      AND school_day = (now() AT TIME ZONE 'America/Chicago')::date AND NOT completed AND NOT skipped;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an unfinished activity in today’s plan'; END IF;
END $$;

-- Settings reads stay inside the family account. This lists the saved plan
-- without generating a plan as a side effect of opening Money.
CREATE OR REPLACE FUNCTION public.wallet_reward_settings(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN jsonb_build_object(
    'steps', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.reward_step_id, 'slot', s.slot, 'title', coalesce(l.title, s.title, s.label),
        'cents', s.reward_cents, 'stars', s.reward_stars
      ) ORDER BY s.slot)
      FROM public.child_daily_steps s LEFT JOIN public.lessons l ON l.id = s.lesson_id
      WHERE s.profile_id = p_profile_id AND s.school_day = (now() AT TIME ZONE 'America/Chicago')::date
        AND NOT s.completed AND NOT s.skipped
    ), '[]'::jsonb),
    'lessons', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', r.lesson_id, 'title', l.title, 'cents', r.cents, 'stars', r.stars,
        'awarded', EXISTS (SELECT FROM public.wallet_entries w WHERE w.profile_id = r.profile_id AND w.lesson_id = r.lesson_id AND w.assigned_lesson)
      ) ORDER BY l.title, r.lesson_id)
      FROM public.wallet_lesson_rewards r JOIN public.lessons l ON l.id = r.lesson_id
      WHERE r.profile_id = p_profile_id
    ), '[]'::jsonb)
  );
END $$;

CREATE OR REPLACE FUNCTION public.adjust_wallet(
  p_profile_id uuid, p_request_id uuid, p_cents integer, p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  owner_id uuid;
  entry public.wallet_entries;
BEGIN
  IF NOT public.home_base_parent_reauthenticated() THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE = '42501';
  END IF;
  owner_id := public.plan_family_child_user(p_profile_id);
  IF p_request_id IS NULL OR p_cents IS NULL OR p_cents = 0 OR p_cents NOT BETWEEN -1000000 AND 1000000
    OR coalesce(length(btrim(p_reason)), 0) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Enter a valid amount and a reason' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.wallet_entries(id, user_id, profile_id, cents, kind, reason)
    VALUES (p_request_id, owner_id, p_profile_id, p_cents, 'adjustment', btrim(p_reason))
    ON CONFLICT (id) DO NOTHING;
  SELECT * INTO entry FROM public.wallet_entries WHERE id = p_request_id;
  IF entry.user_id IS DISTINCT FROM owner_id OR entry.profile_id IS DISTINCT FROM p_profile_id
    OR entry.kind IS DISTINCT FROM 'adjustment' OR entry.cents IS DISTINCT FROM p_cents OR entry.reason IS DISTINCT FROM btrim(p_reason) THEN
    RAISE EXCEPTION 'That request already records a different change' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object('id', entry.id, 'profile_id', entry.profile_id, 'cents', entry.cents,
    'kind', entry.kind, 'reason', entry.reason, 'created_at', entry.created_at, 'stars', entry.stars);
END $$;

-- A lesson-wide assignment is redeemed once. A today's-step assignment belongs
-- to a concrete plan row and is handled by the daily-plan completion receipt.
CREATE OR REPLACE FUNCTION public.wallet_complete_assigned_lesson(
  p_owner_id uuid, p_profile_id uuid, p_lesson_id uuid
) RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  assigned public.wallet_lesson_rewards;
BEGIN
  SELECT * INTO assigned FROM public.wallet_lesson_rewards WHERE profile_id = p_profile_id AND lesson_id = p_lesson_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF coalesce(assigned.cents, 0) > 0 OR coalesce(assigned.stars, 0) > 0 THEN
    INSERT INTO public.wallet_entries(user_id, profile_id, lesson_id, cents, stars, kind, reason, assigned_lesson)
      SELECT p_owner_id, p_profile_id, l.id, coalesce(assigned.cents, 0), coalesce(assigned.stars, 0), 'custom', l.title, true
      FROM public.lessons l WHERE l.id = p_lesson_id
      ON CONFLICT (profile_id, lesson_id) WHERE assigned_lesson DO NOTHING;
    IF NOT FOUND AND assigned.cents IS NOT NULL THEN RETURN 0; END IF;
  END IF;
  RETURN assigned.cents;
END $$;

-- Preserve the original completion gates, locking and legacy receipts.
CREATE OR REPLACE FUNCTION public.finish_daily_step(p_profile_id uuid, p_day date, p_slot integer, p_lesson_id uuid)
RETURNS TABLE (cents integer, earned_today integer, cap integer, kind text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  child_user uuid;
  step public.child_daily_steps;
  lesson_kind text;
  amount integer;
  award_kind text;
BEGIN
  child_user := public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF p_day IS DISTINCT FROM (now() AT TIME ZONE 'America/Chicago')::date THEN RAISE EXCEPTION 'Open today’s plan'; END IF;
  SELECT * INTO step FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot AND s.lesson_id IS NOT DISTINCT FROM p_lesson_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open the next step'; END IF;
  IF step.skipped THEN RAISE EXCEPTION 'Skipped today'; END IF;
  IF NOT step.completed AND NOT coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), false)
    AND NOT public.plan_step_free(p_profile_id, p_day, p_slot)
    AND EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = p_day
      AND s.slot < p_slot AND NOT s.completed AND NOT s.skipped AND NOT public.plan_step_free(p_profile_id, p_day, s.slot))
    THEN RAISE EXCEPTION 'Open the next step'; END IF;
  IF step.completed AND step.earned_kind IS NOT NULL THEN
    RETURN QUERY SELECT step.cents, public.wallet_today(p_profile_id), 50, step.earned_kind;
    RETURN;
  END IF;
  IF NOT step.completed THEN
    IF step.reward_cents IS NOT NULL OR step.reward_stars IS NOT NULL THEN
      amount := step.reward_cents;
      IF amount > 0 OR step.reward_stars > 0 THEN
        INSERT INTO public.wallet_entries(user_id, profile_id, cents, stars, kind, lesson_id, reason)
        VALUES (child_user, p_profile_id, coalesce(amount, 0), coalesce(step.reward_stars, 0), 'custom', p_lesson_id,
          coalesce((SELECT l.title FROM public.lessons l WHERE l.id = p_lesson_id), step.title, step.label));
      END IF;
    ELSE
      amount := public.wallet_complete_assigned_lesson(child_user, p_profile_id, p_lesson_id);
    END IF;
    IF amount IS NOT NULL THEN
      UPDATE public.child_daily_steps s SET completed = true, cents = amount, completed_at = now(), earned_kind = 'custom'
      WHERE s.reward_step_id = step.reward_step_id;
      RETURN QUERY SELECT amount, public.wallet_today(p_profile_id), 50, 'custom'::text;
      RETURN;
    END IF;
  END IF;
  IF NOT step.paid THEN
    award_kind := 'unpaid';
  ELSE
    SELECT l.lesson_type INTO lesson_kind FROM public.lessons l WHERE l.id = p_lesson_id;
    award_kind := CASE WHEN lesson_kind = 'math_practice' THEN 'practice'
      WHEN EXISTS (SELECT FROM public.wallet_entries w
        WHERE w.profile_id = p_profile_id AND w.lesson_id = p_lesson_id AND w.kind IN ('lesson','replay'))
      OR EXISTS (SELECT FROM public.user_progress u WHERE u.profile_id = p_profile_id AND u.lesson_id = p_lesson_id AND u.status = 'completed')
      OR EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.lesson_id = p_lesson_id AND s.completed AND s.school_day < p_day)
      THEN 'replay' ELSE 'lesson' END;
  END IF;
  IF step.completed THEN amount := step.cents;
  ELSE
    amount := CASE WHEN award_kind = 'unpaid' THEN 0
      ELSE least(CASE WHEN award_kind = 'replay' THEN 5 ELSE 10 END, greatest(0, 50 - public.wallet_today(p_profile_id))) END;
    UPDATE public.child_daily_steps s SET completed = true, cents = amount, completed_at = now(), earned_kind = award_kind
    WHERE s.profile_id = p_profile_id AND s.school_day = p_day AND s.slot = p_slot;
    IF amount > 0 THEN
      INSERT INTO public.wallet_entries(user_id, profile_id, cents, kind, lesson_id) VALUES (child_user, p_profile_id, amount, award_kind, p_lesson_id);
    END IF;
  END IF;
  RETURN QUERY SELECT amount, public.wallet_today(p_profile_id), 50, award_kind;
END $$;


CREATE OR REPLACE FUNCTION public.finish_free_choice(p_profile_id uuid, p_lesson_id uuid, p_attempt_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  owner_id uuid;
  family boolean := true;
  lesson_type text;
  paid_kind text;
  amount integer;
  repeat_finish boolean;
  receipt public.free_choice_completions;
BEGIN
  IF to_regclass('public.family_accounts') IS NOT NULL THEN family := public.is_family_account(); END IF;
  SELECT p.user_id INTO owner_id FROM public.profiles p
    WHERE p.id=p_profile_id AND p.user_id=auth.uid() AND p.role='child'
      AND (NOT family OR EXISTS (SELECT FROM public.free_choice_profiles f WHERE f.profile_id=p.id));
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Free choice unavailable'; END IF;
  IF NOT family THEN
    IF NOT EXISTS (SELECT FROM public.lessons l JOIN public.courses c ON c.id=l.course_id
      WHERE l.id=p_lesson_id AND c.tier='free') THEN RAISE EXCEPTION 'not available'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  SELECT * INTO receipt FROM public.free_choice_completions r WHERE r.profile_id=p_profile_id AND r.attempt_id=p_attempt_id;
  IF FOUND THEN
    IF receipt.lesson_id IS DISTINCT FROM p_lesson_id THEN RAISE EXCEPTION 'Different lesson'; END IF;
    RETURN CASE WHEN family THEN receipt.cents WHEN receipt.is_repeat THEN -1 ELSE 0 END;
  END IF;
  IF NOT family THEN
    repeat_finish := EXISTS (SELECT FROM public.user_progress u WHERE u.profile_id=p_profile_id AND u.lesson_id=p_lesson_id AND u.status='completed')
      OR EXISTS (SELECT FROM public.free_choice_completions r WHERE r.profile_id=p_profile_id AND r.lesson_id=p_lesson_id);
    INSERT INTO public.free_choice_completions(profile_id,attempt_id,lesson_id,cents,is_repeat)
      VALUES (p_profile_id,p_attempt_id,p_lesson_id,0,repeat_finish);
    INSERT INTO public.user_progress(user_id,profile_id,lesson_id,status,completed_at)
      VALUES(owner_id,p_profile_id,p_lesson_id,'completed',now())
      ON CONFLICT(profile_id,lesson_id) DO UPDATE SET status='completed',completed_at=now(),updated_at=now();
    RETURN CASE WHEN repeat_finish THEN -1 ELSE 0 END;
  END IF;
  SELECT l.lesson_type INTO STRICT lesson_type FROM public.lessons l WHERE l.id=p_lesson_id;
  amount := public.wallet_complete_assigned_lesson(owner_id, p_profile_id, p_lesson_id);
  IF amount IS NOT NULL THEN
    INSERT INTO public.free_choice_completions(profile_id, attempt_id, lesson_id, cents)
      VALUES (p_profile_id, p_attempt_id, p_lesson_id, amount);
    INSERT INTO public.user_progress(user_id,profile_id,lesson_id,status,completed_at)
      VALUES (owner_id,p_profile_id,p_lesson_id,'completed',now())
      ON CONFLICT (profile_id,lesson_id) DO UPDATE SET status='completed',completed_at=now(),updated_at=now();
    RETURN amount;
  END IF;
  paid_kind := CASE WHEN lesson_type='math_practice' THEN 'practice'
    WHEN EXISTS (SELECT FROM public.user_progress u WHERE u.profile_id=p_profile_id AND u.lesson_id=p_lesson_id AND u.status='completed')
      OR EXISTS (SELECT FROM public.wallet_entries w WHERE w.profile_id=p_profile_id AND w.lesson_id=p_lesson_id AND w.kind IN ('lesson','replay'))
      OR EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id=p_profile_id AND s.lesson_id=p_lesson_id AND s.completed)
      OR EXISTS (SELECT FROM public.free_choice_completions r WHERE r.profile_id=p_profile_id AND r.lesson_id=p_lesson_id)
      THEN 'replay' ELSE 'lesson' END;
  amount := least(CASE WHEN paid_kind='replay' THEN 5 ELSE 10 END, greatest(0,50-public.wallet_today(p_profile_id)));
  INSERT INTO public.free_choice_completions(profile_id,attempt_id,lesson_id,cents) VALUES (p_profile_id,p_attempt_id,p_lesson_id,amount);
  INSERT INTO public.user_progress(user_id,profile_id,lesson_id,status,completed_at)
    VALUES(owner_id,p_profile_id,p_lesson_id,'completed',now())
    ON CONFLICT(profile_id,lesson_id) DO UPDATE SET status='completed',completed_at=now(),updated_at=now();
  IF amount>0 THEN
    INSERT INTO public.wallet_entries(user_id,profile_id,lesson_id,cents,kind)
    VALUES(owner_id,p_profile_id,p_lesson_id,amount,paid_kind);
  END IF;
  RETURN amount;
END $$;

-- Existing connections keep their original plan and wallet summary access.
-- Only an explicit new approval includes the itemized history.
ALTER TABLE public.home_base_grants ADD COLUMN IF NOT EXISTS wallet_history boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.create_home_base_wallet_grant(p_profile_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE token text;
BEGIN
  -- Reuse the family account, ownership and fresh password checks.
  token := public.create_home_base_grant(p_profile_id);
  UPDATE public.home_base_grants SET wallet_history = true WHERE token_hash = sha256(convert_to(token, 'UTF8'));
  RETURN token;
END $$;

CREATE OR REPLACE FUNCTION public.read_home_base_wallet(
  p_token text, p_before_at timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH linked AS (
    SELECT p.id, p.name
    FROM public.home_base_grants g
    JOIN public.profiles p ON p.id = g.profile_id AND p.role = 'child'
    JOIN public.family_accounts a ON a.user_id = p.user_id
    WHERE p_token ~ '^[0-9a-f]{64}$' AND g.token_hash = sha256(convert_to(p_token, 'UTF8')) AND g.wallet_history
      AND ((p_before_at IS NULL) = (p_before_id IS NULL))
  ), receipts AS MATERIALIZED (
    SELECT w.id, w.created_at, w.cents, w.stars, w.kind,
      left(coalesce(nullif(btrim(w.reason), ''), nullif(btrim(l.title), ''), CASE w.kind
        WHEN 'lesson' THEN 'Lesson' WHEN 'replay' THEN 'Repeated lesson' WHEN 'practice' THEN 'Practice'
        WHEN 'adjustment' THEN 'Balance adjustment' ELSE 'Assigned reward' END), 500) AS label,
      CASE WHEN w.kind = 'adjustment' THEN 'Scholar parent' ELSE 'Home Scholar' END AS actor
    FROM linked JOIN public.wallet_entries w ON w.profile_id = linked.id LEFT JOIN public.lessons l ON l.id = w.lesson_id
    WHERE p_before_at IS NULL OR (w.created_at, w.id) < (p_before_at, p_before_id)
    ORDER BY w.created_at DESC, w.id DESC LIMIT 51
  )
  SELECT jsonb_build_object(
    'profileId', linked.id,
    'childName', left(linked.name, 100),
    'balance', totals.balance,
    'count', totals.count,
    'entries', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', page.id, 'at', page.created_at, 'cents', page.cents,
        'stars', page.stars, 'kind', page.kind, 'label', page.label, 'actor', page.actor)
        ORDER BY page.created_at DESC, page.id DESC)
      FROM (SELECT * FROM receipts ORDER BY created_at DESC, id DESC LIMIT 50) page
    ), '[]'::jsonb),
    'next', CASE WHEN (SELECT count(*) FROM receipts) = 51 THEN (
      SELECT jsonb_build_object('at', created_at, 'id', id) FROM receipts ORDER BY created_at DESC, id DESC OFFSET 49 LIMIT 1
    ) END
  )
  FROM linked CROSS JOIN LATERAL (
    SELECT coalesce(sum(w.cents), 0) AS balance, count(*) AS count
    FROM public.wallet_entries w WHERE w.profile_id = linked.id
  ) totals
$$;

REVOKE ALL ON FUNCTION public.wallet_reward_check(integer, integer),
  public.wallet_complete_assigned_lesson(uuid, uuid, uuid),
  public.set_wallet_lesson_reward(uuid, uuid, integer, integer),
  public.set_wallet_step_reward(uuid, uuid, integer, integer),
  public.wallet_reward_settings(uuid), public.adjust_wallet(uuid, uuid, integer, text),
  public.create_home_base_wallet_grant(uuid), public.read_home_base_wallet(text, timestamptz, uuid)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_wallet_lesson_reward(uuid, uuid, integer, integer),
  public.set_wallet_step_reward(uuid, uuid, integer, integer),
  public.wallet_reward_settings(uuid), public.adjust_wallet(uuid, uuid, integer, text),
  public.create_home_base_wallet_grant(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_home_base_wallet(text, timestamptz, uuid) TO anon;
COMMIT;
