// Exercises scripts/lock_shared_tables.sql on PGlite: stand-ins for tables
// other apps keep in the same Supabase project, plus one Home Scholar table.
// Default privileges grant every new table to anon and authenticated, as
// Supabase does. The script runs twice; the other apps' tables end with row
// security on, no `true` policy and no anon/authenticated grants, while the
// Home Scholar table and every row stay as they were. No credentials, no network.
// Usage: node tests/lock-shared-tables-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const script = await readFile(new URL('../scripts/lock_shared_tables.sql', import.meta.url), 'utf8')
const setup = `CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  CREATE ROLE authenticated; CREATE ROLE anon;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`

// A database without any of the tables: the script does nothing and does not fail.
const empty = new PGlite()
try {
  await empty.exec(setup)
  await empty.exec(script); await empty.exec(script)
} finally { await empty.close() }

const db = new PGlite()
try {
  await db.exec(setup)
  await db.exec(`
    CREATE TABLE public.memories (id int PRIMARY KEY, body text);
    CREATE POLICY memories_open ON public.memories FOR SELECT USING (true);
    CREATE TABLE public.sidney_profiles (id int PRIMARY KEY, user_id uuid);
    ALTER TABLE public.sidney_profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY sidney_open ON public.sidney_profiles FOR SELECT USING (true);
    CREATE POLICY sidney_owner ON public.sidney_profiles FOR ALL USING (auth.uid() = user_id);
    CREATE TABLE public.hub_devices (id int PRIMARY KEY, name text);
    CREATE POLICY hub_insert_open ON public.hub_devices FOR INSERT WITH CHECK (true);
    GRANT ALL ON public.hub_devices TO anon, authenticated;
    CREATE TABLE public.flashcard_decks (id int PRIMARY KEY, slug text);
    ALTER TABLE public.flashcard_decks ENABLE ROW LEVEL SECURITY;
    CREATE POLICY decks_public_read ON public.flashcard_decks FOR SELECT USING (true);
    INSERT INTO public.memories VALUES (1, 'a'), (2, 'b');
    INSERT INTO public.sidney_profiles VALUES (1, gen_random_uuid());
    INSERT INTO public.hub_devices VALUES (1, 'lamp');
    INSERT INTO public.flashcard_decks VALUES (1, 'math-facts');`)
  const rows = async q => (await db.query(q)).rows
  const counts = () => rows(`SELECT (SELECT count(*) FROM memories)::int m, (SELECT count(*) FROM sidney_profiles)::int s,
    (SELECT count(*) FROM hub_devices)::int h, (SELECT count(*) FROM flashcard_decks)::int f`)
  const before = await counts()

  await db.exec(script); await db.exec(script)

  const locked = ['memories', 'sidney_profiles', 'hub_devices']
  for (const table of locked) {
    assert.equal((await rows(`SELECT relrowsecurity FROM pg_class WHERE oid = 'public.${table}'::regclass`))[0].relrowsecurity, true, `${table}: row security on`)
  }
  const policies = async table => (await rows(`SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = '${table}' ORDER BY 1`)).map(r => r.policyname)
  assert.deepEqual(await policies('memories'), [], 'memories: the USING (true) policy is gone')
  assert.deepEqual(await policies('sidney_profiles'), ['sidney_owner'], 'sidney_profiles: the owner policy stays, the true one is gone')
  assert.deepEqual(await policies('hub_devices'), [], 'hub_devices: the WITH CHECK (true) policy is gone')
  assert.deepEqual(await policies('flashcard_decks'), ['decks_public_read'], 'a Home Scholar table keeps its policy')

  for (const role of ['authenticated', 'anon']) {
    for (const table of locked) {
      await db.exec(`SET ROLE ${role}`)
      await assert.rejects(db.query(`SELECT * FROM public.${table}`), /permission denied/, `${role} cannot read ${table}`)
      await db.exec('RESET ROLE')
    }
    await db.exec(`SET ROLE ${role}`)
    assert.equal((await rows('SELECT count(*)::int n FROM public.flashcard_decks'))[0].n, 1, `${role} still reads flashcard_decks`)
    await db.exec('RESET ROLE')
  }
  assert.equal((await rows(`SELECT relrowsecurity FROM pg_class WHERE oid = 'public.flashcard_decks'::regclass`))[0].relrowsecurity, true)
  assert.deepEqual(await counts(), before, 'no rows deleted')
  console.log('PASS: lock_shared_tables.sql twice: memories, sidney_profiles, hub_devices have row security on, no true policies and no anon/authenticated access; the owner policy stays; flashcard_decks and every row untouched; no-op on a database without those tables')
} finally { await db.close() }
