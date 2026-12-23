-- Lock down tables that belong to OTHER apps in the same Supabase project.
-- For the shared production database. On a database without these tables it
-- does nothing.
--
-- Tables: public.memories, public.transcripts, public.sidney_profiles,
-- public.data_question_answers, and every public table named sidney_% or hub_%.
-- For each one that exists: turn row security on, drop every policy whose
-- USING or WITH CHECK expression is literally true, and revoke all from anon
-- and authenticated. It never drops a table or deletes a row and touches no
-- other table. The other apps use the service role, which bypasses row
-- security, so they are not affected. Safe to re-run.

DO $$
DECLARE
  t record;
  p record;
BEGIN
  FOR t IN
    SELECT c.oid AS rel, n.nspname AS schema_name, c.relname AS table_name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND (c.relname IN ('memories', 'transcripts', 'sidney_profiles', 'data_question_answers')
        OR c.relname LIKE 'sidney\_%' OR c.relname LIKE 'hub\_%')
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.schema_name, t.table_name);
    FOR p IN
      SELECT polname FROM pg_policy
      WHERE polrelid = t.rel
        AND (pg_get_expr(polqual, polrelid) = 'true' OR pg_get_expr(polwithcheck, polrelid) = 'true')
    LOOP
      EXECUTE format('DROP POLICY %I ON %I.%I', p.polname, t.schema_name, t.table_name);
    END LOOP;
    EXECUTE format('REVOKE ALL ON %I.%I FROM anon, authenticated', t.schema_name, t.table_name);
  END LOOP;
END $$;
