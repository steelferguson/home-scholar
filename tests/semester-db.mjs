// Offline Postgres test for scripts/setup_semester.sql: the semester dates in
// child_settings, on top of setup_reports.sql, with every older setting as it was.
// Usage: node tests/semester-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { semesterFor } from '../src/lib/parentProgress.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'
const db = new PGlite()
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');`)
  for (const file of ['migrate_child_profiles.sql', 'setup_wallet.sql', 'daily_plan.sql', 'daily_plan_v2.sql', 'setup_reports.sql']) await db.exec(await read(file))
  const rows = async (q, args) => (await db.query(q, args)).rows
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const get = async () => (await rows('SELECT child_settings_get($1) AS s', [rush.id]))[0].s
  const set = async patch => (await rows('SELECT child_settings_set($1,$2) AS s', [rush.id, JSON.stringify(patch)]))[0].s

  // Before: the dates are refused by name, which is how the page knows to ask for this script.
  await assert.rejects(set({ semester_start: '2027-01-04' }), /Unknown setting semester_start/)
  await set({ timer_visible: true, daily_minutes_budget: 45, any_order: true })
  const sql = await read('setup_semester.sql')
  await db.exec(sql); await db.exec(sql)
  const old = { timer_visible: true, daily_minutes_budget: 45, any_order: true, grade: 2 }
  const none = { semester_start: null, semester_end: null, reading_start: null }
  assert.deepEqual(await get(), { ...old, ...none }, 'older settings kept')

  const dates = { semester_start: '2027-01-11', semester_end: '2027-05-28' }
  assert.deepEqual(await set(dates), { ...old, ...none, ...dates })
  assert.deepEqual(semesterFor(await get(), '2027-02-01'), { start: '2027-01-11', end: '2027-05-28', isDefault: false })
  assert.deepEqual(await set({ grade: 3 }), { ...old, grade: 3, ...none, ...dates }, 'one key at a time')
  for (const [bad, msg] of [[{ semester_start: 'January' }, /semester_start must be a date/], [{ semester_end: '2027-02-30' }, /semester_end must be a date/],
    [{ semester_start: 20270104 }, /must be a date/], [{ semester_end: '2027-01-11' }, /after the start/], [{ semester_start: '2027-06-01' }, /after the start/],
    [{ reading_start: 5 }, /Unknown setting reading_start/], [{ colour: 'red' }, /Unknown setting colour/],
    [{ daily_minutes_budget: 5 }, /10 to 240/], [{ timer_visible: 'yes' }, /true or false/], [{ grade: 13 }, /grade/]]) await assert.rejects(set(bad), msg)
  await assert.rejects(rows('SELECT child_settings_set($1,$2)', [rush.id, '[]']), /must be an object/)
  assert.deepEqual(await get(), { ...old, grade: 3, ...none, ...dates }, 'a refused change stores nothing')
  assert.equal((await set({ semester_start: null, semester_end: null })).semester_start, null)

  // The placement's reading start shows, and saving dates never touches it.
  await db.query(`UPDATE child_settings SET extra = extra || '{"reading_start": 41}' WHERE profile_id = $1`, [rush.id])
  assert.equal((await set(dates)).reading_start, 41)

  // Re-running setup_reports.sql, then this, keeps the saved dates.
  await db.exec(await read('setup_reports.sql')); await db.exec(sql)
  assert.equal((await get()).semester_end, '2027-05-28')
  assert.equal((await rows('SELECT child_screen_time_today($1) AS t', [rush.id]))[0].t.daily_minutes_budget, 45)

  // Ownership and grants as before.
  await as(other)
  await assert.rejects(get(), /Child profile unavailable/); await assert.rejects(set(dates), /Child profile unavailable/)
  for (const sig of ['child_settings_get(uuid)', 'child_settings_set(uuid,jsonb)']) for (const [role, ok] of [['authenticated', true], ['anon', false]]) {
    assert.equal((await rows('SELECT has_function_privilege($1,$2,$3) AS ok', [role, sig, 'EXECUTE']))[0].ok, ok, `${role} ${sig}`)
  }
  console.log('semester-db: all checks passed')
} finally { await db.close() }
