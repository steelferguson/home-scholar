// Offline Postgres test for scripts/README.md: applies both ordered lists of
// SQL scripts there, in that order, twice (run-once scripts once), on PGlite,
// and checks the result: every second grade course seeded, assigned only to
// the child on a daily plan, and the default day built from the new courses
// with only the Math Facts steps paying.
//   A. the production database: the scripts already run (July to December),
//      a family with a five-slot day under way, then the "run now" list.
//   B. a fresh database: the whole list.
// The lists are read from scripts/README.md, so the page and this test agree.
// The two July profile scripts are not in this repo; a stand-in creates the
// three tables the later scripts use from them, with the live policies.
// A second account (a stranger, not in family_accounts) with one child signs
// up early and must end with no course assigned.
// Usage: node tests/full-setup-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile, access, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { checkFamilyLedger } from './family-ledger-db.mjs'
import { checkLessonAgent } from './lesson-agent-db.mjs'
import { DEFAULT_PLAN } from '../src/lib/dailyPlan.js'
import { PLAN_ORDER } from '../src/lib/planOrder.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const scriptUrl = file => new URL(`../scripts/${file}`, import.meta.url)
const read = file => readFile(scriptUrl(file), 'utf8')
const exists = file => access(scriptUrl(file)).then(() => true, () => false)
const family = '00000000-0000-4000-8000-000000000001', stranger = '00000000-0000-4000-8000-000000000002'

// ---- The lists in scripts/README.md ----
const readme = await read('README.md')
const section = (from, to) => readme.slice(readme.indexOf(from), to ? readme.indexOf(to) : undefined)
const numbered = text => [...text.matchAll(/^(\d+)\. `([\w.]+)`(.*)$/gm)].map(m => ({ n: Number(m[1]), file: m[2], once: /\(run once\)/.test(m[3]) }))
const runNow = numbered(section('Run now, in this order', '## B. A fresh database'))
const fresh = numbered(section('## B. A fresh database', '## Not in either list'))
const alreadyRun = [...section('Already run', 'Run now, in this order').matchAll(/`([\w.]+\.sql)`/g)].map(m => m[1])
for (const list of [runNow, fresh]) assert.deepEqual(list.map(x => x.n), list.map((_, i) => i + 1), 'numbered 1, 2, 3, ...')
assert.ok(runNow.length >= 34 && fresh.length >= 54)

