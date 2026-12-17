// Offline Postgres test for scripts/setup_engagement.sql: the streak and quest
// rules agree with src/lib/engagement.js (fixed and random histories), the
// fluency score agrees with src/lib/fluency.js, the week counts read the real
// tables, badges are stored once, ownership and grants. Also checks the file
// applies (twice) when work_items and reading_responses are missing.
// Usage: node tests/engagement-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { streakFrom, questProgress, QUEST, addDays, weekStart } from '../src/lib/engagement.js'
import { scoreCheck } from '../src/lib/fluency.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'

async function base(db, { review = true, reading = true } = {}) {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${other}');`)
  await db.exec(await read('migrate_child_profiles.sql'))
  await db.exec(await read('setup_wallet.sql'))
  await db.exec('ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_type_check;')
  await db.exec(await read('daily_plan.sql'))
  await db.exec(await read('daily_plan_v2.sql'))
  await db.exec(await read('setup_skills.sql'))
  if (reading) { await db.exec(await read('setup_reading.sql')); await db.exec('ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_type_check;') }
  if (review) await db.exec(await read('setup_review.sql'))
  const sql = await read('setup_engagement.sql')
  await db.exec(sql); await db.exec(sql)
}

// 1. Missing optional tables: applies twice and counts them as zero.
{
  const db = new PGlite()
  try {
    await base(db, { review: false, reading: false })
    await db.exec(`SELECT set_config('test.uid', '${family}', false)`)
    const [rush] = (await db.query(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])).rows
    const [{ r }] = (await db.query(`SELECT child_engagement($1) AS r`, [rush.id])).rows
    assert.deepEqual(r.quest.parts.map(p => p.count), [0, 0, 0, 0])
    assert.equal(r.streak.current, 0)
  } finally { await db.close() }
}

