// Exercises scripts/setup_public_access.sql on a real Postgres engine (PGlite):
// two accounts, the family (in family_accounts) and a stranger, each with a
// parent and a child. Queries run as the authenticated role (SET ROLE), so row
// security applies; the superuser running the setup is exempt from it.
// Default privileges grant every new table and function to anon and
// authenticated, as Supabase does, so the script's own revokes are what keep
// family_accounts closed. No credentials, no network.
// Usage: node tests/public-access-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
  // The July tables with the live policies (read 2026-12-22).
  await db.exec(`
    CREATE TABLE public.course_assignments (profile_id uuid NOT NULL, course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
      assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (profile_id, course_id));
    ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY assignments_select_own ON public.course_assignments FOR SELECT USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE POLICY assignments_insert_own ON public.course_assignments FOR INSERT WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE POLICY assignments_delete_own ON public.course_assignments FOR DELETE USING (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()));
    CREATE TABLE public.flashcard_decks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, title text);
    ALTER TABLE public.flashcard_decks ENABLE ROW LEVEL SECURITY;
    CREATE POLICY decks_public_read ON public.flashcard_decks FOR SELECT USING (true);`)
  await db.exec(await read('setup_lesson_types.sql'))

  const family = id(1), stranger = id(2)
  const freeCourse = id(11), paidCourse = id(12), familyCourse = id(13)
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'),('${stranger}');
    INSERT INTO courses(id,slug,title,language_from,language_to) VALUES
      ('${freeCourse}','free-course','Free','en','en'),('${paidCourse}','paid-course','Paid','en','en'),('${familyCourse}','family-course','Family','en','en'),
      (gen_random_uuid(),'math-facts','Math Facts','en','en');
    INSERT INTO lessons(course_id,lesson_number,title) VALUES ('${freeCourse}',1,'One'),('${paidCourse}',1,'One'),('${familyCourse}',1,'One');
    INSERT INTO flashcard_decks(slug,title) VALUES ('math-facts','Math Facts'),('spelling-2','Spelling (grade 2)');`)
  const person = async (user, name, role) => (await db.query(`INSERT INTO profiles(user_id,name,role) VALUES ($1,$2,$3) RETURNING id`, [user, name, role])).rows[0].id
  await person(family, 'Parent', 'parent'); const familyChild = await person(family, 'Rush', 'child')
  await person(stranger, 'Parent', 'parent'); const strangerChild = await person(stranger, 'Kid', 'child')
  const planned = async profile => (await db.query(`SELECT public.is_planned_child($1) AS v`, [profile])).rows[0].v
  assert.equal(await planned(strangerChild), true, 'before the script: every child follows a plan')

  const script = await read('setup_public_access.sql')
  await db.exec(script); await db.exec(script)
  await db.exec(`UPDATE courses SET tier = 'free' WHERE slug = 'free-course'; UPDATE courses SET tier = 'paid' WHERE slug = 'paid-course';
    INSERT INTO public.family_accounts(user_id) VALUES ('${family}');`)
  assert.equal((await db.query(`SELECT tier FROM courses WHERE slug = 'math-facts'`)).rows[0].tier, 'free', 'the five free slugs are free')
  assert.equal((await db.query(`SELECT tier FROM courses WHERE slug = 'family-course'`)).rows[0].tier, 'family', 'everything else defaults to family')
  await db.exec(`INSERT INTO courses(slug,title,language_from,language_to) VALUES ('easy-math','Easy Math','en','en'),('new-course','New','en','en')`)
  assert.deepEqual((await db.query(`SELECT slug, tier FROM courses WHERE slug IN ('easy-math','new-course') ORDER BY slug`)).rows,
    [{ slug: 'easy-math', tier: 'free' }, { slug: 'new-course', tier: 'family' }], 'a free slug seeded later starts free; a new course is family')

  // Decks have their own tier: only math-facts is free. The deck is seeded after the script on a fresh database.
  const deckTiers = async () => Object.fromEntries((await db.query(`SELECT slug, tier FROM flashcard_decks`)).rows.map(d => [d.slug, d.tier]))
  assert.deepEqual(await deckTiers(), { 'math-facts': 'free', 'spelling-2': 'family' }, 'existing decks: only math-facts is free')
  await db.exec(`DELETE FROM flashcard_decks WHERE slug = 'math-facts';
    INSERT INTO flashcard_decks(slug,title) VALUES ('math-facts','Math Facts'),('new-deck','New')`)
  assert.deepEqual(await deckTiers(), { 'math-facts': 'free', 'spelling-2': 'family', 'new-deck': 'family' }, 'math-facts seeded later starts free; a new deck is family')
  await assert.rejects(db.query(`UPDATE flashcard_decks SET tier = 'other' WHERE slug = 'new-deck'`), /check constraint/, 'deck tiers are checked')

  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid}', false)`)
  const q = async (sql, args, role = 'authenticated') => {
    await db.exec(`SET ROLE ${role}`)
    try { return await db.query(sql, args) } finally { await db.exec('RESET ROLE') }
  }
  const slugs = result => result.rows.map(r => r.slug)
  const count = result => result.rows.length

  await as(stranger)
  assert.deepEqual(slugs(await q(`select slug from courses order by slug`)), ['easy-math', 'free-course', 'math-facts'], 'stranger sees free courses only')
  assert.equal(count(await q(`select 1 from lessons`)), 1, 'stranger sees the free course lesson only')
  assert.equal(count(await q(`select 1 from profiles`)), 2, 'own parent and child only')
  assert.equal(count(await q(`select 1 from course_assignments`)), 0, "the family's rows are invisible")
  assert.equal(count(await q(`select 1 from flashcard_decks`)), 1, 'a signed-in stranger reads the deck (free Math Facts steering)')
  assert.deepEqual(slugs(await q(`select slug from flashcard_decks`)), ['math-facts'], 'a stranger reads no family deck')
  // No write policy on decks: a stranger cannot open one up or add one.
  for (const sql of [`update flashcard_decks set tier = 'free' returning slug`, `delete from flashcard_decks returning slug`])
    assert.equal(count(await q(sql)), 0, `${sql}: touches no deck`)
  await assert.rejects(q(`insert into flashcard_decks(slug,title,tier) values ('mine','Mine','free')`), /row-level security/, 'a stranger cannot add a deck')
  assert.deepEqual(await deckTiers(), { 'math-facts': 'free', 'spelling-2': 'family', 'new-deck': 'family' }, 'deck tiers are unchanged')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [strangerChild, familyCourse]), /row-level security/, 'cannot assign a family course')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [strangerChild, paidCourse]), /row-level security/, 'cannot assign a paid course')
  await assert.rejects(q(`insert into course_assignments values ($1,$2)`, [familyChild, freeCourse]), /row-level security/, "cannot assign to another family's child")
  await q(`insert into course_assignments values ($1,$2)`, [strangerChild, freeCourse])
  assert.equal((await q(`select is_family_account()`)).rows[0].is_family_account, false)
  assert.equal((await q(`select is_family_account($1)`, [family])).rows[0].is_family_account, false, 'a stranger cannot probe the family id')
  await assert.rejects(q(`select 1 from family_accounts`), /permission denied/, 'family_accounts has no grants')
  // A stranger who signed up before launch and had a family course ticked.
  await db.query(`INSERT INTO course_assignments VALUES ($1,$2)`, [strangerChild, familyCourse])
  assert.deepEqual(slugs(await q(`select c.slug from course_assignments a join courses c on c.id = a.course_id`)), ['free-course'], 'an old family assignment shows no course')

  await as(family)
  assert.equal(count(await q(`select 1 from courses`)), 6, 'the family sees every course')
  assert.equal(count(await q(`select 1 from lessons`)), 3)
  assert.deepEqual(slugs(await q(`select slug from flashcard_decks order by slug`)), ['math-facts', 'new-deck', 'spelling-2'], 'the family reads every deck')
  await q(`insert into course_assignments values ($1,$2)`, [familyChild, familyCourse])
  assert.equal((await q(`select is_family_account()`)).rows[0].is_family_account, true)
  await as('')
  // The seeds call is_planned_child with no signed-in user.
  assert.equal(await planned(strangerChild), false, 'a stranger child gets no second grade seed')
  assert.equal(await planned(familyChild), true, 'the family child still does')
  assert.equal(count(await q(`select 1 from flashcard_decks`, [], 'anon')), 0, 'signed out: no decks')
  assert.equal(count(await q(`select 1 from courses`, [], 'anon')), 0, 'signed out: no courses')
  assert.equal((await db.query(`select is_family_account($1)`, [family])).rows[0].is_family_account, true, 'no signed-in user (seeds): answers for any id')
  assert.equal((await db.query(`select is_family_account($1)`, [stranger])).rows[0].is_family_account, false)

  // ---- Finishing and paying (Task 2) ----
  // A third account copies the family's names: free_choice.sql and
  // seed_starter_courses.sql must pick the family's Zinc and Rush only.
  const copycat = id(3)
  await db.exec(`INSERT INTO auth.users VALUES ('${copycat}')`)
  const zinc = await person(family, 'Zinc', 'child')
  const copyRush = await person(copycat, 'Rush', 'child'); const copyZinc = await person(copycat, 'Zinc', 'child')
  const su = (sql, args) => db.query(sql, args)
  const lessonOf = async course => (await su(`SELECT id FROM lessons WHERE course_id = $1`, [course])).rows[0].id
  const freeLesson = await lessonOf(freeCourse), familyLesson = await lessonOf(familyCourse)
  const wallet = await read('setup_wallet.sql'); await db.exec(wallet); await db.exec(wallet)
  const freeChoice = await read('free_choice.sql')
  await db.exec(freeChoice)
  assert.equal(count(await su('SELECT 1 FROM free_choice_profiles')), 0)
  await db.query("select set_config('scholar.choice_profile', $1, false)", [copyZinc])
  await assert.rejects(db.exec(freeChoice), /Choose a family profile/)
  await db.exec('ROLLBACK')
  await db.query("select set_config('scholar.choice_profile', $1, false)", [zinc])
  await db.exec(freeChoice); await db.exec(freeChoice)
  assert.deepEqual((await su(`SELECT profile_id FROM free_choice_profiles`)).rows.map(r => r.profile_id), [zinc], "free choice picks the family's Zinc only")
  const jett = await read('seed_starter_courses.sql')
  await db.exec(jett)
  assert.equal(count(await su('SELECT 1 FROM free_choice_profiles')), 1)
  const starter = await person(family, 'Jett', 'child')
  await db.query("select set_config('scholar.starter_profile', $1, false)", [starter])
  await db.exec(jett); await db.exec(jett)
  assert.equal(count(await su('SELECT 1 FROM course_assignments WHERE profile_id=$1', [starter])), 3)
  assert.deepEqual((await su(`SELECT user_id FROM profiles WHERE name = 'Jett'`)).rows.map(r => r.user_id), [family], 'Jett is added to the family only')
  assert.equal(count(await su(`SELECT 1 FROM course_assignments WHERE profile_id IN ($1, $2)`, [copyRush, copyZinc])), 0, 'the copycat gets no course')

  const attempt = n => id(100 + n)
  const finish = async (profile, lesson, attemptId) => (await q(`select finish_free_choice($1,$2,$3) as v`, [profile, lesson, attemptId])).rows[0].v
  await as(stranger)
  assert.equal(await finish(strangerChild, freeLesson, attempt(1)), 0, 'first finish')
  assert.equal(await finish(strangerChild, freeLesson, attempt(1)), 0, 'same attempt is idempotent')
  assert.equal(await finish(strangerChild, freeLesson, attempt(2)), -1, 'repeat')
  assert.equal(await finish(strangerChild, freeLesson, attempt(2)), -1, 'a replayed repeat is still a repeat')
  assert.equal(await finish(strangerChild, freeLesson, attempt(1)), 0, 'the first attempt replayed after a repeat is still a first finish')
  await assert.rejects(finish(strangerChild, familyLesson, attempt(3)), /not available/, 'not a free course')
  await assert.rejects(finish(familyChild, freeLesson, attempt(4)), /unavailable/, 'not their child')
  assert.equal(count(await su(`select 1 from user_progress where profile_id = $1 and lesson_id = $2 and status = 'completed'`, [strangerChild, freeLesson])), 1, 'the finish is recorded')
  assert.equal(count(await su(`select 1 from wallet_entries where profile_id = $1`, [strangerChild])), 0, 'no wallet row')
  await assert.rejects(q(`select * from award_wallet($1,'practice',null)`, [strangerChild]), /not available/)
  await assert.rejects(q(`insert into wallet_entries(user_id,profile_id,cents,kind,reason) values ($1,$2,500,'adjustment','x')`, [stranger, strangerChild]), /row-level security/)
  assert.equal(count(await q(`select * from wallet_summary()`)), 0, 'no wallet for a public account')

  // The family: award_wallet (open until a daily plan exists), adjustments
  // and the summary still work, and Zinc is still paid on free choice.
  await as(family)
  assert.equal((await q(`select * from award_wallet($1,'practice',null)`, [familyChild])).rows[0].cents, 10, 'award_wallet still pays the family')
  await q(`insert into wallet_entries(user_id,profile_id,cents,kind,reason) values ($1,$2,25,'adjustment','birthday')`, [family, zinc])
  assert.equal(count(await q(`select * from wallet_summary()`)), 3, 'a row per family child')
  await as('')
  await db.exec(await read('setup_reading.sql'))
  await db.exec(await read('daily_plan.sql'))
  await as(family)
  assert.equal(await finish(zinc, familyLesson, attempt(5)), 10, 'family free choice still pays 10 cents')
  assert.equal(await finish(zinc, familyLesson, attempt(5)), 10, 'and a replayed attempt returns the same')
  assert.equal(count(await su(`select 1 from wallet_entries where profile_id = $1 and cents = 10 and kind = 'lesson'`, [zinc])), 1)

  // The daily plan, then every family feature script that takes a profile id.
  await as('')
  const v2 = await read('daily_plan_v2.sql'); await db.exec(v2); await db.exec(v2)
  for (const file of ['setup_skills.sql', 'setup_checkpoints.sql', 'setup_review.sql', 'setup_review_rating.sql', 'setup_engagement.sql', 'setup_reports.sql', 'setup_semester.sql', 'setup_word_taps.sql'])
    await db.exec(await read(file))
  const today = `(now() AT TIME ZONE 'America/Chicago')::date`
  const planCalls = [`select * from daily_plan($1)`, `select * from finish_daily_step($1, ${today}, 1, null)`, `select * from plan_template($1)`,
    `select save_plan_template($1, null)`, `select set_plan_any_order($1, true)`, `select skip_plan_step($1, 1)`, `select rebuild_today_plan($1)`]
  await as(stranger)
  for (const call of planCalls) await assert.rejects(q(call, [strangerChild]), /not available/, `${call}: no daily plan for a public child`)
  assert.equal(count(await su(`select 1 from child_daily_steps where profile_id = $1`, [strangerChild])), 0, 'no plan rows for a public child')
  await as(family)
  assert.ok(count(await q(`select * from daily_plan($1)`, [familyChild])) > 0, 'Rush still lands on the daily plan')
  // With a Math Facts set to plan, Rush's paid step still pays (family_accounts present).
  await su(`INSERT INTO lessons(course_id, lesson_number, title, lesson_type) SELECT id, 1, 'Set 1', 'math_practice' FROM courses WHERE slug = 'math-facts'`)
  await q(`select rebuild_today_plan($1)`, [familyChild])
  const paidStep = (await q(`select * from daily_plan($1)`, [familyChild])).rows.find(s => s.paid)
  assert.equal(paidStep?.slug, 'math-facts', 'a paid Math Facts step on the plan')
  assert.equal((await q(`select * from finish_daily_step($1, $2, $3, $4)`, [familyChild, paidStep.school_day, paidStep.slot, paidStep.lesson_id])).rows[0].cents, 10, 'Rush is still paid 10 cents')

  // A stranger cannot read or write the family child's data through any of
  // them. Rows for the family to aim at: a check-up run, a fluency check, a
  // work item and a reading answer.
  const run = (await q(`select checkpoint_save($1, $2, null, '{}') as v`, [familyChild, familyLesson])).rows[0].v
  await q(`select checkpoint_finish($1, $2, '{}', '{"suggest": []}')`, [familyChild, run])
  const fluency = (await q(`select save_fluency_check($1, null, 'p1', 'Passage', 50, 2) as v`, [familyChild])).rows[0].v.id
  const item = (await su(`insert into work_items(profile_id, kind, title, reviewed_at, skill) values ($1, 'writing', 'Story', now(), 'writing.sentences') returning id`, [familyChild])).rows[0].id
  const answer = (await su(`insert into reading_responses(profile_id, lesson_id, question_id, response) values ($1, $2, 'q1', 'An answer') returning id`, [familyChild, familyLesson])).rows[0].id
  const strangerCalls = [
    [`select * from record_skill_results($1, $2, '[{"skill":"math.add","correct":1,"attempts":1}]')`, [familyChild, freeLesson]],
    [`select * from skill_progress_for($1)`, [familyChild]],
    [`select * from checkpoint_resume($1, $2)`, [familyChild, familyLesson]],
    [`select checkpoint_save($1, $2, null, '{}')`, [familyChild, familyLesson]],
    [`select checkpoint_finish($1, $2, '{}', '{}')`, [familyChild, run]],
    [`select * from checkpoint_runs_for($1)`, [familyChild]],
    [`select * from apply_placement($1)`, [run]],
    [`select child_engagement($1)`, [familyChild]],
    [`select save_fluency_check($1, null, 'p1', 'Passage', 50, 2)`, [familyChild]],
    [`select fluency_checks_for($1)`, [familyChild]],
    [`select delete_fluency_check($1, $2)`, [familyChild, fluency]],
    [`select child_week_report($1, ${today})`, [familyChild]],
    [`select * from child_records($1, ${today} - 7, ${today})`, [familyChild]],
    [`select child_settings_get($1)`, [familyChild]],
    [`select child_settings_set($1, '{}')`, [familyChild]],
    [`select child_settings_set($1, '{"semester_start": "2027-01-04"}')`, [familyChild]],
    [`select child_screen_time_today($1)`, [familyChild]],
    [`select log_word_tap($1, $2, 'cat', null)`, [familyChild, familyLesson]],
    [`select child_word_taps($1)`, [familyChild]],
    [`select * from review_work_item($1, 'star', 'x')`, [item]],
    [`select * from review_short_response($1, 'star', 'x')`, [answer]],
    [`select * from rate_work_item($1, 'got_it')`, [item]],
  ]
  await as(stranger)
  for (const [call, args] of strangerCalls) await assert.rejects(q(call, args), /unavailable|not your/, `${call}: refused for another family's child`)
  // wallet_today runs as the caller, so row security hides the family's rows.
  assert.equal((await q(`select wallet_today($1) as v`, [zinc])).rows[0].v, 0, "another family's wallet reads as 0")
  assert.ok((await su(`select wallet_today($1) as v`, [zinc])).rows[0].v > 0, 'while Zinc has earned today')
  assert.equal(count(await su(`select 1 from fluency_checks where id = $1`, [fluency])), 1, 'the family fluency check is still there')
  assert.equal(count(await su(`select 1 from skill_events where profile_id = $1`, [familyChild])), 0, 'nothing recorded for the family child')
  assert.equal(count(await su(`select 1 from work_items where id = $1 and sticker is null and rating is null`, [item])), 1, 'the work item is untouched')
  assert.equal(count(await su(`select 1 from work_items where source_id = $1`, [answer])), 0, 'the reading answer is not reviewed')
  assert.equal(count(await su(`select 1 from word_taps where profile_id = $1`, [familyChild])), 0, 'no word saved for the family child')
  assert.equal(count(await su(`select 1 from child_settings where profile_id = $1 and extra ? 'semester_start'`, [familyChild])), 0, 'no semester set for the family child')
  // word_taps: row security on, no policies, no table access; only its two functions reach it.
  assert.deepEqual((await su(`select relrowsecurity as on, (select count(*)::int from pg_policies where tablename = 'word_taps') as policies from pg_class where oid = 'public.word_taps'::regclass`)).rows[0], { on: true, policies: 0 })
  for (const sql of [`select * from word_taps`, `insert into word_taps(profile_id, word, lesson_id, school_day) values ('${familyChild}', 'cat', '${familyLesson}', current_date)`])
    await assert.rejects(q(sql), /permission denied/, `${sql}: no table access`)
  // Reports, check-up results and the review queue are family features. A public child with old
  // rows pointing at a family lesson (from before launch) gets 'not available', never the title.
  await su(`insert into child_daily_steps(profile_id, school_day, slot, kind, lesson_id) values ($1, ${today}, 1, 'course_lesson', $2)`, [strangerChild, familyLesson])
  await su(`insert into checkpoint_runs(profile_id, lesson_id) values ($1, $2)`, [strangerChild, familyLesson])
  await su(`insert into user_progress(user_id, profile_id, lesson_id, status, completed_at) values ($1, $2, $3, 'completed', now()) on conflict do nothing`, [stranger, strangerChild, familyLesson])
  const ownAnswer = (await su(`insert into reading_responses(profile_id, lesson_id, question_id, response) values ($1, $2, 'q1', 'Mine') returning id`, [strangerChild, familyLesson])).rows[0].id
  const familyOnly = [
    [`select child_week_report($1, ${today})`, [strangerChild]],
    [`select * from child_records($1, ${today} - 7, ${today})`, [strangerChild]],
    [`select * from checkpoint_runs_for($1)`, [strangerChild]],
    [`select * from review_short_response($1, 'star', 'x')`, [ownAnswer]],
    [`select child_word_taps($1)`, [strangerChild]],
  ]
  for (const [call, args] of familyOnly) await assert.rejects(q(call, args), /not available/, `${call}: not available for a public account's own child`)
  assert.equal(count(await su(`select 1 from work_items where source_id = $1`, [ownAnswer])), 0, "the public child's answer is not reviewed")
  // Free courses use skills: a stranger still records them for its own child.
  assert.equal(count(await q(`select * from record_skill_results($1, $2, '[{"skill":"math.add","correct":1,"attempts":1}]')`, [strangerChild, freeLesson])), 1)
  assert.equal(count(await q(`select * from skill_progress_for($1)`, [strangerChild])), 1)
  // Lesson players save word taps for any child; only the family reads them back.
  assert.equal((await q(`select log_word_tap($1, $2, 'gato', null) as v`, [strangerChild, freeLesson])).rows[0].v, 1, 'a public child tap is saved')
  // The same reads succeed for the family's own child, so each refusal above is about whose child it is.
  await as(family)
  const familyReads = [
    [`select * from checkpoint_resume($1, $2)`, [familyChild, familyLesson]],
    [`select * from checkpoint_runs_for($1)`, [familyChild]],
    [`select child_engagement($1)`, [familyChild]],
    [`select fluency_checks_for($1)`, [familyChild]],
    [`select child_week_report($1, ${today})`, [familyChild]],
    [`select * from child_records($1, ${today} - 7, ${today})`, [familyChild]],
    [`select child_settings_get($1)`, [familyChild]],
    [`select child_screen_time_today($1)`, [familyChild]],
    [`select * from skill_progress_for($1)`, [familyChild]],
    [`select log_word_tap($1, $2, 'cat', null)`, [familyChild, familyLesson]],
    [`select child_settings_set($1, '{"semester_start": "2027-01-04"}')`, [familyChild]],
  ]
  for (const [call, args] of familyReads) await q(call, args).catch(error => assert.fail(`${call}: ${error.message}`))
  assert.ok(count(await q(`select * from checkpoint_runs_for($1)`, [familyChild])) > 0, "the family reads its child's check-up run")
  assert.equal(count(await q(`select * from review_short_response($1, 'star', 'x')`, [answer])), 1, "the family reviews its child's reading answer")
  assert.match(JSON.stringify((await q(`select fluency_checks_for($1) as v`, [familyChild])).rows[0].v), new RegExp(fluency), "the family reads its child's fluency check")
  assert.deepEqual((await q(`select child_word_taps($1) as v`, [familyChild])).rows[0].v.map(w => w.word), ['cat'], "the family reads its child's word taps")
  assert.equal((await q(`select child_settings_get($1) as v`, [familyChild])).rows[0].v.semester_start, '2027-01-04', "the family sets its child's semester")
  await as('')
  console.log('PASS: setup_public_access.sql applies twice; strangers see free courses only and assign only free courses to their own children; strangers read the math-facts deck only and cannot write decks, signed-out visitors read none; family_accounts closed, is_family_account answers only for the caller; the family sees everything; is_planned_child is family only; public children finish free lessons with no wallet and no daily plan; reports, check-up results, short-response review and word taps read back are not available to a public account even for its own child; strangers cannot reach the family child through any profile function (word taps and semester settings included; word_taps has no table access), while the family reads every one and Rush is still paid')
} finally { await db.close() }
