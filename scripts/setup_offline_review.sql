-- Apply after the current setup_lesson_agent and setup_family_ledger scripts.
-- No historical completion is reclassified, reversed or paid again.
BEGIN;

-- Keep notes off the plan, the child API, Home Base and external agent grants.
CREATE TABLE IF NOT EXISTS scholar_private.offline_reviews (
  step_id uuid NOT NULL REFERENCES public.child_daily_steps(step_id) ON DELETE CASCADE,
  revision integer NOT NULL,
  checked_by uuid NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  decision text NOT NULL CHECK (decision IN ('approve','correction')),
  note text CHECK (length(note) <= 500),
  PRIMARY KEY (step_id,revision)
);
ALTER TABLE scholar_private.offline_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON scholar_private.offline_reviews FROM PUBLIC, anon, authenticated, service_role;

-- Use the existing day builder and keep its original return contract for older clients.
CREATE OR REPLACE FUNCTION public.daily_plan_with_review(p_profile_id uuid)
RETURNS TABLE (school_day date, slot integer, kind text, label text, lesson_id uuid, slug text, course_title text,
  lesson_number integer, title text, lesson_type text, note text, paid boolean, completed boolean, skipped boolean,
  cents integer, any_order boolean, form text, free boolean, step_id uuid, review_state text, revision integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  -- Build before the join so its snapshot includes newly created steps.
  IF NOT EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id=p_profile_id
    AND s.school_day=(now() AT TIME ZONE 'America/Chicago')::date) THEN
    PERFORM public.plan_build_steps(p_profile_id,(now() AT TIME ZONE 'America/Chicago')::date);
  END IF;
  RETURN QUERY SELECT d.*, s.step_id, s.review_state, s.review_revision
    FROM public.daily_plan(p_profile_id) d
    JOIN public.child_daily_steps s ON s.profile_id=p_profile_id AND s.school_day=d.school_day AND s.slot=d.slot
    ORDER BY d.slot;
END $$;

