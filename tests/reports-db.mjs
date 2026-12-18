// Offline Postgres test for scripts/setup_reports.sql (weekly report, records
// export, child settings, screen time). First on a database with only the
// required scripts (the optional tables are missing), then with skills,
// reading, review and wallet data for one past week.
// Usage: node tests/reports-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { subjectForCourse } from '../src/lib/report.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'

async function base(db, { wallet = true } = {}) {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');`)
  await db.exec(await read('migrate_child_profiles.sql'))
  // daily_plan_v2.sql replaces award_wallet's grants, so the wallet script is
  // needed for it to apply; the "no wallet" case drops the table afterwards.
  await db.exec(await read('setup_wallet.sql'))
  await db.exec('ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_type_check;')
  await db.exec(await read('daily_plan.sql'))
  await db.exec(await read('daily_plan_v2.sql'))
  if (!wallet) await db.exec('DROP TABLE wallet_entries CASCADE')
  const course = (slug, title, count, type) => db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${title}','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${title} '||n,'${type}' FROM courses CROSS JOIN generate_series(1,${count}) n WHERE slug='${slug}';`)
  await course('math-facts', 'Math Facts', 3, 'math_practice')
  await course('reading-2', 'Reading', 5, 'reading_passage')
  await course('times-tables', 'Times Tables', 3, 'math_practice')
  await course('spanish-kids-1', 'Spanish Quest', 3, 'quiz_game')
}
const helpers = db => {
  const rows = async (q, args) => (await db.query(q, args)).rows
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  const lesson = async (slug, n) => (await rows(`SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug=$1 AND l.lesson_number=$2`, [slug, n]))[0].id
  return { rows, as, lesson }
}

// 1. Only the required scripts: applies twice, reports what is missing.
{
  const db = new PGlite()
  try {
    await base(db, { wallet: false })
    const sql = await read('setup_reports.sql')
    await db.exec(sql); await db.exec(sql)
    const { rows, as, lesson } = helpers(db)
    await as(family)
    const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
    const m1 = await lesson('math-facts', 1)
    await db.query(`INSERT INTO child_daily_steps(profile_id,school_day,slot,lesson_id,kind,label,paid,course_slug,course_title,completed,cents,completed_at)
      VALUES ($1,'2026-12-01',1,$2,'course_lesson','Math Facts',true,'math-facts','Math Facts',true,10,'2026-12-01 15:00Z')`, [rush.id, m1])
    const report = (await rows(`SELECT child_week_report($1,'2026-12-03') AS r`, [rush.id]))[0].r
    assert.deepEqual(report.missing, ['skills', 'reading', 'wallet'])
    assert.equal(report.week_start, '2026-11-30')
    assert.equal(report.skills, null); assert.equal(report.reading, null)
    assert.equal(report.totals.cents, 10, 'without the wallet, cents come from the plan steps')
    const recs = await rows(`SELECT * FROM child_records($1,'2026-11-30','2026-12-06')`, [rush.id])
    assert.deepEqual(recs.map(r => [r.subject, r.kind, r.result]), [['math', 'Plan lesson', 'Done, earned 10 cents']])
  } finally { await db.close() }
}