const db = new PGlite()
try {
  await base(db)
  const rows = async (q, args) => (await db.query(q, args)).rows
  const one = async (q, args) => (await rows(q, args))[0]

  // 2. Quest targets and quest rule agree with JS.
  assert.deepEqual((await one(`SELECT engagement_quest_targets() AS t`)).t, QUEST.map(({ id, label, target }) => ({ id, label, target })))
  for (let i = 0; i < 60; i++) {
    const counts = { plan_days: i % 7, passages: (i * 3) % 8, books: i % 5, skills: i % 3 }
    if (i === 7) counts.passages = 2.6
    if (i === 8) delete counts.books
    const sql = (await one(`SELECT engagement_quest($1::jsonb) AS q`, [JSON.stringify(counts)])).q
    assert.deepEqual(sql, questProgress(counts), JSON.stringify(counts))
  }

  // 3. Streak rule agrees with JS on fixed and random histories.
  const cases = [
    { today: '2026-12-17', days: {} },
    { today: '2026-12-17', days: { '2026-12-10': { total: 9, done: 9, skipped: 0 }, '2026-12-11': { total: 9, done: 9, skipped: 0 },
      '2026-12-14': { total: 9, done: 9, skipped: 0 }, '2026-12-15': { total: 9, done: 0, skipped: 9 }, '2026-12-16': { total: 9, done: 9, skipped: 0 },
      '2026-12-17': { total: 9, done: 3, skipped: 0 } } },
    { today: '2026-12-19', days: { '2026-12-18': { total: 5, done: 5, skipped: 0 } } },
  ]
  let seed = 7
  const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
  for (let c = 0; c < 80; c++) {
    const today = addDays('2026-11-01', rand(60))
    const days = {}
    const start = addDays(today, -rand(40))
    for (let d = start; d <= addDays(today, 2); d = addDays(d, 1)) {
      const kind = rand(10)
      if (kind < 2) continue
      const total = 1 + rand(9)
      days[d] = kind < 6 ? { total, done: total, skipped: 0 } : kind < 7 ? { total, done: 0, skipped: total }
        : kind < 8 ? { total, done: total - 1, skipped: 1 } : { total, done: rand(total), skipped: 0 }
    }
    cases.push({ today, days })
  }
  for (const c of cases) {
    const sql = (await one(`SELECT engagement_streak($1::jsonb, $2::date) AS s`, [JSON.stringify(c.days), c.today])).s
    assert.deepEqual(sql, streakFrom(c.days, c.today), `streak on ${c.today}: ${JSON.stringify(c.days)}`)
  }

  // 4. Week counts from the real tables, and badges.
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const [parent] = await rows(`SELECT id FROM profiles WHERE user_id=$1 AND role='parent'`, [family])
  await db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('reading-2','Reading','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'Passage '||n,'reading_passage' FROM courses CROSS JOIN generate_series(1,8) n WHERE slug='reading-2';`)
  const passage = async n => (await one(`SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='reading-2' AND l.lesson_number=$1`, [n])).id
  const today = '2026-12-17', monday = weekStart(today)
  const at = (day, hour = 15) => `${day}T${String(hour).padStart(2, '0')}:00:00-06:00`
  // Plan days: Mon, Tue, Wed done, Thu (today) not yet; last Friday done.
  const planDay = async (day, total, done, skipped = 0, lessonId = null) => {
    for (let slot = 1; slot <= total; slot++) {
      await db.query(`INSERT INTO child_daily_steps(profile_id,school_day,slot,lesson_id,kind,label,paid,completed,skipped,cents)
        VALUES ($1,$2,$3,$4,$5,'x',false,$6,$7,0)`, [rush.id, day, slot, slot === 1 ? lessonId : null, slot === 1 && lessonId ? 'next_lesson' : 'offline', slot <= done, slot > total - skipped])
    }
  }
  await planDay('2026-12-11', 3, 3)
  await planDay(monday, 3, 3, 0, await passage(1))
  await planDay('2026-12-15', 3, 3, 0, await passage(2))
  await planDay('2026-12-16', 3, 3)
  await planDay(today, 3, 1)
  // Passages: 1 and 2 through the plan, 2 again and 3 through answers this week, 4 last week.
  for (const [n, day] of [[2, '2026-12-15'], [3, '2026-12-16'], [4, '2026-12-12']]) {
    await db.query(`INSERT INTO reading_responses(profile_id,lesson_id,question_id,created_at) VALUES ($1,$2,'q1',$3)`, [rush.id, await passage(n), at(day)])
  }
  // Book logs: same book twice on Monday counts once.
  for (const [title, day] of [['Frog and Toad', monday], ['frog and toad', monday], ['Frog and Toad', '2026-12-15'], ['Old Book', '2026-12-13']]) {
    await db.query(`INSERT INTO work_items(profile_id,kind,mode,title,planner,created_at) VALUES ($1,'reading_log','typed',$2,'{"minutes":20,"stars":4}',$3)`, [rush.id, title, at(day)])
  }
  await db.query(`INSERT INTO skill_progress(profile_id,skill_id,state,mastered_at) VALUES ($1,'comp.evidence','mastered','2026-12-10')`, [rush.id])
  let r = (await one(`SELECT engagement_for($1, $2::date) AS r`, [rush.id, today])).r
  assert.deepEqual(r.quest.parts.map(p => [p.id, p.count]), [['plan_days', 3], ['passages', 3], ['books', 2], ['skills', 0]])
  assert.equal(r.quest.complete, false)
  assert.equal(r.quest.week_start, monday); assert.equal(r.quest.week_end, '2026-12-20')
  assert.deepEqual([r.streak.current, r.streak.best, r.streak.today_done], [4, 4, false])
  assert.deepEqual(r.streak.week.map(d => d.status), ['done', 'done', 'done', 'today', 'upcoming'])
  assert.deepEqual(r.badges, [])

  // Finish the week's quest: today done, two more passages, one more book, a skill mastered.
  await db.query(`UPDATE child_daily_steps SET completed = true WHERE profile_id=$1 AND school_day=$2`, [rush.id, today])
  for (const n of [5, 6]) await db.query(`INSERT INTO reading_responses(profile_id,lesson_id,question_id,created_at) VALUES ($1,$2,'q1',$3)`, [rush.id, await passage(n), at(today, 10)])
  await db.query(`INSERT INTO work_items(profile_id,kind,mode,title,planner,created_at) VALUES ($1,'reading_log','typed','Magic Tree House','{}',$2)`, [rush.id, at(today, 9)])
  await db.query(`INSERT INTO skill_progress(profile_id,skill_id,state,mastered_at) VALUES ($1,'lit.theme','mastered',$2)`, [rush.id, today])
  r = (await one(`SELECT engagement_for($1, $2::date) AS r`, [rush.id, today])).r
  assert.deepEqual(r.quest.parts.map(p => p.count), [4, 5, 3, 1])
  assert.equal(r.quest.complete, true)
  assert.equal(r.streak.current, 5); assert.equal(r.streak.today_done, true)
  assert.deepEqual(r.badges.map(b => b.week_start), [monday])
  r = (await one(`SELECT engagement_for($1, $2::date) AS r`, [rush.id, today])).r
  assert.equal(r.badges.length, 1, 'a badge is stored once')
  // Next week: the badge stays even if the skill later drops back.
  await db.query(`UPDATE skill_progress SET state='practicing', mastered_at=NULL WHERE skill_id='lit.theme'`)
  await planDay('2026-12-18', 2, 2)
  r = (await one(`SELECT engagement_for($1, $2::date) AS r`, [rush.id, '2026-12-21'])).r
  assert.deepEqual(r.badges.map(b => b.week_start), [monday])
  assert.deepEqual(r.quest.parts.map(p => p.count), [0, 0, 0, 0])
  assert.equal(r.streak.current, 6, 'Monday not done yet keeps the streak; the weekend never breaks it')
  // Last week's badge is awarded late when the quest was met by the data.
  await db.exec(`DELETE FROM engagement_badges`)
  await db.query(`UPDATE skill_progress SET state='mastered', mastered_at=$1 WHERE skill_id='lit.theme'`, [today])
  r = (await one(`SELECT engagement_for($1, $2::date) AS r`, [rush.id, '2026-12-22'])).r
  assert.deepEqual(r.badges.map(b => b.week_start), [monday])
  assert.equal(r.streak.current, 0, 'a missed Monday restarts the streak')
  assert.equal(r.streak.best, 6)

  // 5. child_engagement and fluency RPCs: ownership.
  const live = (await one(`SELECT child_engagement($1) AS r`, [rush.id])).r
  assert.ok(live.streak && live.quest && Array.isArray(live.badges))
  await assert.rejects(rows(`SELECT child_engagement($1)`, [parent.id]), /unavailable/, 'not for a parent profile')
  for (const [wordsRead, errors, seconds] of [[95, 5, 60], [120, 2, 50], [3, 1, 60], [57, 0, 60], [81, 9, 37], [1, 1, 60]]) {
    const saved = (await one(`SELECT save_fluency_check($1,$2,'/content/reading-2/lesson_01.json','The Pancake Surprise',$3,$4,$5) AS f`,
      [rush.id, await passage(1), wordsRead, errors, seconds])).f
    const js = scoreCheck({ wordsRead, errors, seconds })
    assert.deepEqual([saved.wcpm, saved.accuracy, saved.words_read, saved.errors, saved.seconds], [js.wcpm, js.accuracy, js.wordsRead, js.errors, js.seconds])
  }
  const unknownLesson = (await one(`SELECT save_fluency_check($1,'00000000-0000-4000-8000-0000000000ff',NULL,NULL,10,0,60) AS f`, [rush.id])).f
  assert.equal(unknownLesson.lesson_id, null)
  await assert.rejects(rows(`SELECT save_fluency_check($1,NULL,NULL,NULL,10,11,60)`, [rush.id]), /Errors/)
  await assert.rejects(rows(`SELECT save_fluency_check($1,NULL,NULL,NULL,0,0,60)`, [rush.id]), /Words read/)
  await assert.rejects(rows(`SELECT save_fluency_check($1,NULL,NULL,NULL,10,0,0)`, [rush.id]), /Seconds/)
  const list = (await one(`SELECT fluency_checks_for($1) AS l`, [rush.id])).l
  assert.equal(list.length, 7)
  assert.equal((await one(`SELECT delete_fluency_check($1,$2) AS d`, [rush.id, list[0].id])).d, true)
  assert.equal((await one(`SELECT fluency_checks_for($1) AS l`, [rush.id])).l.length, 6)
  await as(other)
  await assert.rejects(rows(`SELECT child_engagement($1)`, [rush.id]), /unavailable/)
  await assert.rejects(rows(`SELECT fluency_checks_for($1)`, [rush.id]), /unavailable/)
  await assert.rejects(rows(`SELECT save_fluency_check($1,NULL,NULL,NULL,10,0,60)`, [rush.id]), /unavailable/)
  assert.equal((await one(`SELECT delete_fluency_check($1,$2) AS d`, [rush.id, list[1].id]).catch(e => ({ d: e.message }))).d, 'Child profile unavailable')
  await as(null)
  await assert.rejects(rows(`SELECT child_engagement($1)`, [rush.id]), /unavailable/, 'signed out')

  // 6. Grants: only the four RPCs are callable by signed-in users; tables are closed.
  const grants = await rows(`SELECT p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
    AND (p.proname LIKE 'engagement%' OR p.proname IN ('child_engagement','save_fluency_check','fluency_checks_for','delete_fluency_check'))
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE') ORDER BY 1`)
  assert.deepEqual(grants.map(g => g.proname), ['child_engagement', 'delete_fluency_check', 'fluency_checks_for', 'save_fluency_check'])
  const anon = await rows(`SELECT p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
    AND (p.proname LIKE 'engagement%' OR p.proname LIKE '%fluency%' OR p.proname = 'child_engagement') AND has_function_privilege('anon', p.oid, 'EXECUTE')`)
  assert.deepEqual(anon, [])
  for (const table of ['engagement_badges', 'fluency_checks']) {
    assert.equal((await one(`SELECT has_table_privilege('authenticated', 'public.${table}', 'SELECT') AS s`)).s, false, table)
    assert.equal((await one(`SELECT relrowsecurity AS r FROM pg_class WHERE oid = 'public.${table}'::regclass`)).r, true)
  }
  // Wallet untouched by the quest.
  assert.equal((await one(`SELECT count(*)::int AS n FROM wallet_entries`)).n, 0)
  console.log(`PASS: streak (${cases.length} histories) and quest rules agree with JS; week counts from plan, passages, book logs and skills; badges stored once and awarded late; fluency scores agree with JS; ownership, grants, missing tables; no wallet rows`)
} finally { await db.close() }
