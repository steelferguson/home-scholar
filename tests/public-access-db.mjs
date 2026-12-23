// Exercises scripts/setup_public_access.sql on a real Postgres engine (PGlite):
// two accounts, the family (in family_accounts) and a stranger, each with a
// parent and a child. Queries run as the authenticated role (SET ROLE), so row
// security applies; the superuser running the setup is exempt from it.
// Default privileges grant every new table and function to anon and
// authenticated, as Supabase does, so the script's own revokes are what keep
// family_accounts closed. No credentials, no network.
// Usage: node tests/public-access-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
  // The July tables with the live policies (read 2026-12-22).
  await db.exec(`
    CREATE TABLE public.course_assignments (profile_id uuid NOT NULL, course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
      assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (profile_id, course_id));
    ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY assignments_select_own ON public.course_assignments FOR SELECT USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE POLICY assignments_insert_own ON public.course_assignments FOR INSERT WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE POLICY assignments_delete_own ON public.course_assignments FOR DELETE USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE TABLE public.flashcard_decks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, title text);
    ALTER TABLE public.flashcard_decks ENABLE ROW LEVEL SECURITY;
    CREATE POLICY decks_public_read ON public.flashcard_decks FOR SELECT USING (true);`)
  await db.exec(await read('setup_lesson_types.sql'))

  const family = id(1), stranger = id(2)
  const freeCourse = id(11), paidCourse = id(12), familyCourse = id(13)
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${stranger}');
    INSERT INTO courses(id,slug,title,language_from,language_to) VALUES
      ('${freeCourse}','free-course','Free','en','en'),('${paidCourse}','paid-course','Paid','en','en'),('${familyCourse}','family-course','Family','en','en'),
      (gen_random_uuid(),'math-facts','Math Facts','en','en');
    INSERT INTO lessons(course_id,lesson_number,title) VALUES ('${freeCourse}',1,'One'),('${paidCourse}',1,'One'),('${familyCourse}',1,'One');
    INSERT INTO flashcard_decks(slug,title) VALUES ('math-facts','Math Facts');`)
  const person = async (user, name, role) => (await db.query(`INSERT INTO profiles(user_id,name,role) VALUES ($1,$2,$3) RETURNING id`, [user, name, role])).rows[0].id
  await person(family, 'Parent', 'parent'); const familyChild = await person(family, 'Rush', 'child')
  await person(stranger, 'Parent', 'parent'); const strangerChild = await person(stranger, 'Kid', 'child')
  const planned = async profile => (await db.query(`SELECT public.is_planned_child($1) AS v`, [profile])).rows[0].v
  assert.equal(await planned(strangerChild), true, 'before the script: every child follows a plan')

  const script = await read('setup_public_access.sql')
  await db.exec(script); await db.exec(script)
  await db.exec(`UPDATE courses SET tier = 'free' WHERE slug = 'free-course'; UPDATE courses SET tier = 'paid' WHERE slug = 'paid-course';
    INSERT INTO public.family_accounts(user_id) VALUES ('${family}');`)
  assert.equal((await db.query(`SELECT tier FROM courses WHERE slug = 'math-facts'`)).rows[0].tier, 'free', 'the five free slugs are free')
  assert.equal((await db.query(`SELECT tier FROM courses WHERE slug = 'family-course'`)).rows[0].tier, 'family', 'everything else defaults to family')
  await db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('easy-math','Easy Math','en','en'),('new-course','New','en','en')`)
  assert.deepEqual((await db.query(`SELECT slug, tier FROM courses WHERE slug IN ('easy-math','new-course') ORDER BY slug`)).rows,
    [{ slug: 'easy-math', tier: 'free' }, { slug: 'new-course', tier: 'family' }], 'a free slug seeded later starts free; a new course is family')

  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid}', false)`)
  const q = async (sql, args, role = 'authenticated') => {
    await db.exec(`SET ROLE ${role}`)
    try { return await db.query(sql, args) } finally { await db.exec('RESET ROLE') }
  }
  const slugs = result => result.rows.map(r => r.slug)
  const count = result => result.rows.length

  await as(stranger)
  assert.deepEqual(slugs(await q(`select slug from courses order by slug`)), ['easy-math', 'free-course', 'math-facts'], 'stranger sees free courses only')
  assert.equal(count(await q(`select 1 from lessons`)), 1, 'stranger sees the free course lesson only')
  assert.equal(count(await q(`select 1 from profiles`)), 2, 'own parent and child only')
  assert.equal(count(await q(`select 1 from course_assignments`)), 0, "the family's rows are invisible")
  assert.equal(count(await q(`select 1 from flashcard_decks`)), 1, 'a signed-in stranger reads the deck (free Math Facts steering)')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [strangerChild, familyCourse]), /row-level security/, 'cannot assign a family course')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [strangerChild, paidCourse]), /row-level security/, 'cannot assign a paid course')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [familyChild, freeCourse]), /row-level security/, "cannot assign to another family's child")
  await q(`insert into course_assignments values ($1,$2)`, [strangerChild, freeCourse])
  assert.equal((await q(`select is_family_account()`)).rows[0].is_family_account, false)
  assert.equal((await q(`select is_family_account($1)`, [family])).rows[0].is_family_account, false, 'a stranger cannot probe the family id')
  await assert.rejects(q(`select 1 from family_accounts`), /permission denied/, 'family_accounts has no grants')
  // A stranger who signed up before launch and had a family course ticked.
  await db.query(`INSERT INTO course_assignments VALUES ($1,$2)`, [strangerChild, familyCourse])
  assert.deepEqual(slugs(await q(`select c.slug from course_assignments a join courses c on c.id = a.course_id`)), ['free-course'], 'an old family assignment shows no course')

  await as(family)
  assert.equal(count(await q(`select 1 from courses`)), 6, 'the family sees every course')
  assert.equal(count(await q(`select 1 from lessons`)), 3)
  assert.equal(count(await q(`select 1 from flashcard_decks`)), 1)
  await q(`insert into course_assignments values ($1,$2)`, [familyChild, familyCourse])
  assert.equal((await q(`select is_family_account()`)).rows[0].is_family_account, true)
  assert.equal(await planned(strangerChild), false, 'a stranger child gets no second grade seed')
  assert.equal(await planned(familyChild), true, 'the family child still does')
  await as('')
  assert.equal(count(await q(`select 1 from flashcard_decks`, [], 'anon')), 0, 'signed out: no decks')
  assert.equal(count(await q(`select 1 from courses`, [], 'anon')), 0, 'signed out: no courses')
  assert.equal((await db.query(`select is_family_account($1)`, [family])).rows[0].is_family_account, true, 'no signed-in user (seeds): answers for any id')
  assert.equal((await db.query(`select is_family_account($1)`, [stranger])).rows[0].is_family_account, false)
  console.log('PASS: setup_public_access.sql applies twice; strangers see free courses only and assign only free courses to their own children; decks signed-in only, family_accounts closed, is_family_account answers only for the caller; the family sees everything; is_planned_child is family only')
} finally { await db.close() }