// Every .sql in scripts/ is in a list (or named as not in one), and every
// listed file exists unless it is one of the July scripts.
const JULY = ['setup_profiles.sql', 'setup_learning_plans.sql']
const { readdirSync } = await import('node:fs')
const allSql = readdirSync(new URL('../scripts/', import.meta.url)).filter(f => f.endsWith('.sql'))
for (const file of allSql) {
  assert.ok(fresh.some(x => x.file === file) || file === 'diagnose_2026_11_14.sql', `${file} is in the fresh list`)
  assert.ok(runNow.some(x => x.file === file) || alreadyRun.includes(file) || file === 'diagnose_2026_11_14.sql', `${file} is run or listed as already run in production`)
}
for (const { file } of fresh) assert.ok(JULY.includes(file) || await exists(file), `${file} exists`)
// Ordering traps the README states, checked on the lists themselves.
const at = (list, file) => list.findIndex(x => x.file === file)
for (const list of [runNow, fresh]) {
  const seeds = list.filter(x => /^seed_/.test(x.file) && !['seed_visual_lessons.sql', 'seed_kids_course_assignments.sql', 'seed_math_facts.sql', 'seed_starter_courses.sql'].includes(x.file) && !/^seed_(communication|ai_|coding|llm|mle|pipeline|practical|pytorch|reddit)/.test(x.file))
  for (const s of seeds) assert.ok(at(list, 'setup_lesson_types.sql') < at(list, s.file), `setup_lesson_types.sql before ${s.file}`)
  assert.ok(at(list, 'daily_plan_v2.sql') < at(list, 'setup_skills.sql') && at(list, 'setup_skills.sql') < at(list, 'setup_checkpoints.sql'))
  assert.ok(at(list, 'seed_math_ideas.sql') < at(list, 'seed_math_ideas_2.sql'))
  assert.deepEqual(list.filter(x => /^seed_reading/.test(x.file)).map(x => x.file), ['seed_reading.sql', 'seed_reading_2.sql', 'seed_reading_3.sql', 'seed_reading_4.sql', 'seed_reading_5.sql',
    'seed_reading_6.sql', 'seed_reading_skills.sql', 'seed_reading_stories.sql'])
  assert.ok(at(list, 'seed_math_practice.sql') < at(list, 'seed_math_practice_2.sql'))
  assert.ok(at(list, 'seed_grammar_writing.sql') < at(list, 'seed_grammar_writing_2.sql'))
  for (const dep of ['seed_science.sql', 'seed_social.sql']) assert.ok(at(list, dep) < at(list, 'seed_science_social_practice.sql'), dep)
  for (const dep of ['setup_review.sql', 'setup_skills.sql']) assert.ok(at(list, dep) < at(list, 'setup_review_rating.sql'), dep)
  assert.ok(at(list, 'setup_review.sql') < at(list, 'setup_investigation_log.sql'))
  assert.ok(at(list, 'setup_investigation_log.sql') < at(list, 'setup_paper_photos.sql'))
  for (const dep of ['daily_plan_v2.sql', 'setup_checkpoints.sql', 'seed_math_practice_2.sql', 'seed_grammar_writing_2.sql', 'seed_science_social_practice.sql',
    'seed_math_facts_2.sql', 'seed_math_ideas_2.sql', 'seed_enrichment.sql', ...list.map(x => x.file).filter(f => /^seed_reading/.test(f))]) assert.ok(at(list, dep) < at(list, 'setup_plan_order.sql'), dep)
  for (const dep of ['daily_plan_v2.sql', 'setup_skills.sql', 'setup_review.sql', 'setup_reading.sql']) assert.ok(at(list, dep) < at(list, 'setup_engagement.sql'), dep)
  for (const s of list.filter(x => /^seed_/.test(x.file) && x.file !== 'seed_visual_lessons.sql')) assert.ok(at(list, 'setup_public_access.sql') < at(list, s.file), `setup_public_access.sql before ${s.file}`)
}
assert.ok(at(fresh, 'daily_plan.sql') < at(fresh, 'daily_plan_v2.sql'))
assert.equal(at(runNow, 'daily_plan.sql'), -1, 'production never runs daily_plan.sql again')
assert.deepEqual(fresh.filter(x => x.once).map(x => x.file), ['setup_db.sql', 'migrate_visual_lessons.sql', 'daily_plan.sql'])

// ---- Helpers ----
async function start() {
  const db = new PGlite()
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('test.jwt', true), '')::jsonb, '{}'::jsonb) $$;
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    INSERT INTO auth.users VALUES ('${family}'),('${stranger}');`)
  return db
}
// Stand-in for the July scripts (branch profiles-flashcards-wip): the three
// tables later scripts read, with the keys they rely on and the policies live
// on production (read 2026-12-22). The assignment policies read profiles,
// which migrate_child_profiles.sql makes here, so they are added after it.
const july = db => db.exec(`
  CREATE TABLE IF NOT EXISTS public.course_assignments (profile_id uuid NOT NULL, course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (profile_id, course_id));
  ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
  CREATE TABLE IF NOT EXISTS public.flashcard_decks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, title text, description text,
    category text, card_count integer, sort_order integer);
  ALTER TABLE public.flashcard_decks ENABLE ROW LEVEL SECURITY;
  DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_policies WHERE tablename = 'flashcard_decks') THEN
      CREATE POLICY decks_public_read ON public.flashcard_decks FOR SELECT USING (true);
    END IF;
  END $$;
  CREATE TABLE IF NOT EXISTS public.flashcard_progress (profile_id uuid, deck_id uuid, card_key text, misses integer DEFAULT 0,
    PRIMARY KEY (profile_id, deck_id, card_key));`)
const own = `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())`
const julyAssignmentPolicies = db => db.exec(`DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_policies WHERE tablename = 'course_assignments') THEN
    CREATE POLICY assignments_select_own ON public.course_assignments FOR SELECT USING (${own});
    CREATE POLICY assignments_insert_own ON public.course_assignments FOR INSERT WITH CHECK (${own});
    CREATE POLICY assignments_delete_own ON public.course_assignments FOR DELETE USING (${own});
  END IF;
