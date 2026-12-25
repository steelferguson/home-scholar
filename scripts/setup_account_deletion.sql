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
-- On production, in this order:
--   (a) Run this read-only check and read every row that is not a Home
--       Scholar table. It lists every foreign key in public that points at
--       auth.users or profiles with its delete rule, non-CASCADE first. A
--       table of another app that reads NO ACTION or RESTRICT makes a delete
--       fail (nothing is deleted); one that reads CASCADE loses that app's
--       rows for the account. After the script every Home Scholar table reads
--       CASCADE.
--       After the script has run, any row for a Home Scholar table that does
--       not read CASCADE means stop and report. Rows for other apps' tables
--       (sidney_*, hub_*, memories, transcripts, data_question_answers) must
--       NOT read CASCADE from auth.users: if one does, stop and report before
--       going live, because deleting an account would remove that app's rows.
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
--
--   (b) Confirm your own row is there (the script refuses to install if the
--       list is empty):  SELECT * FROM public.family_accounts;
--   (c) Expect true for both:
--         SELECT has_table_privilege('postgres', 'auth.users', 'DELETE');
--         SELECT has_table_privilege('postgres', 'auth.users', 'REFERENCES');
--   (d) Then run this script.

-- 0. Never install while nobody is family: the family account could then delete itself.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM public.family_accounts) THEN
    RAISE EXCEPTION 'Add the family account first (setup_public_access.sql header)';
  END IF;
END $$;

-- 1. Every owner link cascades: a profile goes with its auth.users row, a
--    child's rows with the profile. Found by catalog, not by name: on each
--    column, a single-column link to the owner that does not cascade is
--    dropped, and a cascading one is added unless one is already there (so
--    no second link beside one with another name). A column that had no link
--    at all (the July tables may not) gets it NOT VALID: rows already there
--    are not checked, new ones are. learning_plans (a July table, not made
--    in this repo) is skipped where it does not exist.
DO $$
DECLARE
  v_link record;
  v_con record;
  v_had_link boolean;
  v_cascades boolean;
BEGIN
  FOR v_link IN SELECT * FROM (VALUES
      ('profiles', 'user_id', 'auth.users'), ('user_progress', 'profile_id', 'public.profiles'),
      ('player_state', 'profile_id', 'public.profiles'), ('quiz_results', 'profile_id', 'public.profiles'),
      ('course_assignments', 'profile_id', 'public.profiles'), ('flashcard_progress', 'profile_id', 'public.profiles'),
      ('learning_plans', 'profile_id', 'public.profiles')
    ) AS l(tbl, col, target)
  LOOP
    IF v_link.tbl = 'learning_plans' AND to_regclass('public.learning_plans') IS NULL THEN CONTINUE; END IF;
    v_had_link := false;
    v_cascades := false;
    FOR v_con IN SELECT c.conname, c.confdeltype FROM pg_catalog.pg_constraint c
      JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND c.conrelid = ('public.' || v_link.tbl)::regclass AND c.confrelid = v_link.target::regclass
        AND array_length(c.conkey, 1) = 1 AND a.attname = v_link.col
    LOOP
      v_had_link := true;
      IF v_con.confdeltype = 'c' THEN v_cascades := true;
      ELSE EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_link.tbl, v_con.conname);
      END IF;
    END LOOP;
    IF NOT v_cascades THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(id) ON DELETE CASCADE%s',
        v_link.tbl, v_link.tbl || '_' || v_link.col || '_fkey', v_link.col, v_link.target, CASE WHEN v_had_link THEN '' ELSE ' NOT VALID' END);
    END IF;
  END LOOP;
END $$;

-- 2. The delete itself, for the signed-in caller only.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_table text;
  v_column text;
  v_found boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_family_account(v_user) THEN RAISE EXCEPTION 'Family accounts are removed by hand'; END IF;
  -- The Sidney app's tables are not made here; check whichever exist, by a
  -- user_id column or any column linked to auth.users.
  FOR v_table, v_column IN SELECT DISTINCT t.relname, a.attname FROM pg_catalog.pg_class t JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid
    WHERE t.relnamespace = 'public'::regnamespace AND t.relkind IN ('r', 'p') AND t.relname LIKE 'sidney\_%' AND NOT a.attisdropped
      AND (a.attname = 'user_id' OR EXISTS (SELECT FROM pg_catalog.pg_constraint c WHERE c.conrelid = t.oid AND c.contype = 'f'
        AND c.confrelid = 'auth.users'::regclass AND a.attnum = ANY (c.conkey)))
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT FROM public.%I WHERE %I::text = $1::text)', v_table, v_column) INTO v_found USING v_user;
    IF v_found THEN RAISE EXCEPTION 'This account is also used by another app; contact support'; END IF;
  END LOOP;
  DELETE FROM auth.users WHERE id = v_user;
END $$;
REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
