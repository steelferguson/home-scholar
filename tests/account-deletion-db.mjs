// Exercises scripts/setup_account_deletion.sql on PGlite after the whole fresh
// list in scripts/README.md: three accounts (two public, one family), each with
// a parent, a child and a row in every per-family table. The per-family tables
// are read from the database itself (every table with a user_id or profile_id
// column, or a foreign key to profiles or auth.users), so a new table without a
// seed here fails loudly. delete_my_account() runs as the authenticated role
// with Supabase's default privileges, as in tests/public-access-db.mjs.
// Usage: node tests/account-deletion-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const family = id(1), strangerA = id(2), strangerB = id(3), shared = id(4)
const SCRIPT = 'setup_account_deletion.sql'
const JULY = ['setup_profiles.sql', 'setup_learning_plans.sql']
// The brief's list: the derived list must hold every one of these.
const BRIEF_TABLES = ['profiles', 'course_assignments', 'user_progress', 'player_state', 'quiz_results', 'work_items', 'reading_responses', 'cog_progress',
  'skill_progress', 'skill_events', 'child_daily_steps', 'free_choice_completions', 'checkpoint_runs', 'engagement_badges', 'fluency_checks', 'child_settings', 'word_taps']
// One row for an account's child: [sql, args] from (user, child, lesson, course, deck).
const SEEDS = {
  home_base_grants: (u, c) => [`insert into home_base_grants(token_hash, profile_id) values (sha256(uuid_send($1)), $1)`, [c]],
  wallet_lesson_rewards: (u, c, l) => [`insert into wallet_lesson_rewards(profile_id, lesson_id, cents) values ($1, $2, 5)`, [c, l]],
  course_assignments: (u, c, l, course) => [`insert into course_assignments(profile_id, course_id) values ($1, $2)`, [c, course]],
  user_progress: (u, c, l) => [`insert into user_progress(user_id, profile_id, lesson_id) values ($1, $2, $3)`, [u, c, l]],
  player_state: (u, c) => [`insert into player_state(user_id, profile_id) values ($1, $2)`, [u, c]],
  quiz_results: (u, c, l) => [`insert into quiz_results(user_id, profile_id, lesson_id, correct_count, total_count) values ($1, $2, $3, 1, 1)`, [u, c, l]],
  work_items: (u, c) => [`insert into work_items(profile_id, kind) values ($1, 'writing')`, [c]],
  reading_responses: (u, c, l) => [`insert into reading_responses(profile_id, lesson_id, question_id) values ($1, $2, 'q1')`, [c, l]],
  cog_progress: (u, c) => [`insert into cog_progress(profile_id) values ($1)`, [c]],
  guitar_songs_learned: (u, c) => [`insert into guitar_songs_learned(profile_id, song_id) values ($1, 'wonderwall')`, [c]],
  skill_progress: (u, c) => [`insert into skill_progress(profile_id, skill_id) values ($1, 'math.add')`, [c]],
  skill_events: (u, c) => [`insert into skill_events(profile_id, skill_id, school_day, correct, attempts) values ($1, 'math.add', current_date, 1, 1)`, [c]],
  child_daily_steps: (u, c) => [`insert into child_daily_steps(profile_id, school_day, slot, kind) values ($1, current_date, 1, 'offline')`, [c]],
  free_choice_completions: (u, c, l) => [`insert into free_choice_completions(profile_id, attempt_id, lesson_id, cents) values ($1, gen_random_uuid(), $2, 0)`, [c, l]],
  checkpoint_runs: (u, c) => [`insert into checkpoint_runs(profile_id) values ($1)`, [c]],
  engagement_badges: (u, c) => [`insert into engagement_badges(profile_id, week_start) values ($1, date_trunc('week', now())::date)`, [c]],
  fluency_checks: (u, c) => [`insert into fluency_checks(profile_id, school_day, seconds, words_read, errors, wcpm, accuracy) values ($1, current_date, 60, 50, 0, 50, 100)`, [c]],
  child_settings: (u, c) => [`insert into child_settings(profile_id) values ($1)`, [c]],
  word_taps: (u, c, l) => [`insert into word_taps(profile_id, word, lesson_id, school_day) values ($1, 'cat', $2, current_date)`, [c, l]],
  daily_plan_templates: (u, c) => [`insert into daily_plan_templates(profile_id, position, kind) values ($1, 1, 'offline')`, [c]],
  free_choice_profiles: (u, c) => [`insert into free_choice_profiles(profile_id) values ($1)`, [c]],
  flashcard_progress: (u, c, l, course, deck) => [`insert into flashcard_progress(profile_id, deck_id, card_key) values ($1, $2, '1+1')`, [c, deck]],
  wallet_entries: (u, c) => [`insert into wallet_entries(user_id, profile_id, cents, kind) values ($1, $2, 10, 'practice')`, [u, c]],
  coin_awards: (u, c) => [`insert into coin_awards(key, profile_id, coins) values (gen_random_uuid(), $1, 10)`, [c]],
  learning_plans: (u, c) => [`insert into learning_plans(profile_id) values ($1)`, [c]],
}