END $$;`)
// Production ran the two kids seeds before setup_public_access.sql existed,
// so its history replays them as they were then: every child, no family check.
const FAMILY_ONLY = ' AND public.is_family_account(p.user_id)'
const apply = async (db, file, log, { historic = false } = {}) => {
  if (JULY.includes(file)) { await july(db); log.push(file); return }
  let sql = await read(file)
  if (historic) sql = sql.replace(FAMILY_ONLY, '')
  try { await db.exec(sql) } catch (error) { throw new Error(`${file}: ${error.message}`) }
  if (file === 'migrate_child_profiles.sql') await julyAssignmentPolicies(db)
  // Steel adds the family account straight after the script (its header).
  if (file === 'setup_public_access.sql') await db.query(`INSERT INTO public.family_accounts(user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [family])
  log.push(file)
}
// The stranger's child, as the open web sign-up made it (migrate_child_profiles.sql
// gives every account its parent profile).
const addStranger = db => db.query(`INSERT INTO profiles(user_id,name,role) SELECT $1,'Stranger kid','child'
  WHERE NOT EXISTS (SELECT FROM profiles WHERE user_id = $1 AND role = 'child')`, [stranger])
const strangerAssignments = async db => {
  const [{ kids, n }] = await rows(db, `SELECT count(DISTINCT p.id)::int AS kids, count(a.course_id)::int AS n FROM profiles p
    LEFT JOIN course_assignments a ON a.profile_id = p.id WHERE p.user_id = $1 AND p.role = 'child'`, [stranger])
  assert.equal(kids, 1, 'the stranger has a child')
  return n
}
const rows = async (db, q, args) => (await db.query(q, args)).rows
const as = (db, uid) => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
const profile = async (db, name) => (await rows(db, `SELECT id FROM profiles WHERE name=$1`, [name]))[0]?.id
const addChild = (db, name) => db.query(`INSERT INTO profiles(user_id,name,role) SELECT $1,$2,'child' WHERE NOT EXISTS (SELECT FROM profiles WHERE name=$2)`, [family, name])

const GRADE2 = { 'math-facts': 8, 'math-strategies': 7, 'times-tables': 14, 'math-ideas': 52, 'math-practice': 85, 'reading-2': 120, 'reading-skills': 13, 'reading-stories': 30,
  'word-work-2': 36, 'grammar-2': 36, 'grammar-ideas': 17, 'writing-2': 42, 'science-2': 20, 'science-practice': 31, 'social-2': 20, 'social-practice': 33,
  'mind-quest': 12, 'typing-1': 16, 'money-smart': 6, checkups: 4 }
const NEW_COURSES = Object.keys(GRADE2).filter(s => s !== 'math-facts')
const isoDow = day => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1

