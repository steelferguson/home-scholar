-- Run after setup_buddy_sharing.sql. Preserve every award earned under v1.
BEGIN;
LOCK TABLE public.free_choice_completions, public.child_daily_steps IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.free_choice_completions ADD COLUMN IF NOT EXISTS finished_at timestamptz;
ALTER TABLE public.free_choice_completions ALTER COLUMN finished_at SET DEFAULT now();

DO $snapshot$
BEGIN
  IF to_regclass('public.buddy_day_baseline') IS NULL THEN
    CREATE TABLE public.buddy_day_baseline (
      profile_id uuid PRIMARY KEY REFERENCES public.profiles ON DELETE CASCADE,
      started_at timestamptz NOT NULL, previous integer NOT NULL CHECK (previous BETWEEN 0 AND 3)
    );
    ALTER TABLE public.buddy_day_baseline ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.buddy_day_baseline FROM PUBLIC, anon, authenticated;
    INSERT INTO public.buddy_day_baseline
      SELECT p.id, now(), jsonb_array_length(public.path_awards_v1(p.id)->'earned')
      FROM public.profiles p WHERE p.role='child';
  END IF;
END $snapshot$;

-- A planned set on another day is real work, even if it uses the same lesson.
-- Free-choice replays only count on the first verified finish of a lesson.
CREATE OR REPLACE FUNCTION public.path_awards_v1(learner uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  WITH baseline AS (
    SELECT coalesce(max(previous),0) AS kept, coalesce(max(started_at),'-infinity'::timestamptz) AS since
    FROM public.buddy_day_baseline WHERE profile_id=learner
  ), receipts AS (
    SELECT lesson_id, min(finished_at) AS stamp FROM public.free_choice_completions
    WHERE profile_id=learner AND NOT is_repeat GROUP BY lesson_id
    HAVING bool_and(finished_at IS NOT NULL)
    UNION ALL
    SELECT lesson_id, completed_at FROM public.child_daily_steps
    WHERE profile_id=learner AND completed AND NOT skipped AND completed_at IS NOT NULL
  ), active AS (
    SELECT count(DISTINCT (stamp AT TIME ZONE 'America/Chicago')::date) AS days
    FROM receipts r JOIN public.lessons l ON l.id=r.lesson_id
    JOIN public.courses c ON c.id=l.course_id AND c.audience='kids'
    CROSS JOIN baseline WHERE r.stamp >= since AND r.stamp <= now()
  )
  SELECT jsonb_build_object('version',1,'earned',ARRAY(
    SELECT id FROM (VALUES ('comet',1),('dragon',2),('moon',3)) milestones(id,n)
    CROSS JOIN baseline CROSS JOIN active WHERE n <= kept + days/5 ORDER BY n))
$$;
REVOKE ALL ON FUNCTION public.path_awards_v1(uuid) FROM PUBLIC,anon,authenticated;
COMMIT;
