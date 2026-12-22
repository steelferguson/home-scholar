-- Semester dates for the parent's Progress section (course pace).
-- Replaces child_settings_get() and child_settings_set() from
-- setup_reports.sql with the same functions plus:
--   semester_start, semester_end  'YYYY-MM-DD' or null (not set: the page uses
--                                 18 school weeks from early January)
--   reading_start                 read only, the first reading passage the
--                                 placement chose (setup_checkpoints.sql), so
--                                 the page's estimate starts at the same one
-- Everything else, and what is stored, is unchanged: values live in
-- child_settings.extra, no table changes.
-- Run after setup_reports.sql; run it again after any re-run of
-- setup_reports.sql, which puts its own two functions back (saved dates are
-- kept either way). Safe to re-run. If another script adds a setting, add its
-- key here too, or the later script wins.
BEGIN;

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
    'grade', CASE WHEN jsonb_typeof(v_extra->'grade') = 'number' THEN v_extra->'grade' ELSE to_jsonb(2) END,
    'semester_start', CASE WHEN jsonb_typeof(v_extra->'semester_start') = 'string' THEN v_extra->'semester_start' ELSE 'null'::jsonb END,
    'semester_end', CASE WHEN jsonb_typeof(v_extra->'semester_end') = 'string' THEN v_extra->'semester_end' ELSE 'null'::jsonb END,
    'reading_start', CASE WHEN jsonb_typeof(v_extra->'reading_start') = 'number' THEN v_extra->'reading_start' ELSE 'null'::jsonb END);
END $$;

-- p_settings: any of the keys above. Unknown keys and bad values raise.
CREATE OR REPLACE FUNCTION public.child_settings_set(p_profile_id uuid, p_settings jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_patch jsonb := '{}'::jsonb;
  v_any boolean;
  v_key text;
  v_val jsonb;
  v_text text;
  v_extra jsonb;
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
    ELSIF v_key IN ('semester_start', 'semester_end') THEN
      IF jsonb_typeof(v_val) = 'null' THEN
        v_patch := v_patch || jsonb_build_object(v_key, v_val);
        CONTINUE;
      END IF;
      v_text := v_val #>> '{}';
      IF jsonb_typeof(v_val) <> 'string' OR v_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
        RAISE EXCEPTION '% must be a date like 2027-01-04, or none', v_key; END IF;
      BEGIN
        PERFORM v_text::date;
      EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
        RAISE EXCEPTION '% must be a date like 2027-01-04, or none', v_key;
      END;
      v_patch := v_patch || jsonb_build_object(v_key, v_text);
    ELSE
      RAISE EXCEPTION 'Unknown setting %', v_key;
    END IF;
  END LOOP;
  -- Both dates known (saved before, or in this change): the end comes after the start.
  SELECT coalesce((SELECT cs.extra FROM public.child_settings cs WHERE cs.profile_id = p_profile_id), '{}'::jsonb) || v_patch INTO v_extra;
  IF (v_patch ? 'semester_start' OR v_patch ? 'semester_end')
    AND (v_extra->>'semester_end') <= (v_extra->>'semester_start') THEN
    RAISE EXCEPTION 'The semester end date has to be after the start date'; END IF;
  INSERT INTO public.child_settings AS cs (profile_id, any_order, extra) VALUES (p_profile_id, coalesce(v_any, false), v_patch)
  ON CONFLICT (profile_id) DO UPDATE SET extra = cs.extra || v_patch, any_order = coalesce(v_any, cs.any_order), updated_at = now();
  RETURN public.child_settings_get(p_profile_id);
END $$;

REVOKE ALL ON FUNCTION public.child_settings_get(uuid), public.child_settings_set(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.child_settings_get(uuid), public.child_settings_set(uuid, jsonb) TO authenticated;
COMMIT;