// Audio rows depend on separate storage uploads. Check every bundled course
// in both directions, including starter, optional and adult material.
async function checkInventory(db) {
  const root = new URL('../public/content/', import.meta.url)
  const dirs = (await readdir(root, { withFileTypes: true })).filter(d => d.isDirectory() && d.name !== 'skills')
  const catalog = await rows(db, "SELECT slug, audience, lesson_count FROM courses ORDER BY slug")
  const kids = { ...GRADE2, 'writing-print': 28, 'easy-math': 2, 'spanish-easy': 4,
    'spanish-kids-1': 3, 'sight-words': 8, 'jiu-jitsu': 34 }
  assert.deepEqual(Object.fromEntries(catalog.filter(c => c.audience === 'kids').map(c => [c.slug, c.lesson_count])), kids)
  assert.deepEqual(catalog.filter(c => !dirs.some(d => d.name === c.slug)).map(c => c.slug),
    ['czech-2', 'english-connect-1', 'spanish-1'])
  for (const { name } of dirs) {
    const course = catalog.find(c => c.slug === name)
    assert.ok(course, name)
    const files = (await readdir(new URL(name + '/', root))).filter(f => f.endsWith('.json')).sort()
    assert.equal(files.length, course.lesson_count, name)
    const lessons = await rows(db, `SELECT lesson_number, content_url, lesson_type FROM lessons l
      JOIN courses c ON c.id=l.course_id WHERE c.slug=$1 ORDER BY lesson_number`, [name])
    assert.equal(lessons.length, files.length, name)
    for (const [i, lesson] of lessons.entries()) {
      const file = 'lesson_' + String(i + 1).padStart(2, '0') + '.json'
      assert.equal(lesson.lesson_number, i + 1)
      assert.equal(lesson.content_url, '/content/' + name + '/' + file)
      const content = JSON.parse(await readFile(new URL(name + '/' + file, root), 'utf8'))
      assert.equal(content.type, lesson.lesson_type, lesson.content_url)
      if (name === 'math-facts') assert.equal(content.questions, 20)
    }
  }
}

async function checkWeekend(db, id) {
  await db.exec('BEGIN')
  await as(db, family)
  const slots = ['Weekday', 'Math worksheet #23', 'Reading passage #1'].map((title, i) =>
    ({ kind: 'offline', config: { title, iso_days: i ? [5 + i] : [1,2,3,4,5] } }))
  await db.query('SELECT save_plan_template($1,$2)', [id, JSON.stringify(slots)])
  for (const [i, day] of ['2027-01-15','2027-01-16','2027-01-17'].entries()) {
    await db.query('SELECT plan_build_steps($1,$2::date)', [id, day])
    assert.deepEqual(await rows(db, 'SELECT title,paid FROM child_daily_steps WHERE profile_id=$1 AND school_day=$2', [id,day]),
      [{ title: slots[i].config.title, paid: false }])
  }
  await db.exec('ROLLBACK')
}

