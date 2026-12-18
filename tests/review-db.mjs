// Exercises scripts/setup_review.sql on a real Postgres engine (PGlite), with
// auth.uid() stubbed from a session setting. No credentials, no network.
// Usage: node tests/review-db.mjs [/abs/path/package.json with @electric-sql/pglite]
// PGlite runs as a superuser, so RLS policies are not exercised here; the
// functions' own family checks are.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { applySession, ruleFor } from '../src/lib/skills.js'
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
  // Part 2, then part 1 again: counts only grow.
  const seed2 = await read('seed_grammar_writing_2.sql')
  await db.exec(seed2); await db.exec(seed2); await db.exec(seed)
  const counts2 = (await db.query(`SELECT c.slug, c.lesson_count, count(l.*)::int AS n, min(l.lesson_type) AS t, max(l.lesson_type) AS t2 FROM courses c JOIN lessons l ON l.course_id=c.id
    WHERE c.slug IN ('grammar-2','writing-2','grammar-ideas') GROUP BY 1,2 ORDER BY 1`)).rows
  assert.deepEqual(counts2, [
    { slug: 'grammar-2', lesson_count: 36, n: 36, t: 'quiz_game', t2: 'quiz_game' },
    { slug: 'grammar-ideas', lesson_count: 17, n: 17, t: 'visual', t2: 'visual' },
    { slug: 'writing-2', lesson_count: 42, n: 42, t: 'writing_prompt', t2: 'writing_prompt' }])
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM course_assignments a JOIN courses c ON c.id=a.course_id WHERE c.slug IN ('grammar-2','writing-2','grammar-ideas')`)).rows[0].n, 6, 'both planned children get all three')
  console.log('PASS: seed_grammar_writing_2.sql applies twice after part 1: grammar-2 36 rounds, writing-2 42 prompts, grammar-ideas 17 lessons; re-running part 1 does not lower the counts')
  console.log('PASS: setup_review.sql applies twice with and without reading_responses; work items insert with checked kind and mode; reviews set sticker and note, re-review updates, short responses reviewed into one work_items row; other families refused')
} finally { await db.close() }

// 3. Rating a reviewed piece feeds mastery once per work item (setup_review_rating.sql).
{
  const db = new PGlite()
  try {
    await base(db)
    await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');`)
    await db.exec(await read('setup_wallet.sql'))
    await db.exec('ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_type_check;')
    await db.exec(await read('daily_plan.sql'))
    await db.exec(await read('daily_plan_v2.sql'))
    await db.exec(await read('setup_skills.sql'))
    await db.exec(await read('setup_review.sql'))
    const rating = await read('setup_review_rating.sql')
    await db.exec(rating); await db.exec(rating)
    await db.exec(await read('setup_review.sql')) // re-running the review file keeps the rating columns
    const rows = async (q, args) => (await db.query(q, args)).rows
    const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
    await db.exec(`INSERT INTO courses(id,slug,title,language_from,language_to) VALUES ('${course}','writing-2','Writing','English','English');
      INSERT INTO lessons(id,course_id,lesson_number,title,lesson_type) VALUES ('${lesson}','${course}',1,'Shoes','writing_prompt');`)
    await as(family)
    const [rush] = await rows(`INSERT INTO profiles(user_id,name,role) VALUES ($1,'Rush','child') RETURNING id`, [family])
    const [parent] = await rows(`INSERT INTO profiles(user_id,name,role) VALUES ($1,'Mom','parent') RETURNING id`, [family])
    const piece = async (day, skill = 'write.story', profile = rush.id) => (await rows(`INSERT INTO work_items(profile_id,lesson_id,kind,mode,title,body,skill,created_at)
      VALUES ($1,$2,'writing','typed','Story','Once upon a time.',$3,$4::timestamptz) RETURNING id`, [profile, lesson, skill, `${day} 16:00:00+00`]))[0].id
    const review = id => rows(`SELECT * FROM review_work_item($1,'🌟',NULL)`, [id])
    const rate = async (id, r, skill = null) => (await rows(`SELECT * FROM rate_work_item($1,$2,$3)`, [id, r, skill]))[0]
    const events = async (skill = 'write.story') => (await rows(`SELECT school_day::text AS day, correct, attempts FROM skill_events WHERE profile_id=$1 AND skill_id=$2 ORDER BY created_at, id`, [rush.id, skill]))
    const progress = async (skill = 'write.story') => (await rows(`SELECT state, correct_count, attempt_count, mastered_at::text AS mastered_at, next_review::text AS next_review, sessions
      FROM skill_progress WHERE profile_id=$1 AND skill_id=$2`, [rush.id, skill]))[0]
    // The progress row must equal the JS rule replayed over every event, oldest first.
    const parity = async (skill = 'write.story') => {
      let js = null
      for (const e of await events(skill)) js = applySession(js, e, e.day, ruleFor(skill))
      const sql = await progress(skill)
      if (!js) return assert.equal(sql, undefined, 'no events, no progress row')
      assert.deepEqual({ state: sql.state, correct_count: sql.correct_count, attempt_count: sql.attempt_count, mastered_at: sql.mastered_at, next_review: sql.next_review, sessions: sql.sessions },
        { state: js.state, correct_count: js.correct_count, attempt_count: js.attempt_count, mastered_at: js.mastered_at, next_review: js.next_review, sessions: js.sessions })
    }

    const w1 = await piece('2027-01-04'), w2 = await piece('2027-01-05'), w3 = await piece('2027-01-06')
    await assert.rejects(rate(w1, 'got_it'), /Review it first/)
    await review(w1)
    await assert.rejects(rate(w1, 'great'), /Unknown rating/)
    let r = await rate(w1, 'got_it')
    assert.deepEqual(r, { work_item_id: w1, rating: 'got_it', skill_id: 'write.story', state: 'practicing', newly_mastered: false })
    const [row1] = await rows(`SELECT rating, rating_skill, rated_at IS NOT NULL AS rated, rating_event_id IS NOT NULL AS ev FROM work_items WHERE id=$1`, [w1])
    assert.deepEqual(row1, { rating: 'got_it', rating_skill: 'write.story', rated: true, ev: true })
    assert.deepEqual(await events(), [{ day: '2027-01-04', correct: 4, attempts: 4 }], 'one result, on the day he wrote it')
    await rate(w1, 'got_it')
    assert.equal((await events()).length, 1, 'the same rating again adds nothing')
    r = await rate(w1, 'getting_there')
    assert.equal(r.state, 'learning', 'a change of mind replays: 2 of 4 is not a good session')
    assert.deepEqual(await events(), [{ day: '2027-01-04', correct: 2, attempts: 4 }], 'the result is replaced, not added')
    assert.equal((await progress()).attempt_count, 4)
    await parity()
    r = await rate(w1, null)
    assert.equal(r.rating, null); assert.equal(r.state, 'learning')
    assert.deepEqual(await events(), []); assert.equal(await progress(), undefined, 'taking it back removes the result')
    assert.deepEqual((await rows(`SELECT rating, rating_skill, rating_event_id FROM work_items WHERE id=$1`, [w1]))[0], { rating: null, rating_skill: null, rating_event_id: null })
    await rate(w1, 'got_it')

    // A lesson result on the same skill in between: replays keep it, in order.
    await rows(`SELECT * FROM record_skill_results($1,$2,$3)`, [rush.id, lesson, JSON.stringify([{ skill: 'write.story', correct: 3, attempts: 4 }])])
    await review(w2); await review(w3)
    r = await rate(w2, 'got_it')
    assert.equal(r.state, 'mastered'); assert.equal(r.newly_mastered, true, '11 of 12 on 3 school days')
    r = await rate(w3, 'got_it')
    assert.equal(r.state, 'mastered'); assert.equal(r.newly_mastered, false, 'already mastered')
    await parity()
    const before = (await progress()).correct_count
    r = await rate(w1, 'needs_help')
    assert.equal(r.state, 'mastered', 'the newest 12 questions (11 right) still master it')
    assert.equal((await events()).length, 4)
    assert.equal((await progress()).correct_count, before - 4, 'the old Got it no longer counts')
    await parity()
    r = await rate(w1, 'got_it')
    assert.equal(r.state, 'mastered'); await parity()

    // A short response style item: no skill of its own, so p_skill names it once.
    const loose = await piece('2027-01-06', null)
    await review(loose)
    await assert.rejects(rate(loose, 'got_it'), /No skill to rate/)
    await assert.rejects(rate(loose, 'got_it', 'Not.A.Skill'), /No skill to rate/)
    assert.equal((await rate(loose, 'got_it', 'lit.theme')).skill_id, 'lit.theme')
    assert.equal((await rate(loose, 'needs_help', 'comp.inference')).skill_id, 'lit.theme', 'a rated item keeps its skill')
    await parity('lit.theme')

    // A placed skill: its first rating counts, a change is refused.
    const placed = await piece('2027-01-07', 'write.poem')
    await review(placed)
    await db.exec(`INSERT INTO skill_progress(profile_id, skill_id, state, placement) VALUES ('${rush.id}', 'write.poem', 'practicing', '{"from":"learning"}')`)
    assert.equal((await rate(placed, 'got_it')).state, 'practicing')
    await assert.rejects(rate(placed, 'needs_help'), /check-up placed/)

    // Only the family's own child pieces.
    const parentPiece = await piece('2027-01-07', 'write.story', parent.id)
    await review(parentPiece)
    await assert.rejects(rate(parentPiece, 'got_it'), /not your work item/, 'not a parent profile')
    await as(other)
    await assert.rejects(rate(w1, 'needs_help'), /not your work item/)
    await as(null)
    await assert.rejects(rate(w1, 'needs_help'), /not your work item/, 'signed out')
    const grants = (await rows(`SELECT has_function_privilege('authenticated', 'rate_work_item(uuid,text,text)', 'EXECUTE') AS rate,
      has_function_privilege('authenticated', 'skill_rebuild(uuid,text)', 'EXECUTE') AS rebuild,
      has_function_privilege('anon', 'rate_work_item(uuid,text,text)', 'EXECUTE') AS anon`))[0]
    assert.deepEqual(grants, { rate: true, rebuild: false, anon: false })
    console.log('PASS: setup_review_rating.sql applies twice: a rating counts once per work item on the day of the work, re-rating replaces it (replay matches the JS rule), taking it back removes it, three Got it pieces master a writing skill, p_skill only for items without a skill, placed skills refuse changes, other families and parent profiles refused, grants')
  } finally { await db.close() }
}
