// Offline Postgres test for scripts/setup_checkpoints.sql (check-up runs,
// apply_placement, reading_start in plan_next_lesson) and scripts/seed_checkups.sql.
// Usage: node tests/checkpoint-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { applySession, ruleFor, addDays } from '../src/lib/skills.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');`)
  await db.exec(await read('migrate_child_profiles.sql'))
  await db.exec(await read('setup_wallet.sql'))
  await db.exec(await read('setup_lesson_types.sql'))
  await db.exec(await read('daily_plan.sql'))
  await db.exec(await read('daily_plan_v2.sql'))
  await db.exec(await read('setup_skills.sql'))
  const setup = await read('setup_checkpoints.sql')
  await db.exec(setup); await db.exec(setup)
  const rows = async (q, args) => (await db.query(q, args)).rows
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  const course = async (slug, title, count, type) => db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${title}','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${title} '||n,'${type}' FROM courses CROSS JOIN generate_series(1,${count}) n WHERE slug='${slug}';`)
  await course('math-facts', 'Math Facts', 3, 'math_practice')
  await course('reading-2', 'Reading', 25, 'reading_passage')
  await course('math-ideas', 'Math Ideas', 25, 'visual')
  await course('math-practice', 'Math Practice', 13, 'skill_practice')
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const [parent] = await rows(`SELECT id FROM profiles WHERE user_id=$1 AND role='parent'`, [family])

  // 1. The seed: four checkpoint lessons, assigned to children, twice.
  // course_assignments comes from a July script that is not in this repo; a stand-in with its key.
  await db.exec(`CREATE TABLE IF NOT EXISTS course_assignments(profile_id uuid REFERENCES profiles(id), course_id uuid REFERENCES courses(id), PRIMARY KEY (profile_id, course_id))`)
  const seed = await read('seed_checkups.sql')
  await db.exec(seed); await db.exec(seed)
  assert.deepEqual(await rows(`SELECT l.lesson_number, l.lesson_type, l.content_url FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='checkups' ORDER BY 1`), [
    { lesson_number: 1, lesson_type: 'checkpoint', content_url: '/content/checkups/lesson_01.json' },
    { lesson_number: 2, lesson_type: 'checkpoint', content_url: '/content/checkups/lesson_02.json' },
    { lesson_number: 3, lesson_type: 'checkpoint', content_url: '/content/checkups/lesson_03.json' },
    { lesson_number: 4, lesson_type: 'checkpoint', content_url: '/content/checkups/lesson_04.json' },
  ])
  assert.deepEqual(await rows(`SELECT p.name FROM course_assignments a JOIN profiles p ON p.id=a.profile_id JOIN courses c ON c.id=a.course_id WHERE c.slug='checkups'`), [{ name: 'Rush' }])
  const [lesson] = await rows(`SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='checkups' AND l.lesson_number=1`)

  // 2. Save, resume, finish.
  const today = (await rows(`SELECT ((now() AT TIME ZONE 'America/Chicago')::date)::text AS d`))[0].d
  assert.deepEqual(await rows('SELECT * FROM checkpoint_resume($1,$2)', [rush.id, lesson.id]), [], 'nothing to resume yet')
  const save = (runId, results) => rows('SELECT checkpoint_save($1,$2,$3,$4) AS id', [rush.id, lesson.id, runId, JSON.stringify(results)]).then(r => r[0].id)
  const run = await save(null, { version: 1, seed: 5, sections: {} })
  assert.equal(await save(run, { version: 1, seed: 5, sections: { about: { done: true, answers: { topics: ['space'] } } } }), run)
  const [resumed] = await rows('SELECT * FROM checkpoint_resume($1,$2)', [rush.id, lesson.id])
  assert.equal(resumed.id, run)
  assert.deepEqual(resumed.results.sections.about.answers, { topics: ['space'] })
  await assert.rejects(rows(`SELECT checkpoint_save($1,$2,NULL,'[]'::jsonb)`, [rush.id, lesson.id]), /must be an object/)
  await assert.rejects(rows('SELECT * FROM apply_placement($1)', [run]), /not finished/)
  const outcome = {
    version: 1, title: 'Getting Started Check-up', complete: true,
    skills: [
      { skill: 'pv.read', kind: 'ladder', level: 4, state: 'mastered', source: { course: 'math-practice', lesson_number: 13 } },
      { skill: 'add2.no_regroup', kind: 'ladder', level: 3, state: 'practicing' },
      { skill: 'add2.regroup', kind: 'ladder', level: 0, state: 'learning' },
      { skill: 'facts.add.within10', kind: 'facts', state: 'mastered', source: { course: 'Bad Slug!', lesson_number: 1 } },
      { skill: 'facts.sub.within10', kind: 'facts', state: 'practicing' },
      { skill: 'time.read', kind: 'ladder', level: 2, state: 'practicing' },
      { skill: 'Bad Id', state: 'mastered' }, { skill: 'pv.compare', state: 'expert' },
    ],
    reading: { course: 'reading-2', start_lesson: 19, evidence: { first_try: 3, total: 6 } },
    findings: ['Reading: start at passage 19.'],
  }
  await rows('SELECT checkpoint_finish($1,$2,$3,$4)', [rush.id, run, JSON.stringify(resumed.results), JSON.stringify(outcome)])
  assert.deepEqual(await rows('SELECT * FROM checkpoint_resume($1,$2)', [rush.id, lesson.id]), [], 'a finished run is not resumed')
  await assert.rejects(save(run, {}), /unavailable/, 'a finished run cannot change')
  await assert.rejects(rows('SELECT checkpoint_finish($1,$2,$3,$4)', [rush.id, run, '{}', '{}']), /unavailable/)

  // 3. Existing progress: time.read already mastered (never lowered),
  // facts.sub.within10 practicing with sessions (kept), facts.add.within10 practicing.
  await db.query(`INSERT INTO skill_progress(profile_id, skill_id, state, sessions, mastered_at, next_review) VALUES
    ($1, 'time.read', 'mastered', '[]', $2::date - 10, $2::date + 11),
    ($1, 'facts.add.within10', 'practicing', $3, NULL, NULL)`,
  [rush.id, today, JSON.stringify([{ day: addDays(today, -1), correct: 10, attempts: 10 }])])

  // 4. The parent's list, then apply.
  const listed = await rows('SELECT * FROM checkpoint_runs_for($1)', [rush.id])
  assert.equal(listed.length, 1)
  assert.equal(listed[0].lesson_title, 'Getting Started Check-up')
  assert.equal(listed[0].applied, false)
  assert.equal(listed[0].outcome.reading.start_lesson, 19)
  const applied = await rows('SELECT * FROM apply_placement($1)', [run])
  assert.deepEqual(applied.map(r => [r.skill_id, r.old_state, r.new_state, r.changed]), [
    ['add2.no_regroup', null, 'practicing', true],
    ['facts.add.within10', 'practicing', 'mastered', true],
    ['facts.sub.within10', null, 'practicing', true],
    ['pv.read', null, 'mastered', true],
    ['time.read', 'mastered', 'mastered', false],
  ], 'raises only, skips learning and bad entries')
  const progress = Object.fromEntries((await rows(`SELECT skill_id, state, sessions, mastered_at::text, next_review::text, review_step, placement FROM skill_progress WHERE profile_id=$1`, [rush.id])).map(r => [r.skill_id, r]))
  assert.deepEqual([progress['pv.read'].mastered_at, progress['pv.read'].next_review], [today, addDays(today, 3)])
  assert.deepEqual(progress['pv.read'].placement, { run_id: run, day: today, from: 'learning', to: 'mastered', level: 4, source: { course: 'math-practice', lesson_number: 13 } })
  assert.equal(progress['facts.add.within10'].placement.source, undefined, 'a malformed source is dropped')
  assert.equal(progress['facts.add.within10'].sessions.length, 1, 'sessions kept when raised')
  assert.equal(progress['time.read'].next_review, addDays(today, 11), 'a mastered skill is left alone')
  assert.equal(progress['time.read'].placement, null)
  assert.equal(progress['add2.regroup'], undefined, 'a learning suggestion writes nothing')
  let [settings] = await rows('SELECT extra FROM child_settings WHERE profile_id=$1', [rush.id])
  assert.equal(settings.extra.reading_start, 19)
  assert.equal(settings.extra.placement.run_id, run)
  const again = await rows('SELECT * FROM apply_placement($1)', [run])
  assert.ok(again.every(r => !r.changed), 'pressing twice changes nothing')
  assert.equal((await rows('SELECT applied FROM checkpoint_runs_for($1)', [rush.id]))[0].applied, true)

  // 5. Later real sessions behave as usual with placement data on the row.
  // The rule ignores the placement column: skill_step on the stored row equals
  // the JS rule on the same record without it.
  const stored = (await rows(`SELECT to_jsonb(p) AS r FROM skill_progress p WHERE profile_id=$1 AND skill_id='add2.no_regroup'`, [rush.id]))[0].r
  assert.ok(stored.placement)
  const sqlNext = (await rows('SELECT skill_step($1::jsonb, $2, 9, 10, $3::date) AS r', [JSON.stringify(stored), 'add2.no_regroup', today]))[0].r
  const { placement: _p, profile_id: _pid, skill_id: _sid, updated_at: _u, ...plain } = stored
  void _p; void _pid; void _sid; void _u
  const jsNext = applySession({ ...plain, mastered_at: null, next_review: null, last_practiced: null }, { correct: 9, attempts: 10 }, today, ruleFor('add2.no_regroup'))
  assert.deepEqual(sqlNext, jsNext)
  // A real session on a placed-practicing skill: session added, still practicing, placement kept.
  const record = results => rows('SELECT * FROM record_skill_results($1,NULL,$2)', [rush.id, JSON.stringify(results)])
  let out = await record([{ skill: 'add2.no_regroup', correct: 9, attempts: 10 }])
  assert.deepEqual(out.map(r => [r.skill_id, r.state]), [['add2.no_regroup', 'practicing']])
  let row = (await rows(`SELECT sessions, placement FROM skill_progress WHERE profile_id=$1 AND skill_id='add2.no_regroup'`, [rush.id]))[0]
  assert.equal(row.sessions.length, 1)
  assert.equal(row.placement.to, 'practicing', 'record_skill_results leaves the placement note')
  // A placed-mastered skill before its review day: counts only, still mastered.
  out = await record([{ skill: 'pv.read', correct: 1, attempts: 6 }])
  assert.equal(out[0].state, 'mastered')
  // On the review day: a good review passes (next interval 7 days)...
  await db.query(`UPDATE skill_progress SET next_review = $2::date WHERE profile_id=$1 AND skill_id IN ('pv.read','facts.add.within10')`, [rush.id, today])
  out = await record([{ skill: 'pv.read', correct: 5, attempts: 5 }])
  row = (await rows(`SELECT state, next_review::text, review_step, placement FROM skill_progress WHERE profile_id=$1 AND skill_id='pv.read'`, [rush.id]))[0]
  assert.deepEqual([row.state, row.next_review, row.review_step], ['mastered', addDays(today, 7), 1])
  assert.equal(row.placement.to, 'mastered')
  // ...and a missed review sends an over-placed skill back to practicing with no sessions.
  out = await record([{ skill: 'facts.add.within10', correct: 1, attempts: 5 }])
  row = (await rows(`SELECT state, sessions, mastered_at, next_review FROM skill_progress WHERE profile_id=$1 AND skill_id='facts.add.within10'`, [rush.id]))[0]
  assert.deepEqual([row.state, row.sessions, row.mastered_at, row.next_review], ['practicing', [], null, null])

  // 6. reading_start in the daily plan: reading-2 from lesson 19 on, then back to the start.
  const template = [{ kind: 'next_lesson', config: { course: 'reading-2' } }, { kind: 'next_lesson', config: { course: 'math-ideas' } }]
  await rows('SELECT save_plan_template($1,$2)', [rush.id, JSON.stringify(template)])
  const plan = async () => (await rows('SELECT * FROM daily_plan($1)', [rush.id])).map(s => [s.slug, s.lesson_number])
  await db.exec('DELETE FROM child_daily_steps')
  assert.deepEqual(await plan(), [['reading-2', 19], ['math-ideas', 1]], 'reading starts at 19; other courses unchanged')
  await db.query(`INSERT INTO user_progress(profile_id, user_id, lesson_id, status, completed_at)
    SELECT $1, $2, l.id, 'completed', now() FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='reading-2' AND l.lesson_number BETWEEN 19 AND 25`, [rush.id, family])
  await db.exec('DELETE FROM child_daily_steps')
  assert.deepEqual((await plan())[0], ['reading-2', 1], 'when 19 to 25 are done, the skipped early passages come next')
  await db.query(`UPDATE child_settings SET extra = extra - 'reading_start' WHERE profile_id=$1`, [rush.id])
  await db.exec(`DELETE FROM user_progress; DELETE FROM child_daily_steps`)
  assert.deepEqual((await plan())[0], ['reading-2', 1], 'no reading_start: unchanged order')

  // 6b. The review slot for a skill mastered by placement alone: no lesson has
  // reported results for it, so it reviews with placement.source; once a
  // lesson reports, that lesson is used.
  await db.query(`UPDATE skill_progress SET next_review = $2::date WHERE profile_id=$1 AND skill_id='pv.read'`, [rush.id, today])
  assert.equal((await rows(`SELECT count(*)::int AS n FROM skill_events WHERE profile_id=$1 AND skill_id='pv.read' AND lesson_id IS NOT NULL`, [rush.id]))[0].n, 0)
  await rows('SELECT save_plan_template($1,$2)', [rush.id, JSON.stringify([{ kind: 'review', config: {} }])])
  await db.exec('DELETE FROM child_daily_steps')
  let review = await rows('SELECT * FROM daily_plan($1)', [rush.id])
  assert.deepEqual(review.map(s => [s.kind, s.label, s.slug, s.lesson_number, s.paid]), [['review', 'Review', 'math-practice', 13, false]])
  const mp2 = (await rows(`SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='math-practice' AND l.lesson_number=2`))[0].id
  await db.query(`INSERT INTO skill_events(profile_id, skill_id, school_day, correct, attempts, lesson_id) VALUES ($1,'pv.read',$2,5,5,$3)`, [rush.id, today, mp2])
  await db.exec('DELETE FROM child_daily_steps')
  review = await rows('SELECT * FROM daily_plan($1)', [rush.id])
  assert.deepEqual(review.map(s => [s.slug, s.lesson_number]), [['math-practice', 2]], 'a lesson that reported results wins over the placement source')
  await db.exec(`DELETE FROM skill_events WHERE lesson_id IS NOT NULL; DELETE FROM child_daily_steps`)
  await db.query(`UPDATE skill_progress SET placement = placement - 'source' WHERE profile_id=$1 AND skill_id='pv.read'`, [rush.id])
  assert.deepEqual(await rows('SELECT * FROM daily_plan($1)', [rush.id]), [], 'no events and no source: nothing to review, the slot is skipped')
  await db.exec('DELETE FROM child_daily_steps')

  // 7. Ownership and grants.
  await as(other)
  await assert.rejects(rows('SELECT * FROM checkpoint_runs_for($1)', [rush.id]), /unavailable/)
  await assert.rejects(rows('SELECT * FROM apply_placement($1)', [run]), /unavailable/)
  await assert.rejects(save(null, {}), /unavailable/)
  await as(family)
  await assert.rejects(rows('SELECT * FROM checkpoint_runs_for($1)', [parent.id]), /unavailable/, 'children only')
  await assert.rejects(rows('SELECT * FROM apply_placement($1)', ['00000000-0000-4000-8000-0000000000ff']), /unavailable/)
  const priv = async sig => (await rows(`SELECT has_function_privilege('authenticated',$1,'execute') AS ok`, [sig]))[0].ok
  for (const sig of ['checkpoint_resume(uuid,uuid)', 'checkpoint_save(uuid,uuid,uuid,jsonb)', 'checkpoint_finish(uuid,uuid,jsonb,jsonb)', 'checkpoint_runs_for(uuid)', 'apply_placement(uuid)'])
    assert.equal(await priv(sig), true, sig)
  for (const sig of ['plan_next_lesson(uuid,uuid,date,text)']) assert.equal(await priv(sig), false, sig)
  for (const action of ['select', 'insert', 'update', 'delete'])
    assert.equal((await rows(`SELECT has_table_privilege('authenticated','public.checkpoint_runs',$1) AS ok`, [action]))[0].ok, false, action)
  for (const role of ['anon', 'authenticated']) {
    const [g] = await rows(`SELECT has_function_privilege($1,'apply_placement(uuid)','execute') AS ok`, [role])
    assert.equal(g.ok, role === 'authenticated')
  }
  console.log('PASS: seed applies twice; save, resume, finish; apply_placement raises only and is repeatable; later sessions follow the mastery rule (review passes, missed review resets); reading_start steers reading-2 next_lesson; review slot falls back to placement.source; ownership and grants')
} finally { await db.close() }