// What every finished setup must hold.
async function check(db, label) {
  const counts = Object.fromEntries((await rows(db, `SELECT c.slug, count(l.id)::int AS n FROM courses c JOIN lessons l ON l.course_id=c.id
    WHERE c.slug = ANY($1) GROUP BY c.slug`, [Object.keys(GRADE2)])).map(r => [r.slug, r.n]))
  assert.deepEqual(counts, GRADE2, `${label}: every second grade course with all its lessons`)
  assert.equal((await rows(db, `SELECT lesson_count FROM courses WHERE slug='math-ideas'`))[0].lesson_count, 52, `${label}: math-ideas lesson_count`)
  for (const [slug, n] of Object.entries(GRADE2).filter(([slug]) => slug !== 'math-facts'))
    assert.equal((await rows(db, `SELECT lesson_count FROM courses WHERE slug=$1`, [slug]))[0].lesson_count, n, `${label}: ${slug} lesson_count`)
  const tracing = await rows(db, `SELECT l.lesson_number, l.content_url, l.lesson_type FROM courses c
    JOIN lessons l ON l.course_id=c.id WHERE c.slug='writing-print' AND c.audience='kids' AND c.tier='family' ORDER BY l.lesson_number`)
  assert.equal(tracing.length, 28)
  for (const [i, lesson] of tracing.entries()) {
    assert.equal(lesson.lesson_type, 'handwriting')
    assert.equal(lesson.content_url, `/content/writing-print/lesson_${String(i + 1).padStart(2, '0')}.json`)
  }
  assert.equal((await rows(db, "SELECT FROM course_assignments a JOIN courses c ON c.id=a.course_id WHERE c.slug='writing-print'")).length, 0)
  // Tiers: the five free courses, everything else family (some are seeded after setup_public_access.sql).
  assert.deepEqual((await rows(db, `SELECT slug FROM courses WHERE tier = 'free' ORDER BY slug`)).map(r => r.slug),
    ['easy-math', 'math-facts', 'spanish-easy', 'spanish-kids-1', 'times-tables'], `${label}: the free courses`)
  assert.equal((await rows(db, `SELECT count(*)::int AS n FROM courses WHERE tier <> 'free' AND tier <> 'family'`))[0].n, 0, `${label}: no paid course`)
  assert.deepEqual(await rows(db, `SELECT slug, tier FROM flashcard_decks ORDER BY slug`),
    [{ slug: 'math-facts', tier: 'free' }, { slug: 'spelling-2', tier: 'family' }], `${label}: only the math-facts deck is free`)
  // Plan order: set for the listed lessons only (a course not seeded is skipped), and the kind check keeps investigation and paper.
  const seeded = new Set((await rows(db, 'SELECT slug FROM courses')).map(r => r.slug))
  const ordered = Object.entries(PLAN_ORDER).filter(([slug]) => seeded.has(slug)).reduce((n, [, table]) => n + Object.keys(table).length, 0)
  assert.equal((await rows(db, `SELECT count(*)::int AS n FROM lessons WHERE plan_order IS NOT NULL`))[0].n, ordered, `${label}: plan_order values`)
  assert.match((await rows(db, `SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname='work_items_kind_check'`))[0].d, /investigation.*paper/)
  const check = (await rows(db, `SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conrelid='public.lessons'::regclass AND contype='c' AND pg_get_constraintdef(oid) ILIKE '%lesson_type%'`))
  assert.equal(check.length, 1, JSON.stringify(check))
  for (const t of ['reading_passage', 'skill_practice', 'word_work', 'writing_prompt', 'cog_practice', 'typing_practice', 'checkpoint']) assert.match(check[0].d, new RegExp(t), `${label}: ${t} allowed`)
  // Assignments: the second grader gets every new course; the free-choice children none.
  const assigned = async name => (await rows(db, `SELECT c.slug FROM course_assignments a JOIN courses c ON c.id=a.course_id JOIN profiles p ON p.id=a.profile_id
    WHERE p.name=$1 ORDER BY 1`, [name])).map(r => r.slug)
  const rush = await assigned('Rush')
  for (const slug of NEW_COURSES) assert.ok(rush.includes(slug), `${label}: Rush has ${slug}`)
  for (const name of ['Jett', 'Zinc']) {
    const mine = await assigned(name)
    assert.deepEqual(mine.filter(s => NEW_COURSES.includes(s)), [], `${label}: ${name} (free choice) gets no second grade course`)
  }
  assert.deepEqual((await assigned('Jett')).filter(s => ['easy-math', 'spanish-easy', 'sight-words'].includes(s)), ['easy-math', 'sight-words', 'spanish-easy'], 'Jett keeps his courses')
  // Functions that later scripts replace are the replaced versions.
  const src = async name => (await rows(db, `SELECT prosrc FROM pg_proc WHERE proname=$1`, [name]))[0].prosrc
  assert.match(await src('plan_build_steps'), /plan_review_lesson/, `${label}: setup_skills.sql's plan_build_steps`)
  assert.match(await src('plan_next_lesson'), /reading_start/, `${label}: setup_checkpoints.sql's plan_next_lesson`)
  assert.match(await src('plan_next_lesson'), /plan_order/, `${label}: plan_next_lesson orders by plan_order`)
  assert.match(await src('plan_build_steps'), /plan_slot_lesson/)
  assert.match(await src('plan_review_lesson'), /placement->'source'/)
}

