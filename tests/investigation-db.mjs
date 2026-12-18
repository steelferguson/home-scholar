// Exercises scripts/setup_investigation_log.sql on a real Postgres engine
// (PGlite): after setup_review.sql it widens the work_items kind check to
// 'investigation', keeps the old kinds and rows, is safe to re-run (also
// after setup_review.sql runs again), and refuses to run without work_items.
// No credentials, no network.
// Usage: node tests/investigation-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { investigationRow } from '../src/lib/investigation.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')

async function base(db) {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
}
const family = '00000000-0000-4000-8000-000000000001'
const course = '00000000-0000-4000-8000-000000000003', lesson = '00000000-0000-4000-8000-000000000004'

// 1. Without work_items it refuses, changing nothing.
{
  const db = new PGlite()
  try {
    await base(db)
    await assert.rejects(db.exec(await read('setup_investigation_log.sql')), /setup_review\.sql first/)
  } finally { await db.close() }
}

// 2. The full flow.
const db = new PGlite()
try {
  await base(db)
  await db.exec(`INSERT INTO auth.users VALUES ('${family}');
    INSERT INTO courses(id,slug,title,language_from,language_to) VALUES ('${course}','science-2','Science','English','English');
    INSERT INTO lessons(id,course_id,lesson_number,title) VALUES ('${lesson}','${course}',3,'Heating and Cooling');`)
  const review = await read('setup_review.sql')
  await db.exec(review)
  await db.exec(`SELECT set_config('test.uid', '${family}', false)`)
  const [rush] = (await db.query(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])).rows
  await db.query(`INSERT INTO work_items(profile_id,kind,mode,title) VALUES ($1,'reading_log','typed','Frog and Toad')`, [rush.id])
  await assert.rejects(db.query(`INSERT INTO work_items(profile_id,kind,mode) VALUES ($1,'investigation','typed')`, [rush.id]), /check/i, 'not allowed before the script')

  const script = await read('setup_investigation_log.sql')
  await db.exec(script); await db.exec(script)
  await db.exec(review) // setup_review.sql again must not undo it
  await db.exec(script)

  const row = investigationRow(rush.id, lesson, { activity: { title: 'Melt Race', predict: 'Which ice cube will melt first?', talk: 'Why?' }, predicted: 'The one in the sun', happened: 'The sunny one melted first', drew: true })
  const [saved] = (await db.query(`INSERT INTO work_items(profile_id,lesson_id,kind,mode,title,prompt,body,planner,checklist)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [row.profile_id, row.lesson_id, row.kind, row.mode, row.title, row.prompt, row.body, JSON.stringify(row.planner), JSON.stringify(row.checklist)])).rows
  assert.equal(saved.kind, 'investigation'); assert.equal(saved.mode, 'typed'); assert.equal(saved.title, 'Science log: Melt Race')
  assert.deepEqual(saved.checklist, [{ item: 'I drew it on paper', checked: true }])
  for (const kind of ['writing', 'short_response', 'reading_log']) await db.query(`INSERT INTO work_items(profile_id,kind,mode) VALUES ($1,$2,'typed')`, [rush.id, kind])
  await assert.rejects(db.query(`INSERT INTO work_items(profile_id,kind,mode) VALUES ($1,'essay','typed')`, [rush.id]), /check/i, 'other kinds still refused')

  const [reviewed] = (await db.query(`SELECT * FROM review_work_item($1,'🧠','Great prediction!')`, [saved.id])).rows
  assert.equal(reviewed.sticker, '🧠'); assert.ok(reviewed.reviewed_at)
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM work_items`)).rows[0].n, 5, 'older rows kept')
  console.log('PASS: investigation kind added (twice, and after setup_review.sql re-runs), old kinds and rows kept, reviewable')
} finally { await db.close() }
