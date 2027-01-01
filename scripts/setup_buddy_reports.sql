-- Run after offline review. Existing links retain read-only access.
BEGIN;
ALTER TABLE public.home_base_grants ADD COLUMN IF NOT EXISTS buddy_reports boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.create_buddy_report_grant(p_profile_id uuid,p_history boolean,p_suits boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE token text;
BEGIN
  token := public.create_home_base_grant(p_profile_id);
  UPDATE public.home_base_grants SET buddy_reports=true, buddy_suits=p_suits,wallet_history=p_history
    WHERE token_hash=sha256(convert_to(token,'UTF8'));
  RETURN token;
END $$;

-- The two callers below independently establish the child. Only this private
-- implementation may transition a step to pending without family session auth.
CREATE OR REPLACE FUNCTION scholar_private.submit_offline_step(p_profile_id uuid, p_step_id uuid, p_revision integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  step public.child_daily_steps;
BEGIN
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
REVOKE ALL ON FUNCTION scholar_private.submit_offline_step(uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.report_offline_step(p_profile_id uuid,p_step_id uuid,p_revision integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.plan_family_child_user(p_profile_id);
  RETURN scholar_private.submit_offline_step(p_profile_id,p_step_id,p_revision);
END $$;

CREATE OR REPLACE FUNCTION public.home_base_reportable_v1(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT jsonb_build_object('day',d.today,
    'pending',(SELECT count(*) FROM public.child_daily_steps q WHERE q.profile_id=g.profile_id
      AND q.kind='offline' AND q.review_state='pending' AND NOT q.completed AND NOT q.skipped),
    'steps',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id',s.step_id,'title',s.title,'revision',s.review_revision,'review_state',s.review_state,
      'locked',s.review_state<>'pending' AND NOT coalesce(cs.any_order,false)
        AND NOT public.plan_step_free(g.profile_id,d.today,s.slot)
        AND EXISTS(SELECT FROM public.child_daily_steps prev
          WHERE prev.profile_id=g.profile_id AND prev.school_day=d.today AND prev.slot<s.slot
          AND NOT prev.completed AND NOT prev.skipped AND prev.review_state<>'pending'
          AND NOT public.plan_step_free(g.profile_id,d.today,prev.slot))
    ) ORDER BY s.slot)
    FROM public.child_daily_steps s
    WHERE s.profile_id=g.profile_id AND s.school_day=d.today AND s.kind='offline'
      AND NOT s.skipped AND NOT s.completed
  ),'[]'::jsonb))
  FROM public.home_base_grants g JOIN public.profiles p ON p.id=g.profile_id AND p.role='child'
  JOIN public.family_accounts f ON f.user_id=p.user_id
  LEFT JOIN public.child_settings cs ON cs.profile_id=g.profile_id
  CROSS JOIN (SELECT (now() AT TIME ZONE 'America/Chicago')::date today) d
  WHERE g.buddy_reports AND p_token ~ '^[0-9a-f]{64}$' AND g.token_hash=sha256(convert_to(p_token,'UTF8'))
$$;

CREATE OR REPLACE FUNCTION public.home_base_report_step_v1(p_token text,p_step_id uuid,p_revision integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE learner uuid;
BEGIN
  SELECT g.profile_id INTO learner FROM public.home_base_grants g
    JOIN public.profiles p ON p.id=g.profile_id AND p.role='child'
    JOIN public.family_accounts f ON f.user_id=p.user_id
    WHERE g.buddy_reports AND p_token ~ '^[0-9a-f]{64}$' AND g.token_hash=sha256(convert_to(p_token,'UTF8'))
    FOR SHARE OF g,p,f;
  IF NOT FOUND THEN RAISE EXCEPTION 'Connection unavailable'; END IF;
  RETURN scholar_private.submit_offline_step(learner,p_step_id,p_revision);
END $$;

REVOKE ALL ON FUNCTION public.create_buddy_report_grant(uuid,boolean,boolean),
  public.home_base_report_step_v1(text,uuid,integer),public.home_base_reportable_v1(text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_buddy_report_grant(uuid,boolean,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.home_base_report_step_v1(text,uuid,integer),public.home_base_reportable_v1(text) TO anon;
COMMIT;
