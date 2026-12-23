// Exercises scripts/setup_word_taps.sql on a real Postgres engine (PGlite):
// refuses to run without daily_plan_v2.sql, safe to re-run, one row per word,
// lesson and day with a count, only the signed-in family's children, no direct
// table access, and the date range read. No credentials, no network.
// Usage: node tests/word-taps-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { summarizeTaps } from '../src/lib/wordTaps.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')

const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'
const course = '00000000-0000-4000-8000-000000000003', lesson = '00000000-0000-4000-8000-000000000004', lesson2 = '00000000-0000-4000-8000-000000000005'
const db = new PGlite()
const rows = async (q, args) => (await db.query(q, args)).rows
const as = uid => db.exec(`SELECT set_config('test.uid', '${uid}', false)`)
const tap = (profile, word, l = lesson, meaning = null) => rows('SELECT log_word_tap($1,$2,$3,$4) AS n', [profile, l, word, meaning]).then(r => r[0].n)
const taps = (profile, from = null, to = null) => rows('SELECT child_word_taps($1,$2,$3) AS w', [profile, from, to]).then(r => r[0].w)
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;
    GRANT USAGE ON SCHEMA auth, public TO authenticated, anon;
    INSERT INTO auth.users VALUES ('${family}'), ('${other}');`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
  const script = await read('setup_word_taps.sql')
  await assert.rejects(db.exec(script), /daily_plan_v2\.sql first/)
  await db.exec('ROLLBACK')
  // The one function the script needs, exactly as daily_plan_v2.sql defines it.
  const plan = await read('daily_plan_v2.sql')
  const from = plan.indexOf('CREATE OR REPLACE FUNCTION public.plan_child_user')
  await db.exec(plan.slice(from, plan.indexOf('END $$;', from) + 7))
  await db.exec(script)
  await db.exec(`INSERT INTO courses(id,slug,title,language_from,language_to) VALUES ('${course}','science-2','Science','English','English');
    INSERT INTO lessons(id,course_id,lesson_number,title) VALUES ('${lesson}','${course}',1,'What Is It Like?'), ('${lesson2}','${course}',2,'Solid, Liquid, Gas');`)
  const child = async (uid, name, role = 'child') => (await rows('INSERT INTO profiles(user_id,name,role) VALUES ($1,$2,$3) RETURNING id', [uid, name, role]))[0].id
  const rush = await child(family, 'Rush'), parent = await child(family, 'Parent', 'parent'), stranger = await child(other, 'Someone')

  await as(family)
  await db.exec('SET ROLE authenticated')
  // One row per word, lesson and day, with a count.
  assert.equal(await tap(rush, 'Flexible', lesson, 'bends without breaking'), 1)
  assert.equal(await tap(rush, ' flexible '), 2, 'same word whatever the case')
  assert.equal(await tap(rush, 'flexible', lesson2), 1, 'another lesson is another row')
  assert.equal(await tap(rush, 'texture', lesson, 'how it feels'), 1)
  let got = await taps(rush)
  assert.deepEqual(got.map(r => [r.word, r.lesson_title, r.taps]), [['flexible', 'What Is It Like?', 2], ['flexible', 'Solid, Liquid, Gas', 1], ['texture', 'What Is It Like?', 1]])
  assert.equal(got[0].meaning, 'bends without breaking', 'a later tap without a meaning keeps it')
  assert.equal(got[0].course_title, 'Science')
  assert.deepEqual(summarizeTaps(got).map(w => [w.word, w.taps, w.lessons.length]), [['flexible', 3, 2], ['texture', 1, 1]])

  // Nobody else's child, no parent profile, no nonsense, no table access.
  await assert.rejects(tap(stranger, 'flexible'), /unavailable/)
  await assert.rejects(tap(parent, 'flexible'), /unavailable/)
  await assert.rejects(taps(stranger), /unavailable/)
  await assert.rejects(tap(rush, '  '), /1 to 60/)
  await assert.rejects(tap(rush, 'x'.repeat(61)), /1 to 60/)
  await assert.rejects(tap(rush, 'flexible', course), /Unknown lesson/)
  await assert.rejects(rows('SELECT * FROM word_taps'), /permission denied/)
  await assert.rejects(rows(`INSERT INTO word_taps(profile_id,word,lesson_id,school_day) VALUES ('${rush}','x','${lesson}','2026-01-01')`), /permission denied/)
  await as(other)
  await assert.rejects(taps(rush), /unavailable/)
  await as('')
  await assert.rejects(tap(rush, 'flexible'), /unavailable/)
  await db.exec('SET ROLE anon')
  await assert.rejects(tap(rush, 'flexible'), /permission denied/)
  await db.exec('RESET ROLE')

  // Date ranges, and the limits.
  await as(family)
  await db.exec(`INSERT INTO word_taps(profile_id,word,lesson_id,school_day,taps,meaning) VALUES
    ('${rush}','rigid','${lesson}','2026-01-05',4,'stiff'), ('${rush}','rigid','${lesson}','2026-01-06',3,'stays stiff'), ('${rush}','matter','${lesson}','2026-01-12',1,NULL)`)
  got = await taps(rush, '2026-01-05', '2026-01-11')
  assert.deepEqual(got.map(r => [r.word, r.taps, r.days, r.last_day, r.meaning]), [['rigid', 7, 2, '2026-01-06', 'stays stiff']])
  assert.equal((await taps(rush, '2026-01-06', null)).find(r => r.word === 'rigid').taps, 3)
  assert.deepEqual((await taps(rush, '2025-01-01', '2025-02-01')), [])
  for (let i = 0; i < 60; i++) await tap(rush, 'texture')
  assert.equal(await tap(rush, 'texture'), 50, 'the count stops at 50')
  const n = (await rows(`SELECT count(*)::int AS n FROM word_taps WHERE school_day > '2026-02-01'`))[0].n
  for (let i = n; i < 200; i++) await tap(rush, `word ${i}`)
  await assert.rejects(tap(rush, 'one more'), /Enough words/)
  assert.equal(await tap(rush, 'flexible'), 3, 'a word already there still counts')

  // Re-running keeps the rows.
  const before = (await rows('SELECT count(*)::int AS n FROM word_taps'))[0].n
  await db.exec(script); await db.exec(script)
  assert.equal((await rows('SELECT count(*)::int AS n FROM word_taps'))[0].n, before)
  await db.query('DELETE FROM profiles WHERE id=$1', [rush])
  assert.equal((await rows('SELECT count(*)::int AS n FROM word_taps'))[0].n, 0, 'removed with the child')
  console.log('PASS: word taps counted per word, lesson and day; family children only; no table access; date ranges; daily limits; safe to re-run')
} finally { await db.close() }
