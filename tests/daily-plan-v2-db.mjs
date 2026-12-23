// Offline Postgres integration test for scripts/daily_plan_v2.sql (configurable
// daily plan). Applies the schema history, builds a five-slot day with the old
// daily_plan.sql, then migrates in place (twice) and checks the new rules.
// Usage: node tests/daily-plan-v2-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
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
  const course = async (slug, title, count, type) => db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${title}','en','en');
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${title} '||n,'${type}' FROM courses CROSS JOIN generate_series(1,${count}) n WHERE slug='${slug}';`)
  await course('math-facts', 'Math Facts', 3, 'math_practice')
  await course('spanish-kids-1', 'Spanish Quest', 3, 'quiz_game')
  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid || ''}', false)`)
  const rows = async (q, args) => (await db.query(q, args)).rows
  await as(family)
  const [rush] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Rush') RETURNING id`, [family])
  const [kid2] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Kid2') RETURNING id`, [family])
  const [parent] = await rows(`SELECT id FROM profiles WHERE user_id=$1 AND role='parent'`, [family])

  // A five-slot day from the old plan, two steps done, then the migration twice.
  await db.exec(await read('daily_plan.sql'))
  const old = await rows('SELECT * FROM daily_plan($1)', [rush.id])
  assert.equal(old.length, 5)
  for (const step of old.slice(0, 2)) await db.query('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [rush.id, step.school_day, step.slot, step.lesson_id])
  // History: a finished Spanish day yesterday.
  await db.query(`INSERT INTO child_daily_steps(profile_id,school_day,slot,lesson_id,completed,cents) VALUES ($1,$2::date-1,5,$3,true,10)`, [rush.id, old[0].school_day, old[4].lesson_id])
  const v2 = await read('daily_plan_v2.sql')
  await db.exec(v2); await db.exec(v2)
  assert.equal((await rows('SELECT count(*)::int AS n FROM child_daily_steps'))[0].n, 6, 'migration keeps every row')

  const plan = async (id = rush.id) => rows('SELECT * FROM daily_plan($1)', [id])
  const finish = async (step, id = rush.id) => (await rows('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [id, step.school_day, step.slot, step.lesson_id]))[0]
  let steps = await plan()
  assert.deepEqual(steps.map(s => [s.slot, s.kind, s.label, s.slug, s.lesson_number, s.paid, s.completed]), [
    [1, 'course_lesson', 'Math Facts', 'math-facts', 1, true, true],
    [2, 'course_lesson', 'Math Facts', 'math-facts', 2, true, true],
    [3, 'course_lesson', 'Math Facts', 'math-facts', 3, true, false],
    [4, 'course_lesson', 'Math Facts', 'math-facts', 3, true, false],
    [5, 'next_lesson', 'Spanish Quest', 'spanish-kids-1', 1, false, false],
  ], 'today keeps its five steps; the unfinished Spanish step follows the new rule (unpaid)')
  const history = (await rows(`SELECT paid, kind FROM child_daily_steps WHERE school_day < $1`, [steps[0].school_day]))[0]
  assert.deepEqual(history, { paid: true, kind: 'next_lesson' }, 'finished history stays a paid step')
  for (const step of steps.slice(2, 4)) assert.equal((await finish(step)).cents, 10)
  assert.deepEqual(await finish(steps[4]), { cents: 0, earned_today: 40, cap: 50, kind: 'unpaid' })
  assert.equal((await rows('SELECT count(*)::int AS n FROM wallet_entries'))[0].n, 4, 'unpaid steps write no wallet row')

  // Default template for a new child: missing courses skipped, never raises.
  steps = await plan(kid2.id)
  const weekday = (await rows(`SELECT extract(isodow FROM (now() AT TIME ZONE 'America/Chicago')::date)::int AS d`))[0].d
  assert.deepEqual(steps.map(s => [s.slot, s.kind, s.slug, s.title, s.paid]), [
    [1, 'course_lesson', 'math-facts', 'Math Facts 1', true],
    [2, 'course_lesson', 'math-facts', 'Math Facts 2', true],
    [3, 'course_lesson', 'math-facts', 'Math Facts 3', true],
    [4, 'course_lesson', 'math-facts', 'Math Facts 3', true],
    [5, 'rotate', 'spanish-kids-1', 'Spanish Quest 1', false],
    [6, 'offline', null, 'Read a real book for 20 minutes', false],
    [7, 'offline', null, 'Handwriting on paper', false],
  ], 'checkups, math-ideas, math-practice, reading-2, word work, grammar, writing, science, social, mind quest and typing do not exist yet; review has nothing due')
  assert.equal(steps[5].label, 'Reading time'); assert.equal(steps[5].lesson_id, null); assert.match(steps[5].note, /Log my book/)
  assert.deepEqual(steps.map(s => s.form), [null, null, null, null, null, 'reading_log', null], 'the reading card is marked by config, not by its words')

  // In order: an offline step cannot jump the queue; paid vs unpaid; cap still 50.
  await assert.rejects(finish(steps[5], kid2.id), /next step/)
  await db.query(`INSERT INTO wallet_entries(user_id,profile_id,cents,kind) VALUES ($1,$2,25,'practice')`, [family, kid2.id])
  assert.equal((await finish(steps[0], kid2.id)).cents, 10)
  assert.equal((await finish(steps[1], kid2.id)).cents, 10)
  assert.deepEqual(await finish(steps[2], kid2.id), { cents: 5, earned_today: 50, cap: 50, kind: 'practice' }, 'cap trims')
  assert.deepEqual(await finish(steps[3], kid2.id), { cents: 0, earned_today: 50, cap: 50, kind: 'practice' }, 'cap stops')
  assert.equal((await finish(steps[3], kid2.id)).cents, 0, 'finishing twice pays nothing more')
  assert.equal((await finish(steps[4], kid2.id)).kind, 'unpaid')
  // Offline step completes with a null lesson id.
  assert.deepEqual(await finish(steps[5], kid2.id), { cents: 0, earned_today: 50, cap: 50, kind: 'unpaid' })
  await assert.rejects(rows('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [kid2.id, steps[6].school_day, steps[6].slot, steps[0].lesson_id]), /next step/, 'wrong lesson for the slot')

  // Skip override: a skipped step is not playable, does not block, does not pay.
  assert.equal((await rows('SELECT skip_plan_step($1,$2) AS n', [kid2.id, 7]))[0].n, 1)
  await assert.rejects(finish(steps[6], kid2.id), /Skipped/)
  await assert.rejects(rows('SELECT skip_plan_step($1,$2) AS n', [kid2.id, 1]), /finished/)
  assert.ok((await plan(kid2.id))[6].skipped)
  assert.equal((await rows('SELECT skip_plan_step($1,$2,false) AS n', [kid2.id, 7]))[0].n, 1, 'undo skip')
  assert.equal((await finish(steps[6], kid2.id)).cents, 0)
  assert.ok((await plan(kid2.id)).every(s => s.completed))

  // Any order: a third child with a custom template.
  const [kid3] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Kid3') RETURNING id`, [family])
  await assert.rejects(rows('SELECT save_plan_template($1,$2)', [kid3.id, JSON.stringify([{ kind: 'next_lesson', config: { course: 'spanish-kids-1' }, paid: true }])]), /only Math Facts/)
  await assert.rejects(rows('SELECT save_plan_template($1,$2)', [kid3.id, JSON.stringify([{ kind: 'offline', config: {} }])]), /needs a title/)
  await assert.rejects(rows('SELECT save_plan_template($1,$2)', [kid3.id, JSON.stringify([{ kind: 'bogus' }])]), /unknown kind/)
  const template = [
    { kind: 'next_lesson', config: { course: 'math-facts' }, paid: true, label: 'Warm-up' },
    { kind: 'offline', config: { title: 'Build with blocks', note: 'Count them' } },
    { kind: 'review', config: {} },
    { kind: 'next_lesson', config: { course: 'reading-2' } },
    { kind: 'next_lesson', config: { course: 'spanish-kids-1' } },
    { kind: 'next_lesson', config: { course: 'spanish-kids-1' } },
    { kind: 'rotate', config: { courses: ['nope', 'spanish-kids-1', 'math-facts'], mode: 'round_robin' } },
  ]
  assert.equal((await rows('SELECT save_plan_template($1,$2) AS n', [kid3.id, JSON.stringify(template)]))[0].n, 7)
  const saved = await rows('SELECT * FROM plan_template($1)', [kid3.id])
  assert.deepEqual(saved.map(t => [t.pos, t.kind, t.paid, t.is_default]).slice(0, 2), [[1, 'next_lesson', true, false], [2, 'offline', false, false]])
  steps = await plan(kid3.id)
  assert.deepEqual(steps.map(s => [s.slot, s.label, s.title, s.paid]), [
    [1, 'Warm-up', 'Math Facts 1', true],
    [2, 'Off screen', 'Build with blocks', false],
    [3, 'Spanish Quest', 'Spanish Quest 1', false],
    [4, 'Spanish Quest', 'Spanish Quest 2', false],
    [5, 'Spanish Quest', 'Spanish Quest 3', false],
  ], 'review skipped, missing course skipped, next_lesson never repeats a lesson the same day, round robin skips the missing course and takes the first never-planned one')
  await assert.rejects(finish(steps[2], kid3.id), /next step/)
  assert.equal((await rows('SELECT set_plan_any_order($1,true) AS v', [kid3.id]))[0].v, true)
  assert.ok((await plan(kid3.id)).every(s => s.any_order))
  assert.equal((await finish(steps[2], kid3.id)).kind, 'unpaid', 'any order: a later step first')
  assert.equal((await finish(steps[1], kid3.id)).cents, 0)
  assert.equal((await finish(steps[0], kid3.id)).cents, 10, 'paid template slot pays')
  await db.query('SELECT set_plan_any_order($1,false)', [kid3.id])

  // Rebuild today from a changed template: finished and skipped steps stay,
  // the rest is rebuilt, slots renumber in template order.
  await db.query('SELECT skip_plan_step($1,$2)', [kid3.id, 4])
  await db.query('SELECT save_plan_template($1,$2)', [kid3.id, JSON.stringify([
    template[0], template[1], { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 2 }, paid: true }, template[4], template[5],
  ])])
  await db.query('SELECT rebuild_today_plan($1)', [kid3.id])
  steps = await plan(kid3.id)
  assert.deepEqual(steps.map(s => [s.slot, s.title, s.completed, s.skipped]), [
    [1, 'Math Facts 1', true, false],
    [2, 'Build with blocks', true, false],
    [3, 'Math Facts 2', false, false],
    [4, 'Spanish Quest 1', true, false],
    [5, 'Spanish Quest 2', false, true],
  ])
  // Sick day: skip everything left.
  assert.equal((await rows('SELECT skip_plan_step($1,NULL) AS n', [kid3.id]))[0].n, 2)
  // Back to the default.
  await db.query('SELECT save_plan_template($1,NULL)', [kid3.id])
  assert.ok((await rows('SELECT * FROM plan_template($1)', [kid3.id])).every(t => t.is_default))

  // Next day: the default template builds; missing content still never raises.
  await db.exec("UPDATE child_daily_steps SET school_day=school_day-1; UPDATE wallet_entries SET created_at=created_at-interval '1 day'")
  steps = await plan()
  assert.equal(steps.length, 7)
  assert.equal(steps[4].slug, 'spanish-kids-1')
  assert.equal(steps[4].lesson_number, 2, 'next Spanish lesson after the ones done')
  await course('reading-2', 'Reading', 2, 'visual')
  await db.exec("UPDATE child_daily_steps SET school_day=school_day-1")
  steps = await plan()
  assert.deepEqual(steps.map(s => s.slug), ['math-facts', 'math-facts', 'math-facts', 'math-facts', 'reading-2', 'spanish-kids-1', null, null], 'a new course joins the next day it is built')
  // Weekday rotation: Monday the first available course, Tuesday the second, and so on.
  const [kid4] = await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,'Kid4') RETURNING id`, [family])
  await db.query('SELECT save_plan_template($1,$2)', [kid4.id, JSON.stringify([{ kind: 'rotate', config: { courses: ['math-facts', 'missing', 'spanish-kids-1', 'reading-2'] } }])])
  const rotation = ['math-facts', 'spanish-kids-1', 'reading-2']
  assert.deepEqual((await plan(kid4.id)).map(s => s.slug), [rotation[(weekday - 1) % 3]])

  // "once" and "free": the placement check (checkups 1) leads the default day
  // until it is finished (a skip is for its own day), and never holds it up.
  await course('checkups', 'Check-ups', 4, 'checkpoint')
  const kid = async name => (await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,$2) RETURNING id`, [family, name]))[0]
  const nextDay = () => db.exec("UPDATE child_daily_steps SET school_day=school_day-10000; UPDATE child_daily_steps SET school_day=school_day+9999")
  const [k5, k6, k7] = [await kid('Kid5'), await kid('Kid6'), await kid('Kid7')]
  for (const k of [k5, k6, k7]) {
    const first = (await plan(k.id))[0]
    assert.deepEqual([first.slot, first.label, first.title, first.paid, first.lesson_type], [1, 'Getting started', 'Check-ups 1', false, 'checkpoint'])
    assert.match(first.note, /stop after any part/)
  }
  // Kid7 leaves the check-up for later: the rest of the day opens in order.
  {
    const steps = await plan(k7.id)
    assert.deepEqual(steps.map(s => s.free), steps.map((_, i) => i === 0), 'daily_plan() says which steps are free')
    await assert.rejects(finish(steps[2], k7.id), /next step/, 'the other steps still go in order')
    assert.equal((await finish(steps[1], k7.id)).cents, 10, 'Math Facts does not wait for the check-up')
    assert.equal((await finish(steps[2], k7.id)).cents, 10)
  }
  // A free step late in the day can be done first; and a day built from an
  // older template follows the flag as soon as the template has it.
  {
    const k8 = await kid('Kid8')
    const slots = free => JSON.stringify([{ kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 }, paid: true },
      { kind: 'next_lesson', config: { course: 'reading-2' } }, { kind: 'offline', config: { title: 'Piano', ...(free ? { free: true } : {}) } }])
    await db.query('SELECT save_plan_template($1,$2)', [k8.id, slots(false)])
    let steps = await plan(k8.id)
    assert.ok(steps.every(s => s.free === false))
    await assert.rejects(finish(steps[2], k8.id), /next step/)
    await db.query('SELECT save_plan_template($1,$2)', [k8.id, slots(true)])
    steps = await plan(k8.id)
    assert.deepEqual(steps.map(s => s.free), [false, false, true], 'no rebuild needed')
    assert.equal((await finish(steps[2], k8.id)).kind, 'unpaid')
    await assert.rejects(finish(steps[1], k8.id), /next step/)
    // Two slots with the same content: only the one marked free is.
    const twice = [{ kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3 }, paid: true }, { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3, free: true }, paid: true }]
    await db.query('SELECT save_plan_template($1,$2)', [k8.id, JSON.stringify(twice)])
    await db.query('DELETE FROM child_daily_steps WHERE profile_id=$1', [k8.id])
    assert.deepEqual((await plan(k8.id)).map(s => s.free), [false, true])
    // Times Tables is a math fact slot: it may pay, through the same rule and cap.
    await course('times-tables', 'Times Tables', 2, 'math_practice')
    await db.query('SELECT save_plan_template($1,$2)', [k8.id, JSON.stringify([{ kind: 'next_lesson', config: { course: 'times-tables' }, paid: true, label: 'Times Tables' }])])
    await db.query('DELETE FROM child_daily_steps WHERE profile_id=$1', [k8.id])
    const [times] = await plan(k8.id)
    assert.deepEqual([times.slug, times.lesson_number, times.paid], ['times-tables', 1, true])
    assert.deepEqual(await finish(times, k8.id), { cents: 10, earned_today: 10, cap: 50, kind: 'practice' })
    await assert.rejects(rows('SELECT save_plan_template($1,$2)', [k8.id, JSON.stringify([{ kind: 'rotate', config: { courses: ['times-tables'] }, paid: true }])]), /only Math Facts/)
  }
  await finish((await plan(k5.id))[0], k5.id) // Kid5 finishes it
  await db.query('SELECT skip_plan_step($1,1)', [k6.id]) // a parent skips it for Kid6; Kid7 leaves it undone
  await db.query('SELECT rebuild_today_plan($1)', [k6.id])
  assert.equal((await plan(k6.id))[0].skipped, true, 'skipped today stays skipped on a rebuild')
  await nextDay()
  assert.notEqual((await plan(k5.id))[0].slug, 'checkups', 'finished: gone')
  assert.deepEqual((await plan(k6.id)).slice(0, 1).map(s => [s.slug, s.skipped, s.completed]), [['checkups', false, false]], 'skipped on an earlier day: back until it is finished')
  await finish((await plan(k6.id))[0], k6.id)
  assert.equal((await plan(k7.id))[0].slug, 'checkups', 'not done yet: offered again to resume')
  await db.query(`INSERT INTO user_progress(user_id,profile_id,lesson_id,status) SELECT $1,$2,l.id,'completed' FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='checkups' AND l.lesson_number=1`, [family, k7.id])
  await nextDay()
  assert.notEqual((await plan(k7.id))[0].slug, 'checkups', 'finished outside the plan: gone')
  assert.equal((await plan(k7.id)).filter(s => s.slug === 'checkups').length, 0)
  for (const [bad, msg] of [[{ kind: 'course_lesson', config: { course: 'checkups', lesson_number: 1, once: 'yes' } }, /once/],
    [{ kind: 'offline', config: { title: 'Card', once: true } }, /once/], [{ kind: 'offline', config: { title: 'Card', form: 'quiz' } }, /form/],
    [{ kind: 'next_lesson', config: { course: 'reading-2', form: 'reading_log' } }, /form/]]) {
    await assert.rejects(rows('SELECT save_plan_template($1,$2)', [k5.id, JSON.stringify([bad])]), msg)
  }

  // Ownership and grants.
  await as(other)
  for (const q of ['SELECT * FROM daily_plan($1)', 'SELECT * FROM plan_template($1)', 'SELECT save_plan_template($1,NULL)', 'SELECT set_plan_any_order($1,true)', 'SELECT skip_plan_step($1,1)', 'SELECT rebuild_today_plan($1)'])
    await assert.rejects(db.query(q, [rush.id]), /unavailable/, q)
  await as(family)
  await assert.rejects(plan(parent.id), /unavailable/)
  const priv = async sig => (await rows(`SELECT has_function_privilege('authenticated',$1,'execute') AS ok`, [sig]))[0].ok
  for (const sig of ['daily_plan(uuid)', 'finish_daily_step(uuid,date,integer,uuid)', 'plan_template(uuid)', 'save_plan_template(uuid,jsonb)', 'set_plan_any_order(uuid,boolean)', 'skip_plan_step(uuid,integer,boolean)', 'rebuild_today_plan(uuid)'])
    assert.equal(await priv(sig), true, sig)
  for (const sig of ['plan_build_steps(uuid,date)', 'plan_next_lesson(uuid,uuid,date,text)', 'award_wallet(uuid,text,uuid)', 'plan_child_user(uuid)', 'plan_step_free(uuid,date,integer)', 'plan_once_retired(uuid,uuid,date)'])
    assert.equal(await priv(sig), false, sig)
  assert.equal(await priv('daily_plan(uuid)'), true)
  assert.equal((await rows(`SELECT has_table_privilege('authenticated','public.daily_plan_templates','select') AS ok`))[0].ok, false)
  await db.exec(await read('setup_wallet.sql'))
  assert.equal(await priv('award_wallet(uuid,text,uuid)'), false, 'rerunning wallet setup keeps award_wallet closed')
  const todayBefore = await plan()
  assert.equal(todayBefore.length, 9, 'Rush: the four sets, the check-up, reading, Spanish and the two cards')
  await db.exec(v2)
  assert.deepEqual(await plan(), todayBefore, 'a third run of the migration keeps today')
  console.log('PASS: in-place migration (twice), default template with missing courses skipped, paid vs unpaid, 50 cent cap, in order vs any order, offline steps, skip and rebuild overrides, ownership and grants; once slots stay until finished; free steps never hold up the day; a Times Tables slot can pay; reading card form by config')
} finally { await db.close() }
