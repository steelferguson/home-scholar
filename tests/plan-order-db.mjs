// Offline Postgres test for lesson order and the rotation options in the daily
// plan: lessons.plan_order (daily_plan_v2.sql, setup_checkpoints.sql's
// plan_next_lesson, scripts/setup_plan_order.sql), rotate drop_finished and
// rotate pairs and groups (plan_slot_lesson), the kept-step match for paired
// and grouped courses,
// and save_plan_template's checks of the new keys. The offline fixture
// (tests/fixtures/daily-plan.js) mirrors these rules; plan-browser checks it.
// Usage: node tests/plan-order-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { PLAN_ORDER, planSequence } from '../src/lib/planOrder.js'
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
  const family = '00000000-0000-4000-8000-000000000001'
  await db.exec(`INSERT INTO auth.users VALUES ('${family}');`)
  await db.exec(await read('migrate_child_profiles.sql'))
  await db.exec(await read('setup_wallet.sql'))
  await db.exec(await read('setup_lesson_types.sql'))
  await db.exec(await read('daily_plan.sql'))
  // setup_plan_order.sql before daily_plan_v2.sql works too (it adds the column itself).
  const order = await read('setup_plan_order.sql')
  await db.exec(order)
  await db.exec(await read('daily_plan_v2.sql'))
  await db.exec(await read('setup_skills.sql'))
  await db.exec(await read('setup_checkpoints.sql'))
  const rows = async (q, args) => (await db.query(q, args)).rows
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  const course = async (slug, title, count, type) => db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${title}','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${title} '||n,'${type}' FROM courses CROSS JOIN generate_series(1,${count}) n WHERE slug='${slug}';`)
  await as(family)
  const kid = async name => (await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,$2) RETURNING id`, [family, name]))[0].id

  // 1. setup_plan_order.sql on the real lesson counts, twice: the plan
  // sequence of each course is the JS one; a stray value is cleared.
  await course('math-practice', 'Math Practice', 85, 'skill_practice')
  await course('writing-2', 'Writing', 42, 'writing_prompt')
  await course('grammar-ideas', 'Grammar Ideas', 17, 'visual')
  await course('science-practice', 'Science Practice', 31, 'quiz_game')
  await course('social-practice', 'Social Studies Practice', 33, 'quiz_game')
  await course('math-ideas', 'Math Ideas', 52, 'visual')
  await course('money-smart', 'Money Smart', 6, 'visual')
  await course('math-strategies', 'Math Strategies', 7, 'math_practice')
  // reading-2 and reading-stories are not there yet: skipped, no error.
  await db.exec(`UPDATE lessons l SET plan_order = 99.5 FROM courses c WHERE c.id=l.course_id AND c.slug='writing-2' AND l.lesson_number=1`)
  await db.exec(order); await db.exec(order)
  const sequence = async slug => (await rows(`SELECT l.lesson_number AS n FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug=$1
    ORDER BY coalesce(l.plan_order, l.lesson_number), l.lesson_number`, [slug])).map(r => r.n)
  for (const slug of Object.keys(PLAN_ORDER)) {
    const n = (await sequence(slug)).length
    assert.deepEqual(await sequence(slug), planSequence(slug, Array.from({ length: n }, (_, i) => i + 1)), `${slug}: SQL order is the JS order`)
  }
  const listed = Object.entries(PLAN_ORDER).filter(([slug]) => !slug.startsWith('reading')).reduce((n, [, table]) => n + Object.keys(table).length, 0)
  assert.equal((await rows(`SELECT count(*)::int AS n FROM lessons WHERE plan_order IS NOT NULL`))[0].n, listed, 'only the listed lessons carry a value')
  assert.deepEqual((await sequence('writing-2')).slice(0, 6), [37, 1, 38, 2, 39, 3], 'the stray value is cleared; sentence building on writing days 1, 3, 5')
  assert.deepEqual((await sequence('science-practice')).slice(0, 4), [2, 4, 7, 9], 'the rounds that meet every skill come first')
  // The full-size practice courses only served the check above; the pairs
  // tests below make small ones.
  await db.exec(`DELETE FROM lessons l USING courses c WHERE c.id=l.course_id AND c.slug IN ('science-practice','social-practice','math-ideas','money-smart','math-strategies');
    DELETE FROM courses WHERE slug IN ('science-practice','social-practice','math-ideas','money-smart','math-strategies')`)

  // 2. next_lesson follows plan order, day after day (finished lessons drop out).
  const a = await kid('A')
  const build = async (id, day) => {
    await db.query('SELECT plan_build_steps($1,$2::date)', [id, day])
    return rows(`SELECT s.slot, s.kind, s.course_slug AS slug, l.lesson_number AS n, s.label FROM child_daily_steps s LEFT JOIN lessons l ON l.id=s.lesson_id
      WHERE s.profile_id=$1 AND s.school_day=$2::date ORDER BY s.slot`, [id, day])
  }
  const finishAll = (id, day) => db.query(`UPDATE child_daily_steps SET completed=true WHERE profile_id=$1 AND school_day=$2::date`, [id, day])
  // School days from Monday 2027-01-11.
  const days = Array.from({ length: 40 }, (_, i) => i).map(i => { const d = new Date(Date.UTC(2027, 0, 11 + Math.floor(i / 5) * 7 + (i % 5))); return d.toISOString().slice(0, 10) })
  const run = async (id, count, pick = steps => steps) => {
    const out = []
    for (const day of days.slice(0, count)) { out.push(pick(await build(id, day))); await finishAll(id, day) }
    return out
  }
  await rows('SELECT save_plan_template($1,$2)', [a, JSON.stringify([{ kind: 'next_lesson', config: { course: 'writing-2' } }])])
  assert.deepEqual((await run(a, 8, s => s[0].n)), [37, 1, 38, 2, 39, 3, 40, 4], 'sentence building first, the first revising prompt on writing day 7')

  // 3. setup_checkpoints.sql's plan_next_lesson keeps the reading start and plan order.
  await course('reading-2', 'Reading', 12, 'reading_passage')
  await db.exec(`UPDATE lessons l SET plan_order = 7.5 FROM courses c WHERE c.id=l.course_id AND c.slug='reading-2' AND l.lesson_number=12`)
  const b = await kid('B')
  await db.query(`INSERT INTO child_settings(profile_id, extra) VALUES ($1, '{"reading_start": 6}')`, [b])
  await rows('SELECT save_plan_template($1,$2)', [b, JSON.stringify([{ kind: 'next_lesson', config: { course: 'reading-2' } }])])
  assert.deepEqual(await run(b, 9, s => s[0].n), [6, 7, 12, 8, 9, 10, 11, 1, 2], 'from the reading start on, in plan order, then the passages below it')
  await db.exec(`UPDATE lessons l SET plan_order = NULL FROM courses c WHERE c.id=l.course_id AND c.slug='reading-2'`)

  // 4. drop_finished: Reading Detective Mon, Wed, Fri until its lessons are
  // done, then a passage every day. Without drop_finished the finished course
  // keeps its days (the replay rule).
  await course('reading-skills', 'Reading Detective', 4, 'visual')
  const c = await kid('C'), c2 = await kid('C2')
  const reading = { kind: 'rotate', config: { courses: ['reading-skills', 'reading-2'], mode: 'weekday', drop_finished: true } }
  await rows('SELECT save_plan_template($1,$2)', [c, JSON.stringify([reading])])
  await rows('SELECT save_plan_template($1,$2)', [c2, JSON.stringify([{ ...reading, config: { ...reading.config, drop_finished: false } }])])
  assert.deepEqual(await run(c, 10, s => `${s[0].slug === 'reading-skills' ? 'D' : 'P'}${s[0].n}`),
    ['D1', 'P1', 'D2', 'P2', 'D3', 'D4', 'P3', 'P4', 'P5', 'P6'], 'Detective Mon, Wed, Fri until done; then passages every day, no hole and no repeat')
  assert.deepEqual(await run(c2, 10, s => `${s[0].slug === 'reading-skills' ? 'D' : 'P'}${s[0].n}`),
    ['D1', 'P1', 'D2', 'P2', 'D3', 'D4', 'P3', 'D1', 'P4', 'D2'], 'without drop_finished a finished course replays on its days')
  // Both finished: the full list again (replay), never an empty slot.
  const c3 = await kid('C3')
  await db.query(`INSERT INTO user_progress(user_id,profile_id,lesson_id,status) SELECT $1,$2,l.id,'completed' FROM lessons l JOIN courses c ON c.id=l.course_id
    WHERE c.slug IN ('reading-skills','reading-2')`, [family, c3])
  await rows('SELECT save_plan_template($1,$2)', [c3, JSON.stringify([reading])])
  assert.deepEqual((await build(c3, days[0])).map(s => s.slug), ['reading-skills'], 'everything finished: the weekday pick over the full list')

  // 5. pairs: concept lesson N, then practice round N; practice never gets
  // ahead; once the concept course is finished the rounds carry on; once both
  // are, the listed course replays. Other courses in the rotation are untouched.
  await course('science-2', 'Science', 3, 'visual')
  await course('science-practice', 'Science Practice', 5, 'quiz_game')
  await course('mind-quest', 'Mind Quest', 2, 'cog_practice')
  const d = await kid('D')
  const explore = { kind: 'rotate', config: { courses: ['science-2', 'mind-quest'], mode: 'round_robin', pairs: { 'science-2': 'science-practice' } } }
  await rows('SELECT save_plan_template($1,$2)', [d, JSON.stringify([{ ...explore, config: { ...explore.config, courses: ['science-2'] } }])])
  const short = s => ({ 'science-2': 'C', 'science-practice': 'P', 'mind-quest': 'M' })[s[0].slug] + s[0].n
  const stream = await run(d, 10, short)
  assert.deepEqual(stream, ['C1', 'P1', 'C2', 'P2', 'C3', 'P3', 'P4', 'P5', 'C1', 'C2'], 'alternates, rounds past the last concept lesson follow, then the concept course replays')
  // The invariant on every prefix: rounds done never exceed concept lessons done (until the concept course is finished).
  for (let i = 1; i <= 6; i++) {
    const head = stream.slice(0, i)
    assert.ok(head.filter(x => x[0] === 'P').length <= head.filter(x => x[0] === 'C').length, head.join(' '))
  }
  // Concept lessons done outside the plan: the rounds catch up first, in order.
  const e = await kid('E')
  await db.query(`INSERT INTO user_progress(user_id,profile_id,lesson_id,status) SELECT $1,$2,l.id,'completed' FROM lessons l JOIN courses c ON c.id=l.course_id
    WHERE c.slug='science-2' AND l.lesson_number <= 2`, [family, e])
  await rows('SELECT save_plan_template($1,$2)', [e, JSON.stringify([{ ...explore, config: { ...explore.config, courses: ['science-2'] } }])])
  assert.deepEqual(await run(e, 4, short), ['P1', 'P2', 'C3', 'P3'])
  // Partner course missing: the listed course alone, as before.
  const f = await kid('F')
  await rows('SELECT save_plan_template($1,$2)', [f, JSON.stringify([{ kind: 'rotate', config: { courses: ['mind-quest'], pairs: { 'mind-quest': 'not-a-course' } } }])])
  assert.deepEqual(await run(f, 3, short), ['M1', 'M2', 'M1'])
  // Grammar: ideas carry plan order on grammar-2's scale, so each comes just
  // before its round (here ideas 1 and 2 before round 1, idea 3 before round 2).
  await course('grammar-2', 'Grammar', 3, 'quiz_game')
  await db.exec(`UPDATE lessons l SET plan_order = NULL FROM courses c WHERE c.id=l.course_id AND c.slug='grammar-ideas';
    UPDATE lessons l SET plan_order = CASE l.lesson_number WHEN 1 THEN 0.1 WHEN 2 THEN 0.2 WHEN 3 THEN 1.1 ELSE 50 + l.lesson_number END
    FROM courses c WHERE c.id=l.course_id AND c.slug='grammar-ideas'`)
  const g = await kid('G')
  await rows('SELECT save_plan_template($1,$2)', [g, JSON.stringify([{ kind: 'rotate', config: { courses: ['grammar-2'], pairs: { 'grammar-2': 'grammar-ideas' } } }])])
  assert.deepEqual(await run(g, 6, s => (s[0].slug === 'grammar-2' ? 'R' : 'I') + s[0].n), ['I1', 'I2', 'R1', 'I3', 'R2', 'R3'])
  await db.exec(order) // restore the real values
  // Sections 5 and 6 test the pairs mechanism one to one: no plan order on
  // the small practice course (section 6b tests the default spacing).
  const oneToOne = `UPDATE lessons l SET plan_order = NULL FROM courses c WHERE c.id=l.course_id AND c.slug='science-practice'`
  await db.exec(oneToOne)

  // 6. Weekday rotation with a pair (the default explore slot's shape): the
  // paired course's days stream, the other days are untouched; a kept step of
  // the partner course stands in for the slot on a rebuild.
  const h = await kid('H')
  await rows('SELECT save_plan_template($1,$2)', [h, JSON.stringify([{ ...explore, config: { ...explore.config, mode: 'weekday' } }])])
  assert.deepEqual(await run(h, 5, short), ['C1', 'M1', 'P1', 'M2', 'C2'], 'Mon science, Tue Mind Quest, Wed science (its round), ...')
  const day = days[5]
  assert.deepEqual((await build(h, day)).map(s => [s.slug, s.n]), [['science-practice', 2]])
  await db.query(`UPDATE child_daily_steps SET completed=true WHERE profile_id=$1 AND school_day=$2::date`, [h, day])
  assert.equal(await db.query('SELECT plan_build_steps($1,$2::date) AS n', [h, day]).then(r => r.rows[0].n), 0, 'the finished round holds the slot: nothing added')
  await db.query(`DELETE FROM child_daily_steps WHERE profile_id=$1 AND school_day=$2::date`, [h, day])

  // 6b. The default explore shape: Mon, Tue science; Wed, Thu social
  // studies; Friday a group (Mind Quest, Typing, Spanish Quest) that takes
  // turns, a finished course leaving the turn, all of them again once every
  // one is finished. Practice rounds come where setup_plan_order.sql puts them
  // (round 2 after concept lesson 2, round 1 after them all).
  await db.exec(order)
  await course('social-2', 'Social Studies', 3, 'visual')
  await course('social-practice', 'Social Studies Practice', 3, 'quiz_game')
  await course('typing-1', 'Typing', 2, 'typing_practice')
  await course('spanish-kids-1', 'Spanish Quest', 1, 'quiz_game')
  await db.exec(`INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,3,'Mind Quest 3','cog_practice' FROM courses WHERE slug='mind-quest'`)
  await db.exec(order)
  const j = await kid('J')
  const week = { kind: 'rotate', config: { courses: ['science-2', 'science-2', 'social-2', 'social-2', ['mind-quest', 'typing-1', 'spanish-kids-1']], mode: 'weekday',
    pairs: { 'science-2': 'science-practice', 'social-2': 'social-practice' } } }
  await rows('SELECT save_plan_template($1,$2)', [j, JSON.stringify([week])])
  const tag = s => ({ 'science-2': 'C', 'science-practice': 'P', 'social-2': 'S', 'social-practice': 'Q', 'mind-quest': 'M', 'typing-1': 'T', 'spanish-kids-1': 'E' })[s[0].slug] + s[0].n
  const eight = await run(j, 40, tag)
  const weekday = d => eight.filter((_, i) => i % 5 === d)
  assert.deepEqual(eight.filter((_, i) => i % 5 < 2).slice(0, 8), ['C1', 'C2', 'P2', 'C3', 'P4', 'P1', 'P3', 'P5'], 'science: the placed rounds after their concept lessons, the others at the end')
  assert.deepEqual(eight.filter((_, i) => i % 5 === 2 || i % 5 === 3).slice(0, 6), ['S1', 'S2', 'Q2', 'S3', 'Q3', 'Q1'], 'social studies the same')
  assert.deepEqual(weekday(4), ['M1', 'T1', 'E1', 'M2', 'T2', 'M3', 'E1', 'T1'], 'Fridays take turns; finished ones leave the turn; all finished: in turn again')
  // A kept group step holds the slot on a rebuild.
  const friday = days[4]
  assert.equal(await db.query('SELECT plan_build_steps($1,$2::date) AS n', [j, friday]).then(r => r.rows[0].n), 0, 'the finished Mind Quest step holds the slot')
  await db.exec(oneToOne)

  // 7. save_plan_template checks the new keys.
  const bad = [
    [{ kind: 'rotate', config: { courses: ['science-2'], drop_finished: 'yes' } }, /drop_finished/],
    [{ kind: 'next_lesson', config: { course: 'science-2', drop_finished: true } }, /drop_finished/],
    [{ kind: 'rotate', config: { courses: ['science-2'], pairs: { 'social-2': 'social-practice' } } }, /pairs/],
    [{ kind: 'rotate', config: { courses: ['science-2'], pairs: { 'science-2': 'science-2' } } }, /pairs/],
    [{ kind: 'rotate', config: { courses: ['science-2'], pairs: { 'science-2': 7 } } }, /pairs/],
    [{ kind: 'rotate', config: { courses: ['science-2'], pairs: ['science-practice'] } }, /pairs/],
    [{ kind: 'next_lesson', config: { course: 'science-2', pairs: { 'science-2': 'science-practice' } } }, /pairs/],
    [{ kind: 'rotate', config: { courses: ['science-2', []] } }, /rotate/],
    [{ kind: 'rotate', config: { courses: ['science-2', ['mind-quest', 7]] } }, /rotate/],
    [{ kind: 'rotate', config: { courses: [['mind-quest', ['typing-1']]] } }, /rotate/],
    [{ kind: 'rotate', config: { courses: [Array(11).fill('typing-1')] } }, /rotate/],
    [{ kind: 'rotate', config: { courses: [['science-2', 'mind-quest']], pairs: { 'science-2': 'science-practice' } } }, /pairs/],
  ]
  for (const [slot, msg] of bad) await assert.rejects(rows('SELECT save_plan_template($1,$2)', [h, JSON.stringify([slot])]), msg, JSON.stringify(slot))
  // The default template passes its own checks.
  const defaults = (await rows('SELECT kind, config, paid, label FROM default_plan_template() ORDER BY pos'))
  assert.equal((await rows('SELECT save_plan_template($1,$2) AS n', [h, JSON.stringify(defaults)]))[0].n, defaults.length)

  // 8. Grants: the helpers are internal.
  const priv = async sig => (await rows(`SELECT has_function_privilege('authenticated',$1,'execute') AS ok`, [sig]))[0].ok
  for (const sig of ['plan_slot_lesson(uuid,text,jsonb,date)', 'plan_lesson_done(uuid,uuid)', 'plan_entry_courses(jsonb)', 'plan_rotate_slugs(jsonb)', 'plan_course_open(uuid,text,date,text)']) assert.equal(await priv(sig), false, sig)
  console.log('PASS: setup_plan_order.sql (twice, either side of daily_plan_v2.sql) gives the JS plan order; next_lesson and the reading start follow it; drop_finished hands a finished course\'s days to the rest; pairs alternate concept and practice without practice getting ahead, merge grammar ideas before their rounds, hold the slot on rebuild; practice rounds where the order puts them; a weekday group takes turns and drops finished courses; new keys validated; helpers not granted')
} finally { await db.close() }