-- Reading the notification panel never creates a plan. Keep unresolved reports
-- visible after midnight. No private evidence is exposed on a shared account.
CREATE OR REPLACE FUNCTION public.offline_review_queue(p_profile_id uuid)
RETURNS TABLE(step_id uuid, school_day date, slot integer, label text, title text, review_state text,
  reported_at timestamptz, revision integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN QUERY SELECT s.step_id,s.school_day,s.slot,s.label,s.title,s.review_state,s.reported_at,s.review_revision
    FROM public.child_daily_steps s
    WHERE s.profile_id=p_profile_id AND s.kind='offline' AND NOT s.skipped AND NOT s.completed
      AND (s.school_day=(now() AT TIME ZONE 'America/Chicago')::date OR s.review_state IN ('pending','correction'))
    ORDER BY (s.review_state='pending') DESC, s.school_day, s.slot;
END $$;

CREATE OR REPLACE FUNCTION public.report_offline_step(p_profile_id uuid, p_step_id uuid, p_revision integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  step public.child_daily_steps;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  SELECT * INTO step FROM public.child_daily_steps s
    WHERE s.profile_id=p_profile_id AND s.step_id=p_step_id AND s.kind='offline'
      AND s.school_day=(now() AT TIME ZONE 'America/Chicago')::date AND NOT s.completed AND NOT s.skipped
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refresh the assignment'; END IF;
  IF step.review_state='pending' AND p_revision=step.review_revision-1 THEN RETURN 'pending'; END IF;
  IF p_revision IS DISTINCT FROM step.review_revision OR step.review_state NOT IN ('open','correction')
    THEN RAISE EXCEPTION 'Refresh the assignment'; END IF;
  IF NOT coalesce((SELECT cs.any_order FROM public.child_settings cs WHERE cs.profile_id=p_profile_id),false)
    AND NOT public.plan_step_free(p_profile_id,step.school_day,step.slot)
    AND EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id=p_profile_id AND s.school_day=step.school_day
      AND s.slot<step.slot AND NOT s.completed AND NOT s.skipped AND s.review_state<>'pending'
      AND NOT public.plan_step_free(p_profile_id,s.school_day,s.slot))
    THEN RAISE EXCEPTION 'Open the next step'; END IF;
  UPDATE public.child_daily_steps SET review_state='pending',review_revision=review_revision+1,reported_at=now()
    WHERE step_id=p_step_id;
  RETURN 'pending';
END $$;

CREATE OR REPLACE FUNCTION public.review_offline_step(p_profile_id uuid,p_step_id uuid,p_revision integer,
  p_decision text,p_note text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  step public.child_daily_steps;
  next_state text;
  evidence text := nullif(btrim(p_note),'');
BEGIN
  IF public.home_base_parent_reauthenticated() IS NOT TRUE THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE='42501';
  END IF;
  PERFORM public.plan_family_child_user(p_profile_id);
  IF p_decision IS NULL OR p_decision NOT IN ('approve','correction') OR length(p_note)>500
    THEN RAISE EXCEPTION 'Check the decision and note'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  SELECT * INTO step FROM public.child_daily_steps s
    WHERE s.profile_id=p_profile_id AND s.step_id=p_step_id AND s.kind='offline' AND NOT s.skipped FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refresh the assignment'; END IF;
  next_state := CASE WHEN p_decision='approve' THEN 'approved' ELSE 'correction' END;
  IF step.review_state=next_state AND step.review_revision-1=p_revision AND EXISTS (
    SELECT FROM scholar_private.offline_reviews r WHERE r.step_id=p_step_id AND r.revision=step.review_revision
    AND r.decision=p_decision AND r.note IS NOT DISTINCT FROM evidence AND r.checked_by=auth.uid()
  ) THEN RETURN next_state; END IF;
  IF step.completed OR step.review_revision IS DISTINCT FROM p_revision
    OR (p_decision='correction' AND step.review_state<>'pending')
    OR (step.review_state='open' AND step.school_day<>(now() AT TIME ZONE 'America/Chicago')::date)
    THEN RAISE EXCEPTION 'Refresh the assignment'; END IF;
  INSERT INTO scholar_private.offline_reviews(step_id,revision,checked_by,decision,note)
    VALUES(p_step_id,p_revision+1,auth.uid(),p_decision,evidence);
  UPDATE public.child_daily_steps SET review_state=next_state,review_revision=review_revision+1 WHERE step_id=p_step_id;
  IF next_state='approved' THEN
    -- Use the existing wallet transaction and receipt. A failed award rolls
    -- back the decision as well, leaving it ready to retry.
    PERFORM public.finish_daily_step(p_profile_id,step.school_day,step.slot,NULL);
    IF NOT EXISTS (SELECT FROM public.child_daily_steps WHERE step_id=p_step_id AND completed)
      THEN RAISE EXCEPTION 'Could not confirm completion'; END IF;
  END IF;
  RETURN next_state;
END $$;

REVOKE ALL ON FUNCTION public.daily_plan_with_review(uuid),public.offline_review_queue(uuid),
  public.report_offline_step(uuid,uuid,integer),public.review_offline_step(uuid,uuid,integer,text,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.daily_plan_with_review(uuid),public.offline_review_queue(uuid),
  public.report_offline_step(uuid,uuid,integer),public.review_offline_step(uuid,uuid,integer,text,text)
  TO authenticated;

-- Neither a single skip nor skipping the whole day can discard a report.
CREATE OR REPLACE FUNCTION public.skip_plan_step(p_profile_id uuid, p_slot integer, p_skipped boolean DEFAULT true)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  changed integer;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  IF NOT EXISTS (SELECT FROM public.child_daily_steps s WHERE s.profile_id = p_profile_id AND s.school_day = today) THEN
    PERFORM public.plan_build_steps(p_profile_id, today);
  END IF;
  IF p_slot IS NOT NULL AND NOT EXISTS (SELECT FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.slot = p_slot AND NOT s.completed) THEN
    RAISE EXCEPTION 'That step is finished or not in today’s plan'; END IF;
  IF p_slot IS NOT NULL AND EXISTS (SELECT FROM public.child_daily_steps s
    WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.slot = p_slot
      AND s.review_state IN ('pending','correction')) THEN
    RAISE EXCEPTION 'This assignment needs review'; END IF;
  UPDATE public.child_daily_steps s SET skipped = coalesce(p_skipped, true)
  WHERE s.profile_id = p_profile_id AND s.school_day = today AND NOT s.completed
    AND s.review_state NOT IN ('pending','correction') AND (p_slot IS NULL OR s.slot = p_slot);
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed;
END $$;

-- Rebuild the remaining assignments without removing work under review.
CREATE OR REPLACE FUNCTION public.rebuild_today_plan(p_profile_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'America/Chicago')::date;
  added integer;
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  PERFORM pg_advisory_xact_lock(hashtext(p_profile_id::text));
  DELETE FROM public.child_daily_steps s
  WHERE s.profile_id = p_profile_id AND s.school_day = today AND NOT s.completed AND NOT s.skipped
    AND s.review_state NOT IN ('pending','correction');
  added := public.plan_build_steps(p_profile_id, today);
  UPDATE public.child_daily_steps s SET slot = s.slot + 1000 WHERE s.profile_id = p_profile_id AND s.school_day = today;
  UPDATE public.child_daily_steps s SET slot = o.n FROM (
    SELECT x.slot, row_number() OVER (ORDER BY x.template_position NULLS FIRST, x.slot)::integer AS n
    FROM public.child_daily_steps x WHERE x.profile_id = p_profile_id AND x.school_day = today
  ) o WHERE s.profile_id = p_profile_id AND s.school_day = today AND s.slot = o.slot;
  RETURN added;
END $$;

-- Private parent evidence is never part of a weekly report or an agent grant.
CREATE OR REPLACE FUNCTION public.offline_decisions_for_week(p_profile_id uuid, p_week_start date)
RETURNS TABLE(school_day date, slot integer, label text, title text, decision text, checked_at timestamptz, note text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  monday date := p_week_start - (extract(isodow FROM p_week_start)::integer - 1);
BEGIN
  IF public.home_base_parent_reauthenticated() IS NOT TRUE THEN
    RAISE EXCEPTION 'Fresh parent password required' USING ERRCODE='42501';
  END IF;
  PERFORM public.plan_family_child_user(p_profile_id);
  IF monday IS NULL THEN RAISE EXCEPTION 'Choose a week'; END IF;

  RETURN QUERY SELECT s.school_day, s.slot, s.label, coalesce(s.title,s.label), r.decision, r.checked_at, r.note
    FROM public.child_daily_steps s
    JOIN scholar_private.offline_reviews r ON r.step_id=s.step_id
    WHERE s.profile_id=p_profile_id AND s.kind='offline' AND s.school_day BETWEEN monday AND monday+6
    ORDER BY s.school_day, s.slot, r.revision;
END $$;
REVOKE ALL ON FUNCTION public.offline_decisions_for_week(uuid,date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.offline_decisions_for_week(uuid,date) TO authenticated;
COMMIT;
