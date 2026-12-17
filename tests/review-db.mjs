// Exercises scripts/setup_review.sql on a real Postgres engine (PGlite), with
// auth.uid() stubbed from a session setting. No credentials, no network.
// Usage: node tests/review-db.mjs [/abs/path/package.json with @electric-sql/pglite]
// PGlite runs as a superuser, so RLS policies are not exercised here; the
// functions' own family checks are.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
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

const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'
const course = '00000000-0000-4000-8000-000000000003', lesson = '00000000-0000-4000-8000-000000000004'

// 1. Without reading_responses: applies twice, skips the short response function.
{
  const db = new PGlite()
  try {
    await base(db)
    const review = await read('setup_review.sql')
    await db.exec(review); await db.exec(review)
    const fns = (await db.query(`SELECT proname FROM pg_proc WHERE proname LIKE 'review_%' ORDER BY 1`)).rows.map(r => r.proname)
    assert.deepEqual(fns, ['review_work_item'])
  } finally { await db.close() }
}

// 2. With reading: the full flow.
const db = new PGlite()
try {
  await base(db)
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');
    INSERT INTO courses(id,slug,title,language_from,language_to) VALUES ('${course}','reading-2','Reading','English','English');
    INSERT INTO lessons(id,course_id,lesson_number,title) VALUES ('${lesson}','${course}',1,'The Pancake Surprise');`)
  await db.exec(await read('setup_reading.sql'))
  const review = await read('setup_review.sql')
  await db.exec(review); await db.exec(review)
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  await as(family)
  const [rush] = (await db.query(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])).rows

  // A writing piece, as WritingPromptLesson inserts it.
  const [item] = (await db.query(`INSERT INTO work_items(profile_id,lesson_id,kind,mode,title,prompt,planner,checklist)
    VALUES ($1,$2,'writing','paper','My Robot','Write about a robot.','[{"label":"First","text":"it wakes up"}]','[]') RETURNING *`, [rush.id, lesson])).rows
  assert.equal(item.reviewed_at, null)
  await assert.rejects(db.query(`INSERT INTO work_items(profile_id,kind,mode) VALUES ($1,'essay','typed')`, [rush.id]), /check/i, 'kind is checked')
  await assert.rejects(db.query(`INSERT INTO work_items(profile_id,kind,mode) VALUES ($1,'writing','pen')`, [rush.id]), /check/i, 'mode is checked')

  const [reviewed] = (await db.query(`SELECT * FROM review_work_item($1,'🌟','Great robot!')`, [item.id])).rows
  assert.equal(reviewed.sticker, '🌟'); assert.equal(reviewed.parent_note, 'Great robot!'); assert.ok(reviewed.reviewed_at)
  const [again] = (await db.query(`SELECT * FROM review_work_item($1,'',' ')`, [item.id])).rows
  assert.equal(again.sticker, null, 'an empty sticker clears it'); assert.equal(again.parent_note, null)

  // A short response from reading_responses.
  const [resp] = (await db.query(`INSERT INTO reading_responses(profile_id,lesson_id,question_id,question_type,response)
    VALUES ($1,$2,'q6','short_response','I would add syrup.') RETURNING id`, [rush.id, lesson])).rows
  const [sr] = (await db.query(`SELECT * FROM review_short_response($1,'😂',NULL)`, [resp.id])).rows
  assert.equal(sr.kind, 'short_response'); assert.equal(sr.source_id, resp.id); assert.equal(sr.body, 'I would add syrup.')
  assert.equal(sr.title, 'The Pancake Surprise')
  const [sr2] = (await db.query(`SELECT * FROM review_short_response($1,'❤️','Yum')`, [resp.id])).rows
  assert.equal(sr2.id, sr.id, 'reviewing twice updates the same row')
  assert.equal(sr2.sticker, '❤️')
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM work_items WHERE source_id IS NOT NULL`)).rows[0].n, 1)
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM reading_responses`)).rows[0].n, 1, 'reading_responses untouched')

  // Another family cannot review these.
  await as(other)
  await assert.rejects(db.query(`SELECT * FROM review_work_item($1,'🌟',NULL)`, [item.id]), /not your work item/)
  await assert.rejects(db.query(`SELECT * FROM review_short_response($1,'🌟',NULL)`, [resp.id]), /not your response/)
  await as(null)
  await assert.rejects(db.query(`SELECT * FROM review_work_item($1,'🌟',NULL)`, [item.id]), /not your work item/, 'signed out')
  // The seed: lesson types first, then the two courses, twice.
  await as(null)
  await db.exec(`INSERT INTO profiles(user_id,name,role) VALUES ('${family}','Zinc','child')`)
  // course_assignments comes from a July script that is not in this repo; a stand-in with its key.
  await db.exec(`CREATE TABLE IF NOT EXISTS course_assignments(profile_id uuid REFERENCES profiles(id), course_id uuid REFERENCES courses(id), PRIMARY KEY (profile_id, course_id))`)
  await db.exec(await read('setup_lesson_types.sql'))
  const seed = await read('seed_grammar_writing.sql')
  await db.exec(seed); await db.exec(seed)
  const counts = (await db.query(`SELECT c.slug, c.audience, count(l.*)::int AS n, min(l.lesson_type) AS t FROM courses c JOIN lessons l ON l.course_id=c.id
    WHERE c.slug IN ('grammar-2','writing-2') GROUP BY 1,2 ORDER BY 1`)).rows
  assert.deepEqual(counts, [{ slug: 'grammar-2', audience: 'kids', n: 18, t: 'quiz_game' }, { slug: 'writing-2', audience: 'kids', n: 36, t: 'writing_prompt' }])
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM course_assignments a JOIN courses c ON c.id=a.course_id WHERE c.slug IN ('grammar-2','writing-2')`)).rows[0].n, 4, 'both children get both courses')
  console.log('PASS: seed_grammar_writing.sql applies twice: 18 grammar rounds, 36 writing prompts, assigned to every child')
  console.log('PASS: setup_review.sql applies twice with and without reading_responses; work items insert with checked kind and mode; reviews set sticker and note, re-review updates, short responses reviewed into one work_items row; other families refused')
} finally { await db.close() }