// A school week of default days for a child with no template, built straight
// from plan_build_steps() for fixed days (Mon 2027-01-11 to Fri 2027-01-15).
async function week(db, id) {
  const days = ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15']
  const out = {}
  for (const day of days) {
    await db.query('SELECT plan_build_steps($1,$2::date)', [id, day])
    out[day] = await rows(db, `SELECT s.slot, s.kind, s.label, s.course_slug, l.lesson_number, s.paid, s.form, s.title
      FROM child_daily_steps s LEFT JOIN lessons l ON l.id=s.lesson_id WHERE s.profile_id=$1 AND s.school_day=$2::date ORDER BY s.slot`, [id, day])
  }
  return out
}
// Mon to Fri: math, practice, reading, words, explore. Practice opens with
// Math Strategies 1; Tuesday's math slot is practice and its practice slot
// Writing. Grammar days (Tue, Fri) open
// with Grammar Ideas lesson 1 (plan order before grammar round 1); science
// (Mon, Tue) and social studies (Wed, Thu) open with concept lesson 1 (their
// first round comes after concept lesson 2); Friday's enrichment group starts with
// Mind Quest (nothing planned from it yet, first in the group).
const ROTATE = { 1: ['math-ideas', 'math-strategies', 'reading-skills', 'word-work-2', 'science-2'], 2: ['math-strategies', 'writing-2', 'reading-2', 'grammar-ideas', 'science-2'],
  3: ['math-ideas', 'math-strategies', 'reading-skills', 'word-work-2', 'social-2'], 4: ['math-ideas', 'math-strategies', 'reading-2', 'writing-2', 'social-2'],
  5: ['math-ideas', 'math-strategies', 'reading-skills', 'grammar-ideas', 'mind-quest'] }
function checkWeek(days, label) {
  for (const [day, steps] of Object.entries(days)) {
    const [math, practice, reading, words, explore] = ROTATE[isoDow(day)]
    assert.deepEqual(steps.map(s => [s.kind, s.course_slug, s.paid]), [
      ['course_lesson', 'checkups', false],
      ['course_lesson', 'math-facts', true], ['course_lesson', 'math-facts', true], ['course_lesson', 'math-facts', true], ['course_lesson', 'math-facts', true],
      ['rotate', math, false], ['rotate', practice, false], ['rotate', reading, false], ['rotate', words, false], ['rotate', explore, false],
      ['offline', null, false], ['offline', null, false],
    ], `${label} ${day}: the default day (review has nothing due)`)
    // Writing days: sentence building (writing-2 lesson 37) comes first by plan order.
    for (const s of steps.filter(s => s.course_slug === 'writing-2')) assert.equal(s.lesson_number, 37, `${label} ${day}: writing starts with Build a Sentence`)
    assert.deepEqual(steps.filter(s => s.paid).map(s => s.lesson_number), [1, 2, 3, 3], 'the four paid Math Facts sets')
    assert.deepEqual(steps.filter(s => s.kind === 'offline').map(s => [s.label, s.form]), [['Reading time', 'reading_log'], ['Handwriting', null]])
    assert.deepEqual([steps[0].label, steps[0].lesson_number], ['Getting started', 1])
  }
  // Nothing was finished this week, so the check-up (unfinished)
  // is offered again each day and reading stays on passage 1.
  assert.deepEqual(Object.values(days).map(s => s[7].lesson_number), [1, 1, 1, 1, 1], 'nothing finished yet: Detective 1 and passage 1')
}

// Today through the real RPCs: only Math Facts pays.
async function today(db, id) {
  await as(db, family)
  const steps = await rows(db, 'SELECT * FROM daily_plan($1)', [id])
  const receipts = []
  for (const s of steps) {
    if (s.kind === 'offline') {
      const [entry] = await rows(db, 'SELECT * FROM offline_review_queue($1) WHERE slot=$2', [id,s.slot])
      await db.exec(`SELECT set_config('test.jwt',jsonb_build_object('amr',jsonb_build_array(
        jsonb_build_object('method','password','timestamp',extract(epoch FROM now())::bigint)))::text,false)`)
      await db.query("SELECT review_offline_step($1,$2,0,'approve')",[id,entry.step_id])
      await db.exec('RESET test.jwt')
    }
    receipts.push((await rows(db, 'SELECT * FROM finish_daily_step($1,$2,$3,$4)', [id, s.school_day, s.slot, s.lesson_id]))[0])
  }
  await as(db, null)
  assert.deepEqual(steps.map((s, i) => [s.slug, receipts[i].kind === 'unpaid' ? 0 : receipts[i].cents]).filter(([, c]) => c > 0).map(([s]) => s), ['math-facts', 'math-facts', 'math-facts', 'math-facts'])
  assert.ok(receipts.every((r, i) => (steps[i].paid ? r.kind === 'practice' && r.cents === 10 : r.kind === 'unpaid' && r.cents === 0)), JSON.stringify(receipts))
  assert.equal(receipts.at(-1).earned_today, 40)
  return steps
}

