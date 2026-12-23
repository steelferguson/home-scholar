// Offline Postgres check that the weekly summary's preview of next week
// (previewDays() in src/lib/weeklySummary.js) plans what the database plans:
// the 90 school days of a semester on the default template, a custom template, and a start in the
// middle of the semester with a reading start, each compared step by step
// with plan_build_steps() when every step is finished every day.
// Usage: node tests/weekly-summary-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { previewDays } from '../src/lib/weeklySummary.js'
import { DEFAULT_PLAN } from '../src/lib/dailyPlan.js'
import { createForecast, forecastDay, finishDay } from '../src/lib/planForecast.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const rows = async (q, args) => (await db.query(q, args)).rows
const family = '00000000-0000-4000-8000-000000000001'
const COURSES = { checkups: 4, 'math-facts': 6, 'math-ideas': 52, 'math-practice': 85, 'reading-2': 120, 'reading-skills': 13, 'word-work-2': 36, 'grammar-2': 36,
  'grammar-ideas': 17, 'writing-2': 42, 'science-2': 20, 'science-practice': 31, 'social-2': 20, 'social-practice': 33, 'mind-quest': 12, 'typing-1': 3, 'spanish-kids-1': 6,
  'money-smart': 6, 'math-strategies': 7, 'reading-stories': 30 }
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(`INSERT INTO auth.users VALUES ('${family}');`)
  for (const file of ['migrate_child_profiles', 'setup_wallet', 'setup_lesson_types', 'daily_plan', 'daily_plan_v2', 'setup_skills', 'setup_checkpoints']) await db.exec(await read(`${file}.sql`))
  for (const [slug, n] of Object.entries(COURSES)) await db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('${slug}','${slug}','en','en') ON CONFLICT (slug) DO NOTHING;
    INSERT INTO lessons(course_id,lesson_number,title,lesson_type) SELECT id,n,'${slug} '||n,'visual' FROM courses CROSS JOIN generate_series(1,${n}) n WHERE slug='${slug}' ON CONFLICT DO NOTHING;`)
  await db.exec(await read('setup_plan_order.sql'))
  await db.exec(`SELECT set_config('test.uid', '${family}', false)`)
  const all = await rows(`SELECT l.id, c.slug, l.lesson_number, l.title, l.lesson_type, l.plan_order FROM lessons l JOIN courses c ON c.id=l.course_id`)
  const courses = Object.keys(COURSES).map(slug => ({ slug, title: slug, lessons: all.filter(l => l.slug === slug) }))
  // The same courses as a database without the plan_order column gives them.
  const bare = courses.map(c => ({ ...c, lessons: c.lessons.map(l => ({ id: l.id, lesson_number: l.lesson_number, title: l.title, lesson_type: l.lesson_type })) }))
  const kid = async name => (await rows(`INSERT INTO profiles(user_id,name) VALUES ($1,$2) RETURNING id`, [family, name]))[0].id
  const days = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2027, 0, 11 + Math.floor(i / 5) * 7 + (i % 5))).toISOString().slice(0, 10))
  const build = async (id, list) => {
    const out = []
    for (const day of list) {
      await db.query('SELECT plan_build_steps($1,$2::date)', [id, day])
      out.push((await rows(`SELECT s.kind, s.course_slug AS slug, l.lesson_number AS n, s.title FROM child_daily_steps s LEFT JOIN lessons l ON l.id=s.lesson_id
        WHERE s.profile_id=$1 AND s.school_day=$2::date ORDER BY s.slot`, [id, day])).map(s => (s.kind === 'offline' ? s.title : `${s.slug} ${s.n}`)))
      await db.query('UPDATE child_daily_steps SET completed=true WHERE profile_id=$1 AND school_day=$2::date', [id, day])
    }
    return out
  }
  const mine = args => previewDays(args).map(d => d.steps.map(s => (s.kind === 'offline' ? s.title : `${s.course} ${s.lesson}`)))

  // 1. The default template from the first day.
  const a = await kid('A')
  const sql = await build(a, days)
  assert.deepEqual(mine({ courses, days }), sql, 'default plan, 90 school days')
  assert.deepEqual(mine({ courses: bare, days }), sql, 'the same without the plan_order column (planOrder.js)')

  // The Progress section's forecast (the pace, tests/plan-pace.test.js) walks the same days.
  const state = createForecast(courses.map(c => ({ ...c, lessons: c.lessons.map(l => ({ id: l.id, slug: c.slug, number: l.lesson_number, title: l.title, type: l.lesson_type, done: false })) })))
  assert.deepEqual(days.map(day => {
    const steps = forecastDay(state, DEFAULT_PLAN, day)
    finishDay(state, steps, day)
    return steps.map(s => (s.kind === 'offline' ? s.title : `${s.slug} ${s.lesson.number}`))
  }), sql, 'the forecast plans the same 90 days')

  // 2. A custom template: round robin, a group, pairs, next_lesson.
  const b = await kid('B')
  const slots = [
    { kind: 'next_lesson', config: { course: 'writing-2' } },
    { kind: 'rotate', config: { courses: ['mind-quest', ['typing-1', 'spanish-kids-1'], 'science-2'], mode: 'round_robin', pairs: { 'science-2': 'science-practice' } } },
    { kind: 'rotate', config: { courses: ['typing-1', 'checkups', 'no-such-course'], mode: 'weekday', drop_finished: true } },
    { kind: 'offline', config: { title: 'Piano' } },
  ]
  await rows('SELECT save_plan_template($1,$2)', [b, JSON.stringify(slots)])
  assert.deepEqual(mine({ slots, courses, days: days.slice(0, 40) }), await build(b, days.slice(0, 40)), 'custom template, 40 school days')

  // 3. From the middle: finished lessons, whose turn it was, and a reading start.
  const c = await kid('C')
  await db.query(`INSERT INTO child_settings(profile_id, extra) VALUES ($1, '{"reading_start": 21}')`, [c])
  await build(c, days.slice(0, 17))
  const history = await rows(`SELECT lesson_id, course_slug, school_day::text AS day FROM child_daily_steps WHERE profile_id=$1 AND lesson_id IS NOT NULL ORDER BY school_day`, [c])
  const done = Object.fromEntries(history.map(h => [h.lesson_id, h.day])), planned = Object.fromEntries(history.map(h => [h.course_slug, h.day]))
  assert.deepEqual(mine({ slots: DEFAULT_PLAN, courses, done, planned, readingStart: 21, days: days.slice(17, 40) }), await build(c, days.slice(17, 40)), 'from the middle of the semester')
  console.log('PASS: the next-week preview and the pace forecast plan exactly what plan_build_steps() plans (default 90 days, custom 40 days, mid-semester 23 days with a reading start)')
} finally { await db.close() }