// ---- The README's fresh list, as tests/full-setup-db.mjs applies it ----
const readme = await read('README.md')
const freshText = readme.slice(readme.indexOf('## B. A fresh database'), readme.indexOf('## Not in either list'))
const fresh = [...freshText.matchAll(/^\d+\. `([\w.]+)`/gm)].map(m => m[1])
const tail = [SCRIPT, 'setup_home_base.sql', 'setup_lesson_agent.sql', 'setup_family_ledger.sql', 'seed_handwriting.sql', 'setup_buddy_suits.sql', 'setup_offline_review.sql', 'setup_buddy_reports.sql']
assert.deepEqual(fresh.slice(-tail.length), tail, 'deletion and connection scripts in fresh setup')
const runNowText = readme.slice(readme.indexOf('Run now, in this order'), readme.indexOf('## B. A fresh database'))
assert.deepEqual([...runNowText.matchAll(/^\d+\. `([\w.]+)`/gm)].map(m => m[1]).slice(-tail.length), tail, 'deletion and connection scripts in production setup')

const db = new PGlite()
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
    INSERT INTO auth.users VALUES ('${family}'), ('${strangerA}'), ('${strangerB}'), ('${shared}');`)
  // Stand-in for the July scripts, as in tests/full-setup-db.mjs: no foreign key on profile_id.
  const own = `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())`
  for (const file of fresh.filter(f => f !== SCRIPT)) {
    if (file === JULY[1]) continue
    if (file === JULY[0]) {
      await db.exec(`CREATE TABLE public.course_assignments (profile_id uuid NOT NULL, course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
          assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (profile_id, course_id));
        ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
        CREATE TABLE public.flashcard_decks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, title text, description text,
          category text, card_count integer, sort_order integer);
        ALTER TABLE public.flashcard_decks ENABLE ROW LEVEL SECURITY;
        CREATE POLICY decks_public_read ON public.flashcard_decks FOR SELECT USING (true);
        CREATE TABLE public.flashcard_progress (profile_id uuid, deck_id uuid, card_key text, misses integer DEFAULT 0, PRIMARY KEY (profile_id, deck_id, card_key));`)
      continue
    }
    if (file === 'free_choice.sql') await db.query(`INSERT INTO profiles(user_id, name, role) VALUES ($1, 'Rush', 'child'), ($1, 'Zinc', 'child')`, [family])
    try { await db.exec(await read(file)) } catch (error) { throw new Error(`${file}: ${error.message}`) }
    if (file === 'migrate_child_profiles.sql') await db.exec(`
      CREATE POLICY assignments_select_own ON public.course_assignments FOR SELECT USING (${own});
      CREATE POLICY assignments_insert_own ON public.course_assignments FOR INSERT WITH CHECK (${own});
      CREATE POLICY assignments_delete_own ON public.course_assignments FOR DELETE USING (${own});`)
    if (file === 'setup_public_access.sql') await db.query(`INSERT INTO public.family_accounts(user_id) VALUES ($1)`, [family])
  }
  // Stand-in for the July learning_plans table, linked to profiles with NO ACTION: the script must make it cascade.
  await db.exec(`CREATE TABLE public.learning_plans (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), profile_id uuid REFERENCES public.profiles(id))`)

  const su = (sql, args) => db.query(sql, args)
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid}', false)`)
  const q = async (sql, args, role = 'authenticated') => {
    await db.exec(`SET ROLE ${role}`)
    try { return await db.query(sql, args) } finally { await db.exec('RESET ROLE') }
  }

  // ---- The per-family tables, from the database ----
  const OWNER_REFS = `c.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)`
  // Other apps' production tables in the shared Supabase project (Sidney, the hub, and three
  // loose tables). These scripts never make them, so here the filter is a statement of scope.
  const OTHER_APPS = name => !/^(sidney_|hub_)/.test(name) && !['memories', 'transcripts', 'data_question_answers'].includes(name)
  const owners = {} // table -> columns that name the owner (family_accounts is the family line itself)
  for (const { relname, attname } of (await su(`
    SELECT t.relname, a.attname FROM pg_class t JOIN pg_attribute a ON a.attrelid = t.oid
    WHERE t.relnamespace = 'public'::regnamespace AND t.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped AND a.attname IN ('user_id', 'profile_id')
    UNION
    SELECT t.relname, a.attname FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND t.relnamespace = 'public'::regnamespace AND ${OWNER_REFS}`)).rows.filter(r => r.relname !== 'family_accounts' && OTHER_APPS(r.relname)))
    (owners[relname] ||= new Set()).add(attname)
  const tables = Object.keys(owners).sort()
  for (const t of BRIEF_TABLES) assert.ok(tables.includes(t), `${t} is found as a per-family table`)
  for (const t of tables) assert.ok(t === 'profiles' || SEEDS[t], `${t} holds a family's rows: add a seed for it here and check it is deleted`)
  console.log(`per-family tables: ${tables.join(', ')}`)

  // ---- Three accounts with a row in every table ----
  const lesson = (await su(`SELECT id, course_id FROM lessons LIMIT 1`)).rows[0]
  const deck = (await su(`INSERT INTO flashcard_decks(slug) VALUES ('deletion-test') RETURNING id`)).rows[0].id
  const person = async (user, name, role) => (await su(`INSERT INTO profiles(user_id, name, role) VALUES ($1, $2, $3) RETURNING id`, [user, name, role])).rows[0].id
  const accounts = {}
  for (const user of [strangerA, strangerB, shared]) {
    await su(`INSERT INTO profiles(user_id, name, role) SELECT $1, 'Parent', 'parent' WHERE NOT EXISTS (SELECT FROM profiles WHERE user_id = $1)`, [user])
    await person(user, 'Kid', 'child')
  }
  for (const user of [family, strangerA, strangerB, shared]) {
    const child = (await su(`SELECT id FROM profiles WHERE user_id = $1 AND role = 'child' ORDER BY created_at LIMIT 1`, [user])).rows[0].id
    for (const t of tables.filter(t => t !== 'profiles')) {
      const [sql, args] = SEEDS[t](user, child, lesson.id, lesson.course_id, deck)
      await su(`${sql} ON CONFLICT DO NOTHING`, args)
    }
    accounts[user] = (await su(`SELECT id FROM profiles WHERE user_id = $1`, [user])).rows.map(r => r.id)
  }
  // Rows an account owns in a table: by user id or by one of its profile ids (read before the delete).
  const rowsFor = async (t, user) => (await su(`WITH me AS (SELECT $1::uuid AS uid, $2::uuid[] AS ids) SELECT count(*)::int AS n FROM public.${t}, me
    WHERE ${[...owners[t]].map(col => col === 'user_id' ? `${t}.user_id = me.uid` : `${t}.${col} = ANY (me.ids)`).join(' OR ')}`, [user, accounts[user]])).rows[0].n
  const snapshot = async user => Object.fromEntries(await Promise.all(tables.map(async t => [t, await rowsFor(t, user)])))
  const before = {}
  for (const user of [family, strangerA, strangerB, shared]) {
    before[user] = await snapshot(user)
    for (const t of tables) assert.ok(before[user][t] > 0, `${t}: a row for ${user} to delete`)
  }

  // ---- The script ----
  const script = await read(SCRIPT)
  const installed = async () => (await su(`SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'delete_my_account'`)).rows[0].n
  // With nobody in family_accounts the family itself could be deleted: the script refuses to install.
  await su(`DELETE FROM family_accounts`)
  await assert.rejects(db.exec(script), /Add the family account first \(setup_public_access.sql header\)/)
  assert.equal(await installed(), 0, 'no function without a family row')
  await su(`INSERT INTO family_accounts VALUES ($1)`, [family])
  // profiles as the July script may have made it on production: a NO ACTION link under another
  // name. And a cascading course_assignments link under another name: no second one beside it.
  await db.exec(`ALTER TABLE profiles DROP CONSTRAINT profiles_user_id_fkey;
    ALTER TABLE profiles ADD CONSTRAINT profiles_owner_july FOREIGN KEY (user_id) REFERENCES auth.users(id);
    ALTER TABLE course_assignments ADD CONSTRAINT course_assignments_owner_july FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE;`)
  await db.exec(script); await db.exec(script)
  assert.equal(await installed(), 1)
  // Every link to an owner now cascades, and every owner column has one.
  const links = (await su(`SELECT t.relname, c.conname, c.confdeltype, array(SELECT attname FROM pg_attribute WHERE attrelid = t.oid AND attnum = ANY (c.conkey)) AS cols
    FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE c.contype = 'f' AND t.relnamespace = 'public'::regnamespace AND ${OWNER_REFS}`)).rows
  for (const l of links.filter(l => tables.includes(l.relname))) assert.equal(l.confdeltype, 'c', `${l.relname}.${l.conname} cascades`)
  for (const t of tables) for (const col of owners[t]) {
    assert.ok(links.some(l => l.relname === t && l.confdeltype === 'c' && l.cols.includes(col)), `${t}.${col} has a cascading foreign key`)
    assert.ok(links.filter(l => l.relname === t && l.cols.length === 1 && l.cols[0] === col).length <= 1, `${t}.${col}: one foreign key, not two`)
  }
  assert.equal(links.filter(l => l.relname === 'profiles' && l.cols.join() === 'user_id').length, 1, 'exactly one profiles.user_id link, cascading')
  assert.deepEqual(links.filter(l => l.relname === 'course_assignments').map(l => l.conname), ['course_assignments_owner_july'], 'the existing cascading link is kept, none added')

  // ---- Signed out: no access at all ----
  await as('')
  await assert.rejects(q(`select delete_my_account()`, [], 'anon'), /permission denied/, 'a signed-out caller cannot run it')
  await assert.rejects(q(`select delete_my_account()`), /not signed in/i, 'no user, nothing to delete')

  // ---- A public account deletes itself; nobody else is touched ----
  await as(strangerA)
  await q(`select delete_my_account()`)
  await as('')
  for (const t of tables) assert.equal(await rowsFor(t, strangerA), 0, `${t}: the deleted account's rows are gone`)
  assert.equal((await su(`SELECT count(*)::int AS n FROM auth.users WHERE id = $1`, [strangerA])).rows[0].n, 0, 'the sign-in record is gone')
  for (const user of [strangerB, family, shared]) assert.deepEqual(await snapshot(user), before[user], `${user} untouched`)

  // ---- The family account is refused by the database itself ----
  await as(family)
  await assert.rejects(q(`select delete_my_account()`), /Family accounts are removed by hand/)
  await as('')
  assert.deepEqual(await snapshot(family), before[family], 'the family keeps everything')
  assert.equal((await su(`SELECT count(*)::int AS n FROM family_accounts WHERE user_id = $1`, [family])).rows[0].n, 1)

  // ---- An account the Sidney app also uses is refused, not half deleted ----
  await db.exec(`CREATE TABLE public.sidney_profiles (user_id uuid); CREATE TABLE public.sidney_notes (owner uuid REFERENCES auth.users(id));
    CREATE TABLE public.sidney_sessions (user_id text)`)
  // A Sidney table whose user_id is text, as it may be on production: compared as text, not refused for every account.
  await su(`INSERT INTO public.sidney_sessions VALUES ($1::text)`, [shared])
  await as(shared)
  await assert.rejects(q(`select delete_my_account()`), /This account is also used by another app; contact support/, 'found in a text user_id column')
  await as('')
  await su(`DELETE FROM public.sidney_sessions`)
  await su(`INSERT INTO public.sidney_profiles VALUES ($1)`, [shared])
  await as(shared)
  await assert.rejects(q(`select delete_my_account()`), /This account is also used by another app; contact support/)
  await as('')
  // A Sidney table whose owner column has another name but a link to auth.users.
  await su(`DELETE FROM public.sidney_profiles`)
  await su(`INSERT INTO public.sidney_notes VALUES ($1)`, [shared])
  await as(shared)
  await assert.rejects(q(`select delete_my_account()`), /This account is also used by another app; contact support/, 'found by its foreign key')
  await as('')
  assert.deepEqual(await snapshot(shared), before[shared], 'the shared account keeps everything')
  assert.equal((await su(`SELECT count(*)::int AS n FROM auth.users WHERE id = $1`, [shared])).rows[0].n, 1)
  // With the Sidney table present, an account with no row there still deletes.
  await as(strangerB)
  await q(`select delete_my_account()`)
  await as('')
  for (const t of tables) assert.equal(await rowsFor(t, strangerB), 0, `${t}: the second account's rows are gone`)
  assert.deepEqual(await snapshot(family), before[family], 'the family still keeps everything')

  console.log(`PASS: ${SCRIPT} applies twice after the fresh list; ${tables.length} per-family tables found from the database, every owner link cascades; a public account deletes its sign-in record and every row, nobody else's; the family account is refused by the function; a signed-out caller cannot run it; an account with Sidney rows (uuid or text user_id) is refused and kept whole; learning_plans is made to cascade`)
} finally { await db.close() }
