// Runs against the disposable database in full-setup-db.mjs.
import assert from 'node:assert/strict'

export async function checkFamilyLedger(db, family, stranger, child, sibling) {
  const query = (sql, args) => db.query(sql, args)
  const one = async (sql, args) => (await query(sql, args)).rows[0]
  const as = (uid, role = 'authenticated') => db.exec(`RESET ROLE; SET test.uid = '${uid}'; SET ROLE ${role}`)
  const auth = (age = 0) => query(`SELECT set_config('test.jwt', jsonb_build_object('amr', jsonb_build_array(
    jsonb_build_object('method','password','timestamp',extract(epoch FROM now())::bigint - $1::int)))::text, false)`, [age])
  const lesson = (await one("SELECT l.id FROM lessons l JOIN courses c ON l.course_id=c.id WHERE c.slug='math-facts' ORDER BY l.lesson_number LIMIT 1")).id
  assert.match((await one(`SELECT pg_get_constraintdef(oid) AS rule FROM pg_constraint
    WHERE conrelid = 'public.wallet_entries'::regclass AND conname = 'wallet_entries_cents_check'`))?.rule ?? '',
    /cents <> 0/, 'legacy wallet nonzero check stays intact')
  assert.match((await one(`SELECT pg_get_constraintdef(oid) AS rule FROM pg_constraint
    WHERE conrelid = 'public.free_choice_completions'::regclass AND conname = 'free_choice_completions_cents_check'`))?.rule ?? '',
    /cents <= 10/, 'legacy caps on free-choice receipts stay intact')
  assert.ok(await one("SELECT 1 FROM pg_policies WHERE tablename='wallet_entries' AND policyname='wallet_insert_adjustment'"))
  const otherLesson = (await one("SELECT id FROM lessons WHERE id <> $1 ORDER BY id LIMIT 1", [lesson])).id
  const outside = (await one("SELECT id FROM profiles WHERE user_id=$1 AND role='child'", [stranger])).id
  const grant = async id => (await one('SELECT create_home_base_wallet_grant($1) AS token', [id])).token
  const wallet = async (token, cursor) => (await one('SELECT read_home_base_wallet($1, $2, $3) AS data', [token, cursor?.at ?? null, cursor?.id ?? null])).data
  const assign = (profile, id, cents, stars) => query('SELECT set_wallet_lesson_reward($1,$2,$3,$4)', [profile, id, cents, stars])
  const request = crypto.randomUUID()
  const adjustment = (cents, reason) => one('SELECT adjust_wallet($1,$2,$3,$4) AS data', [child, request, cents, reason])
  const finishFree = async (id, attempt = crypto.randomUUID()) => (await one('SELECT finish_free_choice($1,$2,$3) AS cents', [sibling, id, attempt])).cents

  // Simulate a child who had already earned the first suit before rollout.
  await db.exec('RESET ROLE')
  await query('INSERT INTO buddy_day_baseline VALUES ($1, now(), 1) ON CONFLICT (profile_id) DO UPDATE SET previous=1', [sibling])
  await as(family)
  await auth(120)
  await assert.rejects(assign(sibling, lesson, 650, 2), /Fresh parent password/)
  await assert.rejects(adjustment(-250, 'Pencils'), /Fresh parent password/)
  const grantReports = async id => (await one('SELECT create_buddy_report_grant($1,false,false) AS token', [id])).token
  await assert.rejects(grantReports(child), /Fresh parent password/)
  await assert.rejects(grant(child), /Fresh parent password/)
  await auth()
  await assert.rejects(assign(outside, lesson, 650, 2), /Child profile unavailable/)
  await assert.rejects(assign(sibling, lesson, 650, 51), /between/)
  await assert.rejects(grant(outside), /Fresh parent password/)
  await assert.rejects(query('SELECT * FROM wallet_lesson_rewards'), /permission denied/)
  await assert.rejects(query('SELECT * FROM scholar_wallet_private.wallet_custom_entries'), /permission denied/)
  await assert.rejects(query('TRUNCATE wallet_entries'), /permission denied/)
  await assert.rejects(query(`INSERT INTO wallet_entries(user_id,profile_id,cents,kind,reason) VALUES ($1,$2,5,'adjustment','Unapproved')`, [family, child]), /permission denied|row-level security/)
  const summaryToken = (await one('SELECT create_home_base_grant($1) AS token', [child])).token
  const walletToken = await grant(child)
  const siblingToken = await grant(sibling)
  const siblingSummaryToken = (await one('SELECT create_home_base_grant($1) AS token', [sibling])).token
  const suits = (token, id) => one('SELECT home_base_suits_v1($1,$2) AS data', [token, id]).then(row => row.data)
  const suitToken = (await one('SELECT create_buddy_grant($1,false) AS token', [sibling])).token
  await assert.rejects(query('SELECT path_awards_v1($1)', [sibling]), /permission/)
  await assert.rejects(query('SELECT my_path_suits_v1($1)', [outside]))
  await as(family, 'anon')
  assert.equal(await suits(siblingToken, sibling), null)
  assert.equal(await suits(suitToken, child), null)
  assert.deepEqual(await suits(suitToken, sibling), { version: 1, earned: ['comet'] })
  await as(family)
  // Manage one existing connection without replacing its token or scopes.
  await auth()
  const beforeEdit = (await one('SELECT create_buddy_report_grant($1,true,false) AS token', [child])).token
  const links = async id => (await one('SELECT buddy_sharing_links($1) AS links', [id])).links
  const edit = (id, link, enabled) => one('SELECT set_buddy_sharing($1,$2,$3) AS enabled', [id, link, enabled])
  const [link] = await links(child)
  assert.deepEqual(Object.keys(link).sort(), ['created', 'history', 'id', 'reports', 'suits'])
  assert.ok(link.history && link.reports && !link.suits)
  await assert.rejects(links(outside))
  await assert.rejects(edit(sibling, link.id, true), /Connection unavailable/)
  await auth(120)
  await assert.rejects(edit(child, link.id, true), /Fresh parent password/)
  await auth()
  for (const value of [true, true, false, true]) {
    assert.equal((await edit(child, link.id, value)).enabled, value)
    assert.deepEqual((await links(child))[0], { ...link, suits: value })
    await as(family, 'anon')
    assert.equal((await suits(beforeEdit, child)) !== null, value)
    assert.equal(await suits(walletToken, child), null)
    assert.equal(await suits(beforeEdit, sibling), null)
    assert.ok(await wallet(beforeEdit))
    await as(family)
  }
  await as(family, 'anon')
  await assert.rejects(edit(child, link.id, true), /permission denied/)
  await query('SELECT revoke_home_base_grant($1)', [beforeEdit])
  await as(family)
  await assert.rejects(edit(child, link.id, true), /Connection unavailable/)
  assert.ok(!(await links(child)).some(item => item.id === link.id))
  const made = await adjustment(-250, 'Pencils')
  assert.deepEqual(await adjustment(-250, 'Pencils'), made)
  await assert.rejects(adjustment(-251, 'Pencils'), /different/)
  const thisWeek = async profile => (await one(
    "SELECT child_week_report($1, (now() AT TIME ZONE 'America/Chicago')::date) AS report", [profile],
  )).report.totals.cents
  const before = await thisWeek(sibling)
  await assign(sibling, lesson, 650, 2)
  const attempt = crypto.randomUUID()
  assert.equal(await finishFree(lesson, attempt), 650)
  assert.equal(await finishFree(lesson, attempt), 650)
  assert.equal(await finishFree(lesson), 0, 'a second finish does not repeat the assigned bonus')
  assert.equal(await thisWeek(sibling), before + 650, 'weekly earnings include custom cash once')
  const earned = { version: 1, earned: ['comet'] }
  assert.deepEqual((await one('SELECT my_path_suits_v1($1) AS data', [sibling])).data, earned)
  await as(family, 'anon')
  assert.deepEqual(await suits(suitToken, sibling), earned)
  await query('SELECT revoke_home_base_grant($1)', [suitToken])
  assert.equal(await suits(suitToken, sibling), null)
  await as(family)
  await assign(sibling, otherLesson, 0, null)
  const unpaidAttempt = crypto.randomUUID()
  assert.equal(await finishFree(otherLesson, unpaidAttempt), 0, 'a literal zero overrides the default')
  await assign(sibling, otherLesson, 100, null)
  assert.equal(await finishFree(otherLesson, unpaidAttempt), 0, 'a retry keeps its original zero receipt')
  const legacyBase = (await one('SELECT balance FROM wallet_summary() WHERE profile_id=$1', [sibling])).balance
  const { entries: recent } = await one('SELECT wallet_recent_entries() AS entries')
  assert.ok(recent.some(row => row.profile_id === sibling && row.cents === 650 && row.stars === 2))

  // Finish today's exact activity, including an offline card. Pay no cash for a
  // stars-only activity and keep the receipt count and identity intact on retry.
  const sorted = (await query('SELECT * FROM daily_plan_with_review($1)', [child])).rows
  const offline = sorted.find(s => !s.lesson_id && !s.completed && !s.skipped)
  const practice = sorted.find(s => s.paid && !s.completed && !s.skipped)
  assert.ok(offline && practice, 'fixture has a paid practice and an offline step')
  {
    const { config } = await one('SELECT wallet_reward_settings($1) AS config', [child])
    const step = config.steps.find(s => s.slot === offline.slot)
    const paidStep = config.steps.find(s => s.slot === practice.slot)
    await query('SELECT set_wallet_step_reward($1,$2,0,4)', [child, step.id])
    await query('SELECT set_wallet_step_reward($1,$2,NULL,3)', [child, paidStep.id])
    const finish = s => one('SELECT * FROM finish_daily_step($1,$2,$3,$4)', [child, s.school_day, s.slot, s.lesson_id])
    for (const s of sorted.filter(s => s.slot < offline.slot && !s.completed && !s.skipped)) {
      const receipt = await finish(s)
      if (s.slot === practice.slot) assert.equal(receipt.cents, 10, 'a stars-only rule preserves standard money')
    }
    await assert.rejects(finish(offline), /parent review/i, 'a child cannot verify offline work even with a recently signed-in session')
    const queue = async () => (await query('SELECT * FROM offline_review_queue($1)', [child])).rows
    const initial = (await queue()).find(s => s.slot === offline.slot)
    assert.equal(initial.review_state, 'open')
    const report = (id, revision=0) => one('SELECT report_offline_step($1,$2,$3) AS result',[child,id,revision])
    const review = (id, revision, decision, note=null, learner=child) => one('SELECT review_offline_step($1,$2,$3,$4,$5) AS result',[learner,id,revision,decision,note])
    const plan = async () => (await query('SELECT * FROM daily_plan_with_review($1)',[child])).rows
    const digital = (await plan()).find(s=>s.lesson_id)
    await assert.rejects(grantReports(outside))
    const enabled = await grantReports(child), other = await grantReports(sibling)
    const work = async token => (await one('SELECT home_base_reportable_v1($1) AS data',[token])).data
    const submit = async (token,id=initial.step_id) => (await one('SELECT home_base_report_step_v1($1,$2,0) AS result',[token,id])).result
    await as(family, 'anon')
    for (const token of [summaryToken,walletToken,'invalid']) {
      assert.equal(await work(token),null)
      await assert.rejects(submit(token))
    }
    await assert.rejects(submit(other))
    await assert.rejects(submit(enabled,digital.step_id))
    const card = (await work(enabled)).steps.find(s => s.id === initial.step_id)
    assert.deepEqual(card, {id:initial.step_id, title:initial.title,revision:0,review_state:'open',locked:false})
    await query('BEGIN')
    assert.equal(await submit(enabled),'pending')
    assert.equal(await submit(enabled),'pending')
    assert.equal((await work(enabled)).steps.find(s=>s.id===initial.step_id).review_state,'pending')
    assert.equal((await work(enabled)).pending,1)
    await query('ROLLBACK')
    await query('SELECT revoke_home_base_grant($1)',[enabled])
    await assert.rejects(submit(enabled))
    await as(family)
    await assert.rejects(query('SELECT scholar_private.submit_offline_step($1,$2,0)',[child,initial.step_id]),/permission/)
    await assert.rejects(report(digital.step_id))
    await assert.rejects(review(digital.step_id,0,'approve'))
    await assert.rejects(review(initial.step_id,0,'correction'))
    await assert.rejects(review(initial.step_id,0,'approve',null,sibling))
    await auth(120)
    const before = await one('SELECT balance, earned_today FROM wallet_summary() WHERE profile_id=$1',[child])
    assert.equal((await report(initial.step_id)).result,'pending')
    assert.equal((await report(initial.step_id)).result,'pending')
    const pending = (await queue()).find(s=>s.step_id===initial.step_id)
    assert.equal(pending.revision,1)
    assert.ok(pending.reported_at)
    const schoolReport = async day => (await one('select child_week_report($1,$2) as data',[child,day])).data
    const history = async (day, who=child) => (await query('select * from offline_decisions_for_week($1,$2)', [who,day])).rows
    const dayRecord = async day => (await schoolReport(day)).days.find(d=>d.day===day)
    assert.equal((await dayRecord(initial.school_day.toISOString().slice(0,10))).steps.find(s=>s.slot===initial.slot).review_state,'pending')
    await assert.rejects(history(initial.school_day),/Fresh parent password/)
    assert.equal((await plan()).find(s=>s.step_id===initial.step_id).completed,false)
    await assert.rejects(query('SELECT skip_plan_step($1,$2)',[child,offline.slot]), /review/i)
    await query('BEGIN')
    // Move a digital slot directly after the outstanding report. A learner
    // need not wait for a parent before continuing the plan in order.
    await query('RESET ROLE')
    await query('UPDATE child_daily_steps SET slot=slot+100 WHERE profile_id=$1 AND school_day=$2 AND slot>$3',[child,offline.school_day,offline.slot])
    await query('UPDATE child_daily_steps SET slot=$2, completed=false, earned_kind=NULL WHERE step_id=$1',[digital.step_id,offline.slot+1])
    await as(family)
    await finish({ ...digital, slot: offline.slot+1 })
    assert.equal((await plan()).find(s=>s.step_id===digital.step_id).completed,true)
    await query('ROLLBACK')
    await query('BEGIN')
    await query('SELECT skip_plan_step($1,NULL)',[child])
    assert.ok((await queue()).some(s=>s.step_id===initial.step_id), 'skipping today keeps reports')
    await query('SELECT rebuild_today_plan($1)',[child])
    assert.ok((await queue()).some(s=>s.step_id===initial.step_id), 'rebuilding keeps reports')
    await query('RESET ROLE')
    const past = '2017-01-06'
    await query('UPDATE child_daily_steps SET school_day=$1 WHERE step_id=$2',[past,initial.step_id])
    await as(family)
    await auth()
    assert.ok((await queue()).some(s=>s.step_id===initial.step_id), 'a past report stays visible')
    assert.equal((await review(initial.step_id,1,'approve')).result,'approved')
    assert.ok(!(await queue()).some(s=>s.step_id===initial.step_id))
    const old = await dayRecord(past)
    assert.equal(old.completed,1)
    assert.equal(old.steps[0].review_state,'approved')
    assert.equal(old.first_done_at,null)
    assert.equal(old.last_done_at,null)
    const previous = await history(past)
    assert.equal(previous.length,1)
    assert.equal(previous[0].slot,initial.slot)
    assert.equal(previous[0].label,initial.label)
    assert.deepEqual(await history('2017-01-09'),[])
    assert.deepEqual(await history(past,sibling),[])
    await query('ROLLBACK')
    await auth()
    await assert.rejects(history(past,outside),/Child profile unavailable/)
    await as(family,'anon')
    await assert.rejects(history(past),/permission/)
    await as(family)
    await auth(120)
    await assert.rejects(review(initial.step_id,1,'approve'),/Fresh parent password/)
    assert.deepEqual(await one('SELECT balance, earned_today FROM wallet_summary() WHERE profile_id=$1',[child]),before)
    await as(stranger)
    await auth()
    await assert.rejects(queue())
    await assert.rejects(review(initial.step_id,1,'approve'))
    await as(family,'anon')
    await assert.rejects(queue(),/permission denied/)
    await assert.rejects(report(initial.step_id),/permission denied/)
    await assert.rejects(review(initial.step_id,1,'approve'),/permission denied/)
    const linked = (await one('SELECT read_home_base_grant($1) AS data',[walletToken])).data
    assert.equal(linked.steps.find(s=>s.title===offline.title).review,'pending')
    const linkedStudy = (await one('SELECT home_base_study_today_v1($1,$2) AS data',[walletToken,child])).data
    assert.equal(linkedStudy.steps.find(s=>s.id===initial.step_id).review,'pending')
    await as(family)
    await auth()
    await assert.rejects(review(initial.step_id,0,'approve'))
    assert.equal((await review(initial.step_id,1,'correction','private note')).result,'correction')
    await assert.rejects(query('SELECT * FROM scholar_private.offline_reviews'), /permission denied/)
    await assert.rejects(query('SELECT skip_plan_step($1,$2)',[child,offline.slot]), /review/i)
    assert.doesNotMatch(JSON.stringify(await plan()),/private note/)
    assert.doesNotMatch(JSON.stringify(await queue()),/private note/)
    await assert.rejects(review(initial.step_id,1,'approve'))
    await assert.rejects(report(initial.step_id,0))
    assert.equal((await report(initial.step_id,2)).result,'pending')
    await assert.rejects(review(initial.step_id,3,'approve','x'.repeat(501)))
    assert.equal((await review(initial.step_id,3,'approve')).result,'approved')
    assert.equal((await review(initial.step_id,3,'approve')).result,'approved')
    assert.equal((await queue()).some(s=>s.step_id===initial.step_id),false)
    await assert.rejects(report(initial.step_id,3))
    const decisions=(await history(initial.school_day)).filter(item=>item.slot===initial.slot)
    assert.deepEqual(decisions.map(d=>[d.decision,d.note]),[['correction','private note'],['approve',null]])
    assert.ok(!JSON.stringify(await schoolReport(initial.school_day)).includes('private note'))
    assert.equal((await finish(offline)).cents, 0)
    assert.equal((await finish(offline)).cents, 0)
    await assert.rejects(query('SELECT set_wallet_step_reward($1,$2,100,4)', [child, step.id]), /unfinished/)
  }

  await as(stranger)
  await auth()
  await assert.rejects(adjustment(30, 'Not this family'), /Fresh parent password|Child profile unavailable/)
  assert.deepEqual((await one('SELECT wallet_recent_entries() AS entries')).entries, [])
  assert.deepEqual((await query('SELECT * FROM wallet_summary()')).rows, [])
  await as('', 'anon')
  assert.equal(await wallet(summaryToken), null)
  assert.equal(await wallet(siblingSummaryToken), null)
  await assert.rejects(query('SELECT wallet_recent_entries()'), /permission denied/)
  const baseSummary = (await one('SELECT read_home_base_grant($1) AS data', [siblingSummaryToken])).data
  assert.equal(baseSummary.wallet.balance, legacyBase)
  assert.equal(await wallet('0'.repeat(64)), null)
  const history = await wallet(walletToken)
  const siblingHistory = await wallet(siblingToken)
  assert.equal(history.profileId, child)
  assert.equal(siblingHistory.profileId, sibling)
  assert.ok(history.entries.some(entry => entry.cents === -250 && entry.label === 'Pencils' && entry.actor === 'Scholar parent'))
  assert.ok(!history.entries.some(entry => entry.cents === 650))
  assert.equal(siblingHistory.entries.filter(entry => entry.cents === 650 && entry.stars === 2).length, 1)
  assert.equal(history.entries.filter(entry => entry.cents === 0 && entry.stars === 4).length, 1)
  assert.equal(history.entries.filter(entry => entry.cents === 0 && entry.stars === 3).length, 1)
  await query('SELECT revoke_home_base_grant($1)', [walletToken])
  assert.equal(await wallet(walletToken), null)

  // Inclusive equality would duplicate a receipt when rows share a timestamp.
  await db.exec('RESET ROLE')
  assert.equal((await one('SELECT cents, assigned_cents FROM free_choice_completions WHERE attempt_id = $1', [attempt])).cents, 0)
  assert.equal((await one('SELECT cents, assigned_cents FROM free_choice_completions WHERE attempt_id = $1', [attempt])).assigned_cents, 650)
  await query(`INSERT INTO wallet_entries(user_id,profile_id,cents,kind,reason) SELECT $1,$2,1,'adjustment','Fixture' FROM generate_series(1, 51)`, [family, sibling])
  await as('', 'anon')
  const page = await wallet(siblingToken)
  assert.equal(page.entries.length, 50)
  const rest = await wallet(siblingToken, page.next)
  assert.equal(new Set([...page.entries, ...rest.entries].map(entry => entry.id)).size, page.count)
  assert.equal(page.balance, [...page.entries, ...rest.entries].reduce((sum, row) => sum + row.cents, 0))
  // A new free-choice learner starts with client progress only. Completing
  // many lessons in one day advances the suit counter just once.
  await db.exec('RESET ROLE')
  const learner = (await one("INSERT INTO profiles(user_id,name,role) VALUES ($1,'Path test','child') RETURNING id", [family])).id
  await query('INSERT INTO free_choice_profiles(profile_id) VALUES ($1)', [learner])
  await query("INSERT INTO course_assignments(profile_id,course_id) SELECT $1,id FROM courses WHERE slug='math-practice'", [learner])
  const lessons = (await query("SELECT l.id FROM lessons l JOIN courses c ON c.id=l.course_id WHERE c.slug='math-practice' ORDER BY lesson_number LIMIT 16")).rows
  assert.equal(lessons.length, 16)
  await query("INSERT INTO user_progress(user_id,profile_id,lesson_id,status,completed_at) VALUES ($1,$2,$3,'completed',now())", [family, learner, lessons[0].id])
  await as(family)
  const awards = async () => (await one('SELECT my_path_suits_v1($1) AS data', [learner])).data.earned
  assert.deepEqual(await awards(), [])
  for (const source of lessons) {
    const finish = () => query('SELECT finish_free_choice($1,$2,gen_random_uuid())', [learner, source.id])
    await finish()
    await finish()
    assert.deepEqual(await awards(), [], 'same-day sets and retries count once')
  }
  await assert.rejects(query('UPDATE buddy_day_baseline SET previous=3'), /permission denied/)
  for (let i = 1; i <= 14; i++) {
    await db.exec('RESET ROLE')
    await query("UPDATE free_choice_completions SET finished_at=now()-$3::int*interval '1 day' WHERE profile_id=$1 AND lesson_id=$2", [learner, lessons[i].id, i*2])
    await as(family)
    assert.deepEqual(await awards(), ['comet','dragon','moon'].slice(0, Math.floor((i+1)/5)))
  }
  assert.equal((await one('SELECT earned_today FROM wallet_summary() WHERE profile_id=$1', [learner])).earned_today, 50)
  await db.exec("RESET ROLE; RESET test.jwt; RESET test.uid")
  console.log('PASS: per-activity money and stars, idempotent completions and adjustments, parent checks, grant scope and wallet pagination')
}
