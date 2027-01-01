-- Private parent evidence is never part of a weekly report or an agent grant.
BEGIN;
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