// 2. Everything in place.
const db = new PGlite()
try {
  await base(db)
  const { rows, as, lesson } = helpers(db)
  const report = (await read('setup_reports.sql'))
  // Reports before the optional scripts, then the optional scripts, then again.
  await db.exec(report)
  await db.exec(await read('setup_skills.sql'))
  await db.exec(await read('setup_reading.sql'))
  await db.exec(await read('setup_review.sql'))
  await db.exec(await read('setup_investigation_log.sql'))
  await db.exec(report)
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const [parent] = await rows(`SELECT id FROM profiles WHERE user_id=$1 AND role='parent'`, [family])
  const m1 = await lesson('math-facts', 1), m2 = await lesson('math-facts', 2)
  const r1 = await lesson('reading-2', 1), r2 = await lesson('reading-2', 2), r3 = await lesson('reading-2', 3)
  const t1 = await lesson('times-tables', 1)

  // Plan steps Monday to Friday, week of 2026-11-30. Chicago is UTC-6 in December.
  const step = (day, slot, lessonId, kind, label, slug, title, done, skipped, cents, at) => db.query(
    `INSERT INTO child_daily_steps(profile_id,school_day,slot,lesson_id,kind,label,paid,course_slug,course_title,title,completed,skipped,cents,completed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [rush.id, day, slot, lessonId, kind, label, cents > 0, slug, title, kind === 'offline' ? label : null, done, skipped, cents, at])
  for (const day of ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']) {
    await step(day, 1, m1, 'course_lesson', 'Math Facts', 'math-facts', 'Math Facts', true, false, 10, `${day} 15:05Z`)
    await step(day, 2, r1, 'next_lesson', 'Reading', 'reading-2', 'Reading', true, false, 0, `${day} 15:20Z`)
    await step(day, 3, null, 'offline', 'Reading time', null, null, day !== '2026-12-02', day === '2026-12-02', 0, day !== '2026-12-02' ? `${day} 17:00Z` : null)
  }
  // Friday: started, not finished.
  await step('2026-12-04', 1, m2, 'course_lesson', 'Math Facts', 'math-facts', 'Math Facts', true, false, 10, '2026-12-04 15:00Z')
  await step('2026-12-04', 2, r2, 'next_lesson', 'Reading', 'reading-2', 'Reading', false, false, 0, null)
  await db.query(`INSERT INTO wallet_entries(user_id,profile_id,cents,kind,lesson_id,created_at) VALUES
    ($1,$2,10,'practice',$3,'2026-12-01 15:05Z'),($1,$2,10,'practice',$3,'2026-12-02 15:05Z'),($1,$2,5,'replay',$4,'2026-12-02 20:00Z')`, [family, rush.id, m1, t1])
  await db.query(`INSERT INTO wallet_entries(user_id,profile_id,cents,kind,reason,created_at) VALUES ($1,$2,25,'adjustment','Chores','2026-12-02 20:00Z')`, [family, rush.id])
  // A Times Tables set outside the plan on Wednesday (user_progress and skill events).
  await db.query(`INSERT INTO user_progress(user_id,profile_id,lesson_id,status,completed_at) VALUES ($1,$2,$3,'completed','2026-12-02 20:00Z')`, [family, rush.id, t1])

  // Skill history. pv.read mastered the week before, then a missed review
  // Tuesday (slips back). facts.add.within10 mastered Thursday. comp.inference stuck.
  const ev = (skill, day, correct, attempts, lessonId) => db.query(`INSERT INTO skill_events(profile_id,skill_id,school_day,correct,attempts,lesson_id,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$3::date + time '15:00')`, [rush.id, skill, day, correct, attempts, lessonId])
  for (const day of ['2026-11-23', '2026-11-24', '2026-11-25']) await ev('pv.read', day, 5, 5, null)
  await ev('pv.read', '2026-12-01', 1, 5, null)
  for (const day of ['2026-12-01', '2026-12-02', '2026-12-03']) await ev('facts.add.within10', day, 19, 20, m1)
  for (const [day, c, a] of [['2026-12-01', 1, 4], ['2026-12-02', 2, 4], ['2026-12-03', 1, 3]]) await ev('comp.inference', day, c, a, r1)
  await ev('facts.mult.2', '2026-12-02', 18, 20, t1)
  // Progress rows to match (stuck reports the current state).
  await db.query(`INSERT INTO skill_progress(profile_id,skill_id,state,mastered_at) VALUES ($1,'facts.add.within10','mastered','2026-12-03'),
    ($1,'pv.read','practicing',NULL),($1,'comp.inference','learning',NULL),($1,'facts.sub.within10','mastered','2026-11-02')`, [rush.id])

  // Reading responses: passage 1 first sitting Monday (3 graded, 1 short), a
  // replay Tuesday (not counted), passage 3 Wednesday.
  const resp = (lessonId, attempt, skill, firstTry, type, at) => db.query(`INSERT INTO reading_responses(profile_id,lesson_id,attempt_id,question_id,question_type,skill,first_try,tries,created_at)
    VALUES ($1,$2,$3,'q',$4,$5,$6,1,$7)`, [rush.id, lessonId, attempt, type, skill, firstTry, at])
  const a1 = '00000000-0000-4000-8000-0000000000a1', a2 = '00000000-0000-4000-8000-0000000000a2', a3 = '00000000-0000-4000-8000-0000000000a3'
  await resp(r1, a1, 'comp.evidence', true, 'find_evidence', '2026-11-30 15:20Z')
  await resp(r1, a1, 'comp.evidence', false, 'in_text', '2026-11-30 15:21Z')
  await resp(r1, a1, 'lit.character', true, 'choice', '2026-11-30 15:22Z')
  await resp(r1, a1, 'comp.connect', null, 'short_response', '2026-11-30 15:23Z')
  await resp(r1, a2, 'comp.evidence', true, 'find_evidence', '2026-12-01 15:20Z')
  await resp(r3, a3, 'comp.inference', false, 'choice', '2026-12-02 15:20Z')
  await resp(r3, a3, 'comp.inference', true, 'choice', '2026-12-02 15:21Z')
  // Work items: a reviewed writing piece and a waiting reading log.
  await db.query(`INSERT INTO work_items(profile_id,kind,mode,title,created_at,reviewed_at,sticker,parent_note) VALUES
    ($1,'writing','paper','Thank-you note','2026-12-03 18:00Z','2026-12-03 23:00Z','⭐','Lovely, neat letters'),
    ($1,'reading_log','typed','Frog and Toad','2026-12-04 18:00Z',NULL,NULL,NULL),
    ($1,'investigation','paper','Ice in the sun','2026-12-04 19:00Z',NULL,NULL,NULL)`, [rush.id])

  const week = async (start, id = rush.id) => (await rows(`SELECT child_week_report($1,$2) AS r`, [id, start]))[0].r
  const r = await week('2026-12-02') // any day of the week works
  assert.equal(r.week_start, '2026-11-30'); assert.equal(r.week_end, '2026-12-06')
  assert.deepEqual(r.missing, [])
  assert.equal(r.days.length, 7)
  assert.deepEqual(r.days.map(d => [d.day, d.planned, d.completed, d.skipped, d.extra, d.cents, d.school_day]), [
    ['2026-11-30', 3, 3, 0, 0, 0, true], ['2026-12-01', 3, 3, 0, 0, 10, true], ['2026-12-02', 3, 2, 1, 1, 15, true],
    ['2026-12-03', 3, 3, 0, 0, 0, true], ['2026-12-04', 2, 1, 0, 0, 0, true], ['2026-12-05', 0, 0, 0, 0, 0, false], ['2026-12-06', 0, 0, 0, 0, 0, false],
  ], 'cents from the wallet without the parent adjustment')
  const tue = r.days[1]
  assert.deepEqual(tue.steps.map(s => [s.slot, s.label, s.subject, s.completed, s.correct, s.attempts]), [
    [1, 'Math Facts', 'math', true, 19, 20], [2, 'Reading', 'reading', true, 1, 4], [3, 'Reading time', 'offline', true, null, null]])
  assert.equal(tue.first_done_at.slice(0, 16), '2026-12-01T15:05'); assert.equal(tue.last_done_at.slice(0, 16), '2026-12-01T17:00')
  assert.deepEqual(r.days[2].lessons_outside_plan.map(x => [x.title, x.course_slug, x.subject, x.correct, x.attempts]), [['Times Tables 1', 'times-tables', 'math', 18, 20]],
    'user_progress and skill_events rows for the same lesson and day are one entry')
  assert.deepEqual(r.subjects, [
    { subject: 'math', planned: 5, completed: 5, skipped: 0, extra: 1 },
    { subject: 'offline', planned: 4, completed: 3, skipped: 1, extra: 0 },
    { subject: 'reading', planned: 5, completed: 4, skipped: 0, extra: 0 },
  ])
  assert.deepEqual(r.totals, { planned: 14, completed: 12, skipped: 1, extra: 1, cents: 25 })
  assert.deepEqual(r.skills.mastered, [{ skill_id: 'facts.add.within10', day: '2026-12-03' }])
  assert.deepEqual(r.skills.slipped, [{ skill_id: 'pv.read', day: '2026-12-01' }])
  assert.deepEqual(r.skills.stuck, [{ skill_id: 'comp.inference', correct: 4, attempts: 11, pct: 36, state: 'learning' }])
  assert.equal(r.skills.practiced, 4); assert.equal(r.skills.mastered_total, 2)
  assert.deepEqual(r.reading, { source: 'responses', passages: 2, first_try: { correct: 3, total: 5 }, evidence: { correct: 2, total: 4 },
    by_skill: { 'comp.evidence': { correct: 1, total: 2 }, 'comp.inference': { correct: 1, total: 2 } } },
    'first sittings only; short responses are not graded')
  assert.deepEqual(r.streak, { days: 0, through: '2026-12-06' }, 'a past week whose Friday plan was left open ends with no streak')
  assert.equal((await week('2026-11-23')).streak.days, 3, 'Wednesday to Friday of the week before, finished plans')
  assert.equal((await week('2026-12-07')).days.every(d => d.planned === 0), true, 'an empty week is still a full report')

  // Streak in the current week: today open does not break it.
  const today = (await rows(`SELECT ((now() AT TIME ZONE 'America/Chicago')::date)::text AS d`))[0].d
  const prevSchoolDay = day => { let d = new Date(`${day}T12:00:00Z`); do d = new Date(d.getTime() - 864e5); while ([0, 6].includes(d.getUTCDay())); return d.toISOString().slice(0, 10) }
  const p1 = prevSchoolDay(today), p2 = prevSchoolDay(p1)
  for (const day of [p1, p2]) await step(day, 1, m1, 'course_lesson', 'Math Facts', 'math-facts', 'Math Facts', true, false, 10, `${day} 15:00Z`)
  await step(today, 1, m1, 'course_lesson', 'Math Facts', 'math-facts', 'Math Facts', false, false, 0, null)
  const now = await week(today)
  assert.equal(now.streak.days, 2)
  assert.equal(now.days.find(d => d.day === today).is_today, true)

  // Records.
  const recs = await rows(`SELECT day::text, subject, course, lesson_title, kind, result FROM child_records($1,'2026-12-01','2026-12-04')`, [rush.id])
  assert.deepEqual(recs.filter(x => x.day === '2026-12-02'), [
    { day: '2026-12-02', subject: 'math', course: 'Math Facts', lesson_title: 'Math Facts 1', kind: 'Plan lesson', result: '19 of 20 right first try, earned 10 cents' },
    { day: '2026-12-02', subject: 'reading', course: 'Reading', lesson_title: 'Reading 1', kind: 'Plan lesson', result: '2 of 4 right first try' },
    { day: '2026-12-02', subject: 'offline', course: 'Reading time', lesson_title: 'Reading time', kind: 'Off screen', result: 'Skipped' },
    { day: '2026-12-02', subject: 'math', course: 'Times Tables', lesson_title: 'Times Tables 1', kind: 'Extra practice', result: '18 of 20 right first try' },
  ])
  assert.deepEqual(recs.filter(x => x.day >= '2026-12-03').map(x => [x.day, x.kind, x.result]), [
    ['2026-12-03', 'Plan lesson', '19 of 20 right first try, earned 10 cents'], ['2026-12-03', 'Plan lesson', '1 of 3 right first try'],
    ['2026-12-03', 'Off screen', 'Done'], ['2026-12-03', 'Writing', 'On paper, Reviewed, ⭐, note: Lovely, neat letters'],
    ['2026-12-04', 'Plan lesson', 'Done, earned 10 cents'], ['2026-12-04', 'Reading log', 'Waiting for review'],
    ['2026-12-04', 'Science log', 'On paper, Waiting for review'],
  ], 'unfinished steps are not records')
  assert.deepEqual(recs.filter(x => x.kind === 'Science log').map(x => [x.subject, x.course, x.lesson_title]), [['science', 'Science log', 'Ice in the sun']])
  await assert.rejects(rows(`SELECT * FROM child_records($1,'2026-12-04','2026-12-01')`, [rush.id]), /on or before/)
  await assert.rejects(rows(`SELECT * FROM child_records($1,'2025-01-01','2026-12-01')`, [rush.id]), /400 days/)

  // Settings.
  const get = async (id = rush.id) => (await rows('SELECT child_settings_get($1) AS s', [id]))[0].s
  const set = async (patch, id = rush.id) => (await rows('SELECT child_settings_set($1,$2) AS s', [id, JSON.stringify(patch)]))[0].s
  assert.deepEqual(await get(), { timer_visible: false, daily_minutes_budget: 60, any_order: false, grade: 2 })
  assert.deepEqual(await set({ timer_visible: true, daily_minutes_budget: 45 }), { timer_visible: true, daily_minutes_budget: 45, any_order: false, grade: 2 })
  assert.deepEqual(await set({ daily_minutes_budget: null, any_order: true }), { timer_visible: true, daily_minutes_budget: null, any_order: true, grade: 2 })
  assert.equal((await rows('SELECT any_order FROM daily_plan($1) LIMIT 1', [rush.id]))[0].any_order, true, 'any_order is the plan setting')
  await db.query('SELECT set_plan_any_order($1,false)', [rush.id])
  assert.equal((await get()).any_order, false)
  assert.deepEqual(await set({ grade: 3 }), { timer_visible: true, daily_minutes_budget: null, any_order: false, grade: 3 })
  for (const [bad, msg] of [[{ daily_minutes_budget: 5 }, /10 to 240/], [{ daily_minutes_budget: 30.5 }, /10 to 240/], [{ daily_minutes_budget: '60' }, /10 to 240/],
    [{ timer_visible: 'yes' }, /true or false/], [{ grade: 13 }, /grade/], [{ colour: 'red' }, /Unknown setting colour/]]) await assert.rejects(set(bad), msg)
  await assert.rejects(rows('SELECT child_settings_set($1,$2) AS s', [rush.id, '[]']), /must be an object/)
  assert.equal((await get()).grade, 3, 'a refused change stores nothing')

  // Screen time today.
  await db.query(`UPDATE child_daily_steps SET completed = true, completed_at = now() WHERE profile_id = $1 AND school_day = $2`, [rush.id, today])
  const time = (await rows('SELECT child_screen_time_today($1) AS t', [rush.id]))[0].t
  assert.equal(time.day, today); assert.equal(time.daily_minutes_budget, null); assert.equal(time.completed_at.length, 1)

  // Ownership: another family, a parent profile, no sign-in.
  for (const fn of [() => week('2026-12-01', parent.id), () => get(parent.id)]) await assert.rejects(fn(), /Child profile unavailable/)
  await as(other)
  for (const fn of [() => week('2026-12-01'), () => get(), () => set({ grade: 1 }), () => rows(`SELECT * FROM child_records($1,'2026-12-01','2026-12-02')`, [rush.id]),
    () => rows('SELECT child_screen_time_today($1)', [rush.id])]) await assert.rejects(fn(), /Child profile unavailable/)
  await as(null)
  await assert.rejects(week('2026-12-01'), /Child profile unavailable/)

  // Grants: the five RPCs for signed-in clients only; the helper for nobody.
  const can = async (role, sig) => (await rows(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok`, [role, sig]))[0].ok
  for (const sig of ['child_week_report(uuid,date)', 'child_records(uuid,date,date)', 'child_settings_get(uuid)', 'child_settings_set(uuid,jsonb)', 'child_screen_time_today(uuid)']) {
    assert.equal(await can('authenticated', sig), true, sig); assert.equal(await can('anon', sig), false, sig)
  }
  assert.equal(await can('authenticated', 'report_subject(text,text)'), false)
  assert.deepEqual((await rows(`SELECT report_subject('times-tables',NULL) a, report_subject('sight-words',NULL) b, report_subject('science-2',NULL) c,
    report_subject('math-facts','offline') d, report_subject('coding-with-ai',NULL) e`))[0], { a: 'math', b: 'words', c: 'science', d: 'offline', e: 'other' })
  // SQL and src/lib/report.js agree on every course slug the app uses.
  const slugs = ['math-facts', 'math-strategies', 'times-tables', 'math-ideas', 'math-practice', 'easy-math', 'reading-2', 'word-work-2', 'sight-words',
    'grammar-2', 'writing-2', 'science-2', 'social-2', 'reading-skills', 'grammar-ideas', 'science-practice', 'social-practice', 'mind-quest', 'typing-1', 'money-smart', 'spanish-kids-1', 'spanish-easy', 'checkups',
    'coding-with-ai', 'ml-interview-visual', 'czech-2', 'harmony', 'spanish-1']
  const sqlSubjects = Object.fromEntries((await rows(`SELECT s, report_subject(s, NULL) AS subject FROM unnest($1::text[]) s`, [slugs])).map(r => [r.s, r.subject]))
  assert.deepEqual(sqlSubjects, Object.fromEntries(slugs.map(s => [s, subjectForCourse(s)])))
  assert.deepEqual([sqlSubjects['money-smart'], sqlSubjects['typing-1'], sqlSubjects.checkups, sqlSubjects['word-work-2']], ['enrichment', 'enrichment', 'checkup', 'words'])
  assert.deepEqual(['reading-skills', 'grammar-ideas', 'science-practice', 'social-practice'].map(s => sqlSubjects[s]), ['reading', 'grammar', 'science', 'social'])
  console.log('PASS: setup_reports.sql applies in any order; weekly report, records, settings, screen time, ownership and grants')
} finally { await db.close() }
