// Offline Postgres test for scripts/setup_skills.sql (skill progress, mastery
// rule, review slot). Checks the SQL rule (skill_step) and the JS rule
// (src/lib/skills.js applySession) agree on the shared and random cases, then
// the RPCs, ownership, grants, and the daily plan's review slot.
// Usage: node tests/skills-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { applySession, ruleFor, addDays, sanitizeResults } from '../src/lib/skills.js'
import { CASES, randomCases } from './fixtures/skill-cases.js'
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
  await db.exec('ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_type_check;')
  await db.exec(await read('daily_plan.sql'))
  await db.exec(await read('daily_plan_v2.sql'))
  const skills = await read('setup_skills.sql')
  await db.exec(skills); await db.exec(skills)
  const rows = async (q, args) => (await db.query(q, args)).rows

  // 1. The SQL rule and the JS rule agree, step by step.
  let steps = 0
  for (const c of [...CASES, ...randomCases(120)]) {
    let js = null, sql = null
    for (const step of c.steps) {
      js = applySession(js, step, step.day, ruleFor(c.skill))
      sql = (await rows('SELECT skill_step($1::jsonb, $2, $3, $4, $5::date) AS r', [sql && JSON.stringify(sql), c.skill, step.correct, step.attempts, step.day]))[0].r
      assert.deepEqual(sql, js, `${c.name} (${c.skill}) step ${steps}`)
      steps++
    }
  }
  assert.deepEqual((await rows(`SELECT skill_rule('comp.evidence') AS a, skill_rule('facts.add.within10') AS b, skill_rule('facts.mult.3') AS c`))[0],
    { a: 'window', b: 'session', c: 'window' })

  // 2. record_skill_results and skill_progress_for.
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  const course = async (slug, title, count, type) => db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${title}','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${title} '||n,'${type}' FROM courses CROSS JOIN generate_series(1,${count}) n WHERE slug='${slug}';`)
  await course('math-facts', 'Math Facts', 3, 'math_practice')
  await course('reading-2', 'Reading', 3, 'reading_passage')
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const [parent] = await rows(`SELECT id FROM profiles WHERE user_id=$1 AND role='parent'`, [family])
  // Weekday choices filter the actual generated steps, before slot numbering.
  const [student] = await rows("INSERT INTO profiles(user_id,name) VALUES ($1,'Example') RETURNING id", [family])
  const sample = [
    {kind:'offline',config:{title:'Paper',iso_days:[1,2,3,4,5]}},
    ...[1,2,3,3].map(lesson_number => ({kind:'course_lesson',paid:true,config:{course:'math-facts',lesson_number}})),
  ]
  const save = slots => rows('select save_plan_template($1,$2)',[student.id, JSON.stringify(slots)])
  await save(sample)
  for (const [date,n] of [['2027-01-02',4],['2027-01-03',4],['2027-01-04',5],['2027-01-08',5]]) {
    await rows('select plan_build_steps($1,$2)',[student.id,date])
    const steps = await rows('select slot,paid from child_daily_steps where profile_id=$1 and school_day=$2 order by slot',[student.id,date])
    assert.equal(steps.length,n,date)
    assert.equal(steps.filter(x=>x.paid).length,4)
    assert.equal(steps[0].slot,1)
  }
  for (const iso_days of [[], [0], ['1'], [8], null]) await assert.rejects(save([{kind:'review',config:{iso_days}}]))
  assert.equal((await rows('select * from plan_template_rows($1)',[student.id])).length,5)
  const lesson = async (slug, n) => (await rows(`SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug=$1 AND l.lesson_number=$2`, [slug, n]))[0].id
  const facts2 = await lesson('math-facts', 2), reading1 = await lesson('reading-2', 1)
  const today = (await rows(`SELECT ((now() AT TIME ZONE 'America/Chicago')::date)::text AS d`))[0].d
  const record = (lessonId, results, id = rush.id) => rows('SELECT * FROM record_skill_results($1,$2,$3)', [id, lessonId, JSON.stringify(results)])
  const input = [
    { skill: 'comp.evidence', correct: 1, attempts: 2 }, { skill: 'comp.evidence', correct: 2, attempts: 2 },
    { skill: 'lit.theme', correct: 1, attempts: 1 }, { skill: 'Bad Id', correct: 1, attempts: 1 },
    { skill: 'pv.read', correct: 3, attempts: 2 }, { skill: 'pv.read', correct: 1.5, attempts: 2 }, { skill: 'pv.read', correct: '1', attempts: 2 }, 7,
  ]
  let out = await record(reading1, input)
  assert.deepEqual(out.map(r => [r.skill_id, r.state, r.newly_mastered]), [['comp.evidence', 'learning', false], ['lit.theme', 'practicing', false]],
    'bad entries skipped, the same skill summed (3 of 4 is below 85 percent)')
  assert.deepEqual(sanitizeResults(input).map(r => r.skill), out.map(r => r.skill_id), 'the JS filter keeps the same entries')
  assert.deepEqual(await rows(`SELECT skill_id, school_day::text AS day, correct, attempts, lesson_id FROM skill_events ORDER BY skill_id`), [
    { skill_id: 'comp.evidence', day: today, correct: 3, attempts: 4, lesson_id: reading1 },
    { skill_id: 'lit.theme', day: today, correct: 1, attempts: 1, lesson_id: reading1 },
  ])
  out = await record('00000000-0000-4000-8000-0000000000ff', [{ skill: 'comp.evidence', correct: 1, attempts: 1 }])
  assert.equal(out.length, 1)
  assert.equal((await rows(`SELECT lesson_id FROM skill_events ORDER BY id DESC LIMIT 1`))[0].lesson_id, null, 'an unknown lesson id is stored as null')
  await assert.rejects(record(null, { skill: 'x.y' }), /must be a list/)
  // Mastery on the third good day: two earlier good sessions, then today.
  await db.query(`INSERT INTO skill_progress(profile_id, skill_id, state, sessions) VALUES ($1, 'facts.add.within10', 'practicing', $2)`,
    [rush.id, JSON.stringify([{ day: addDays(today, -2), correct: 10, attempts: 10 }, { day: addDays(today, -1), correct: 9, attempts: 10 }])])
  out = await record(facts2, [{ skill: 'facts.add.within10', correct: 12, attempts: 13 }, { skill: 'facts.add.within20', correct: 3, attempts: 7 }])
  assert.deepEqual(out.map(r => [r.skill_id, r.state, r.newly_mastered]), [['facts.add.within10', 'mastered', true], ['facts.add.within20', 'learning', false]])
  const progress = await rows('SELECT * FROM skill_progress_for($1)', [rush.id])
  const mastered = progress.find(p => p.skill_id === 'facts.add.within10')
  assert.equal(mastered.next_review.toISOString().slice(0, 10), addDays(today, 3))
  assert.equal(mastered.attempt_count, 13)
  assert.deepEqual(progress.map(p => p.skill_id), ['comp.evidence', 'facts.add.within10', 'facts.add.within20', 'lit.theme'])

  // 3. Ownership and grants.
  await as(other)
  await assert.rejects(record(null, []), /unavailable/)
  await assert.rejects(rows('SELECT * FROM skill_progress_for($1)', [rush.id]), /unavailable/)
  await as(family)
  await assert.rejects(record(null, [], parent.id), /unavailable/, 'children only')
  const priv = async sig => (await rows(`SELECT has_function_privilege('authenticated',$1,'execute') AS ok`, [sig]))[0].ok
  for (const sig of ['record_skill_results(uuid,uuid,jsonb)', 'skill_progress_for(uuid)']) assert.equal(await priv(sig), true, sig)
  for (const sig of ['skill_step(jsonb,text,integer,integer,date)', 'skill_rule(text)', 'skill_sessions_mastered(jsonb,text)', 'plan_review_lesson(uuid,date)', 'plan_build_steps(uuid,date)'])
    assert.equal(await priv(sig), false, sig)
  for (const table of ['skill_progress', 'skill_events'])
    for (const action of ['select', 'insert', 'update', 'delete'])
      assert.equal((await rows(`SELECT has_table_privilege('authenticated',$1,$2) AS ok`, [`public.${table}`, action]))[0].ok, false, `${table} ${action}`)

  // 4. The review slot.
  const plan = async () => rows('SELECT * FROM daily_plan($1)', [rush.id])
  const template = [
    { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 }, paid: true },
    { kind: 'review', config: {} },
    { kind: 'next_lesson', config: { course: 'reading-2' } },
  ]
  await rows('SELECT save_plan_template($1,$2)', [rush.id, JSON.stringify(template)])
  let day = await plan()
  assert.deepEqual(day.map(s => [s.kind, s.slug, s.lesson_number]), [['course_lesson', 'math-facts', 1], ['next_lesson', 'reading-2', 1]],
    'nothing due: the review slot is skipped')
  // Make the fact skill due for review: it was practiced with Math Facts 2.
  await db.query(`UPDATE skill_progress SET next_review = $2::date - 1 WHERE profile_id = $1 AND skill_id = 'facts.add.within10'`, [rush.id, today])
  await rows('SELECT rebuild_today_plan($1)', [rush.id])
  day = await plan()
  assert.deepEqual(day.map(s => [s.kind, s.label, s.slug, s.lesson_number, s.paid]), [
    ['course_lesson', 'Math Facts', 'math-facts', 1, true],
    ['review', 'Review', 'math-facts', 2, false],
    ['next_lesson', 'Reading', 'reading-2', 1, false],
  ], 'the due skill plans the lesson that practiced it, unpaid')
  await rows('SELECT rebuild_today_plan($1)', [rush.id])
  assert.equal((await plan()).filter(s => s.kind === 'review').length, 1, 'rebuilding keeps one review step')
  const finish = step => rows('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [rush.id, step.school_day, step.slot, step.lesson_id])
  assert.equal((await finish(day[0]))[0].cents, 10)
  assert.deepEqual((await finish(day[1]))[0], { cents: 0, earned_today: 10, cap: 50, kind: 'unpaid' })
  // A review whose only lesson is already in today's plan is skipped.
  await db.exec(`UPDATE skill_events SET lesson_id = (SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='math-facts' AND l.lesson_number=1) WHERE skill_id = 'facts.add.within10'`)
  await db.exec(`DELETE FROM child_daily_steps`)
  day = await plan()
  assert.deepEqual(day.map(s => s.kind), ['course_lesson', 'next_lesson'], 'the only reviewing lesson is already planned')
  // Plans for children with no skill rows and the v2 default template still build.
  const [kid2] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Kid2') RETURNING id`, [family])
  assert.ok((await rows('SELECT * FROM daily_plan($1)', [kid2.id])).length >= 3)
  console.log(`PASS: SQL and JS mastery rules agree on ${steps} steps; record_skill_results filters, merges, logs and masters; ownership and grants; review slot plans a due skill's lesson unpaid, kept on rebuild, skipped when nothing is due`)
} finally { await db.close() }