async function enrolFixtures(db) {
  await addChild(db, 'Jett')
  for (const [setting, name] of [['choice', 'Zinc'], ['starter', 'Jett'], ['sport', 'Rush']]) {
    await db.query("select set_config($1, $2, false)", ['scholar.' + setting + '_profile', await profile(db, name)])
  }
}

// ---- B. Fresh database ----
{
  const db = await start()
  try {
    const log = []
    for (const pass of [1, 2]) {
      for (const { file, once } of fresh) {
        if (once && pass === 2) continue
        // The family signs up and adds the children before the family scripts.
        if (file === 'free_choice.sql' && pass === 1) {
          await db.query(`INSERT INTO profiles(user_id,name,role) SELECT $1,'Parent','parent' WHERE NOT EXISTS (SELECT FROM profiles WHERE role='parent')`, [family])
          await addChild(db, 'Rush'); await addChild(db, 'Zinc'); await enrolFixtures(db)
        }
        await apply(db, file, log)
        if (file === 'migrate_child_profiles.sql' && pass === 1) await addStranger(db)
      }
      await check(db, `fresh, pass ${pass}`)
      assert.equal(await strangerAssignments(db), 0, `fresh, pass ${pass}: the stranger's child gets no course`)
    }
    assert.equal(log.length, fresh.length * 2 - 3)
    const rush = await profile(db, 'Rush')
    await checkInventory(db)
    await checkWeekend(db, rush)
    checkWeek(await week(db, rush), 'fresh')
    await db.exec('DELETE FROM child_daily_steps')
    const steps = await today(db, rush)
    assert.equal(steps[0].slug, 'checkups')
    assert.equal(steps.length, 12, 'every default slot but the review (nothing due)')
    // Finished once: the check-up is not offered again.
    await db.exec(`UPDATE child_daily_steps SET school_day = school_day - 1`)
    await as(db, family)
    const next = await rows(db, 'SELECT * FROM daily_plan($1)', [rush])
    await as(db, null)
    assert.ok(!next.some(s => s.slug === 'checkups'), 'the placement check does not come back')
    assert.equal(next.find(s => ['reading-2', 'reading-skills'].includes(s.slug)).lesson_number, 2, 'reading moves on (Detective or passage, by weekday)')
    await checkLessonAgent(db, family, stranger, rush, await profile(db, 'Zinc'))
    await addChild(db, 'Wallet fixture')
    const walletChild = await profile(db, 'Wallet fixture')
    await db.query('INSERT INTO course_assignments(profile_id,course_id) SELECT $1,course_id FROM course_assignments WHERE profile_id=$2', [walletChild, rush])
    await checkFamilyLedger(db, family, stranger, walletChild, await profile(db, 'Zinc'))
    await db.exec('RESET ROLE')
    await addChild(db, 'Ramp fixture')
    const ramp = await profile(db, 'Ramp fixture')
    const math = [7, 8, 7, 1, 2]
    for (const [i, lesson_number] of math.entries()) {
      const config = {course:'math-facts', lesson_number, ...(i === 4 ? {math_ramp_from:'2027-01-02'} : {})}
      await db.query("INSERT INTO daily_plan_templates(profile_id,position,kind,config,paid) VALUES ($1,$2,'course_lesson',$3,true)", [ramp,i+1,JSON.stringify(config)])
    }
    // A missed set, a skipped set and an off day must not cause promotion.
    for (const n of [2,3,4,6,7,8]) {
      const d = '2027-01-0' + n
      await db.query('SELECT plan_build_steps($1,$2)', [ramp,d])
      const sets = await rows(db, 'SELECT l.lesson_number FROM child_daily_steps s JOIN lessons l ON s.lesson_id=l.id WHERE s.profile_id=$1 AND s.school_day=$2 AND s.paid ORDER BY slot', [ramp,d])
      assert.deepEqual(sets.map(x=>x.lesson_number), n === 8 ? math : math.slice(0,4))
      await db.query('UPDATE child_daily_steps SET completed=true,completed_at=now() WHERE profile_id=$1 AND school_day=$2 AND slot <= $3', [ramp,d,n === 3 || n === 4 ? 3 : 4])
      if (n === 4) await db.query('UPDATE child_daily_steps SET skipped=true WHERE profile_id=$1 AND school_day=$2 AND slot=4',[ramp,d])
    }
    console.log('PASS: regular subtraction starts after three full prior math days')
    console.log(`PASS: fresh database, ${fresh.length} scripts from scripts/README.md applied twice (${fresh.filter(x => x.once).length} run once): every second grade course seeded and assigned only to the child on a plan; default week rotates by weekday; only the four Math Facts sets pay`)
  } finally { await db.close() }
}

