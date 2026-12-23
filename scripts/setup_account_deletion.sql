-- Delete account (App Store rule: an account made in the app can be deleted
-- in the app). Safe to re-run. Full order: scripts/README.md.
--
-- delete_my_account() deletes the signed-in caller's auth.users row; every
-- row the account owns goes with it through ON DELETE CASCADE (profiles from
-- auth.users, each child's data from profiles). Supabase removes the sign-in
-- identities and sessions with the auth.users row. A family account is
-- refused (removed by hand), and so is an account that also has rows in the
-- Sidney app's tables, which share this sign-in project.
--
-- BEFORE running this script on production, run this read-only check. It
-- lists every foreign key in public that points at auth.users or profiles
-- with its delete rule; anything not CASCADE is shown first. After the
-- script, every Home Scholar table should read CASCADE. A table of another
-- app that reads NO ACTION or RESTRICT makes a delete fail (nothing is
-- deleted); one that reads CASCADE loses that app's rows for the account.
--
--   SELECT c.conrelid::regclass AS table_name, c.conname AS constraint_name,
--     c.confrelid::regclass AS points_at,
--     CASE c.confdeltype WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT'
--       WHEN 'r' THEN 'RESTRICT' ELSE 'NO ACTION' END AS on_delete,
--     pg_get_constraintdef(c.oid) AS definition
--   FROM pg_constraint c
--   WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
--     AND c.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
--   ORDER BY c.confdeltype = 'c', 1, 2;

-- 1. A child's rows go when the profile goes. The profile_id links added by
--    migrate_child_profiles.sql had no delete rule, and the July tables
--    (course_assignments, flashcard_progress) may have no link at all. NOT
--    VALID: rows already there are not checked, new ones are.
ALTER TABLE public.user_progress DROP CONSTRAINT IF EXISTS user_progress_profile_id_fkey,
  ADD CONSTRAINT user_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.player_state DROP CONSTRAINT IF EXISTS player_state_profile_id_fkey,
  ADD CONSTRAINT player_state_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.quiz_results DROP CONSTRAINT IF EXISTS quiz_results_profile_id_fkey,
  ADD CONSTRAINT quiz_results_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.course_assignments DROP CONSTRAINT IF EXISTS course_assignments_profile_id_fkey,
  ADD CONSTRAINT course_assignments_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.flashcard_progress DROP CONSTRAINT IF EXISTS flashcard_progress_profile_id_fkey,
  ADD CONSTRAINT flashcard_progress_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE NOT VALID;

-- 2. The delete itself, for the signed-in caller only.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_table text;
  v_found boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_family_account(v_user) THEN RAISE EXCEPTION 'Family accounts are removed by hand'; END IF;
  -- The Sidney app's tables are not made here; check whichever exist.
  FOR v_table IN SELECT t.relname FROM pg_catalog.pg_class t JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid
    WHERE t.relnamespace = 'public'::regnamespace AND t.relkind IN ('r', 'p') AND t.relname LIKE 'sidney\_%'
      AND a.attname = 'user_id' AND NOT a.attisdropped
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT FROM public.%I WHERE user_id = $1)', v_table) INTO v_found USING v_user;
    IF v_found THEN RAISE EXCEPTION 'This account is also used by another app; contact support'; END IF;
  END LOOP;
  DELETE FROM auth.users WHERE id = v_user;
END $$;
REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