// ---- A. Production database ----
{
  const db = await start()
  try {
    const log = []
    const history = ['setup_db.sql', 'migrate_visual_lessons.sql', 'seed_visual_lessons.sql', ...JULY, 'migrate_child_profiles.sql',
      'seed_kids_course_assignments.sql', 'seed_math_facts.sql', 'setup_wallet.sql', 'free_choice.sql', 'seed_starter_courses.sql', 'daily_plan.sql']
    for (const file of alreadyRun) assert.ok(history.includes(file) || /^seed_/.test(file), `${file}: already-run list`)
    for (const file of history) {
      if (file === 'free_choice.sql') { await db.query(`INSERT INTO profiles(user_id,name,role) VALUES ($1,'Rush','child'),($1,'Zinc','child')`, [family]) }
      if (file === 'free_choice.sql') await enrolFixtures(db)
      await apply(db, file, log, { historic: true })
    }
    for (const file of alreadyRun.filter(f => !history.includes(f))) await apply(db, file, log)
    await addStranger(db)
    // The five-slot day under way: two Math Facts sets done.
    const rush = await profile(db, 'Rush')
    await as(db, family)
    const old = await rows(db, 'SELECT * FROM daily_plan($1)', [rush])
    assert.equal(old.length, 5)
    for (const s of old.slice(0, 2)) await db.query('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [rush, s.school_day, s.slot, s.lesson_id])
    await as(db, null)
    for (const pass of [1, 2]) {
      for (const { file } of runNow) await apply(db, file, log)
      await check(db, `production, pass ${pass}`)
      assert.equal(await strangerAssignments(db), 0, `production, pass ${pass}: the stranger's child gets no course`)
    }
    await as(db, family)
    const kept = await rows(db, 'SELECT * FROM daily_plan($1)', [rush])
    await as(db, null)
    assert.deepEqual(kept.map(s => [s.slot, s.slug, s.lesson_number, s.completed, s.paid]), [
      [1, 'math-facts', 1, true, true], [2, 'math-facts', 2, true, true], [3, 'math-facts', 3, false, true], [4, 'math-facts', 3, false, true],
      [5, 'spanish-kids-1', 1, false, false],
    ], 'today\'s five-slot day is kept; the unfinished Spanish step is unpaid')
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM wallet_entries'))[0].n, 2, 'two paid sets so far')
    // From the next day the default second grade day.
    await db.exec('UPDATE child_daily_steps SET school_day = school_day - 1')
    await db.exec(`UPDATE wallet_entries SET created_at = created_at - interval '1 day'`)
    checkWeek(await week(db, rush), 'production')
    await db.exec(`DELETE FROM child_daily_steps WHERE school_day > '2027-01-01'`)
    const steps = await today(db, rush)
    assert.deepEqual(steps.slice(0, 5).map(s => s.slug), ['checkups', 'math-facts', 'math-facts', 'math-facts', 'math-facts'])
    // The JS default plan is what the SQL builds from.
    assert.equal(steps.length, DEFAULT_PLAN.length - 1, 'every default slot but the review (nothing due)')
    console.log(`PASS: production database, history then the ${runNow.length} "run now" scripts twice: today's five-slot day kept, then the default second grade day; free-choice children untouched; only Math Facts pays`)
  } finally { await db.close() }
}
