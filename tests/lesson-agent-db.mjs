// Runs on the disposable, fully seeded database in full-setup-db.mjs.
import assert from 'node:assert/strict'

export async function checkLessonAgent(db, family, stranger, child, sibling) {
  const first = async (sql, args) => (await db.query(sql, args)).rows[0]
  const manage = async (id, action = 'rotate') =>
    (await first('SELECT lesson_agent_access($1,$2) AS grant_info', [id, action])).grant_info
  const read = async (token, day = null) =>
    (await first('SELECT lesson_snapshot_v1($1,$2) AS snapshot', [token, day])).snapshot
  const study = async (token, id) => (await first(
    'SELECT home_base_study_today_v1($1,$2) AS snapshot', [token, id])).snapshot
  const today = async () => (await first('SELECT family_lessons_today_v1() AS plans')).plans
  const password = (age = 0) => db.exec(`SELECT set_config('test.jwt', jsonb_build_object('amr',
    jsonb_build_array(jsonb_build_object('method','password','timestamp', extract(epoch FROM now())::bigint - ${age})))::text, false)`)
  const adult = (await first("SELECT id FROM profiles WHERE user_id=$1 AND role='parent'", [family])).id
  const other = (await first("SELECT id FROM profiles WHERE user_id=$1 AND role='child'", [stranger])).id
  const expected = await db.query("SELECT id FROM profiles WHERE user_id=$1 AND role='child'", [family])
  await db.exec(`SET test.uid = '${family}'; SET ROLE authenticated`)
  const owned = await today()
  assert.deepEqual(owned.map(row => row.child.id).sort(), expected.rows.map(p => p.id).sort())
  assert.ok(owned.some(row => row.child.id === sibling))
  assert.ok(!owned.some(row => row.child.id === other || row.child.id === adult))
  await assert.rejects(db.query('SELECT scholar_private.project_lessons($1,$2,NULL)', [stranger, other]), /permission denied/)
  await assert.rejects(manage(child), /Fresh parent password/)
  await password(120)
  await assert.rejects(manage(child), /Fresh parent password/)
  await password()
  await assert.rejects(manage(adult), /Child unavailable/)
  await assert.rejects(manage(other), /Child unavailable/)
  const { token, expiresAt } = await manage(child)
  assert.match(token, /^hs_lessons_[a-f0-9]{64}$/)
  assert.deepEqual(await manage(child, 'status'), { expiresAt, token: null })
  const second = (await manage(sibling)).token
  const homeBase = (await first('SELECT create_home_base_grant($1) AS token', [child])).token
  const siblingGrant = (await first('SELECT create_home_base_grant($1) AS token', [sibling])).token
  await assert.rejects(study(homeBase, child), /permission denied/)
  await assert.rejects(read(token), /permission denied/)
  await assert.rejects(db.query('SELECT * FROM scholar_private.lesson_grants'), /permission denied/)
  await db.exec(`SET test.uid = '${stranger}'`)
  await assert.rejects(manage(other), /Child unavailable/)
  assert.deepEqual(await today(), [])
  await assert.rejects(manage(child, 'revoke'), /Child unavailable/)
  await db.exec("SET test.uid = ''; SET ROLE anon")
  await assert.rejects(today(), /permission denied/)
  await assert.rejects(db.query('SELECT scholar_private.project_lessons($1,$2,NULL)', [family, child]), /permission denied/)
  await assert.rejects(manage(child), /permission denied/)
  await assert.rejects(db.query('SELECT * FROM scholar_private.lesson_grants'), /permission denied/)
  assert.equal(await study(homeBase, sibling), null)
  assert.equal(await study(siblingGrant, child), null)
  assert.equal(await study(token, child), null)
  assert.equal(await study(null, child), null)
  assert.equal(await read(homeBase), null)
  assert.equal(await read('hs_lessons_' + '0'.repeat(64)), null)
  assert.equal((await first('SELECT read_home_base_grant($1) AS snapshot', [token])).snapshot, null)

  // The setup test finished yesterday's plan and opened today's.
  const before = await read(token)
  const { asOf, ...keyView } = before
  assert.deepEqual({ ...owned.find(row => row.child.id === child), asOf }, { ...keyView, asOf })
  const practice = await study(homeBase, child)
  assert.equal(practice.day, before.day)
  assert.ok(practice.asOf)
  assert.equal(practice.freeChoice, false)
  assert.deepEqual(practice.steps.map(s => s.id), before.steps.map(s => s.id))
  assert.equal(practice.steps[0].course, 'math-facts')
  assert.equal(practice.steps[0].number, 1)
  assert.equal(practice.steps[0].minutes, 3)
  assert.equal(practice.steps.at(-1).minutes, null)
  assert.equal(practice.steps.at(-1).course, null)
  assert.doesNotMatch(JSON.stringify(practice), /"name"|"wallet"|"user_id"|"answers"|"note"|"profileId"|"paid"/)
  assert.equal((await study(siblingGrant, sibling)).freeChoice, true)
  assert.equal(before.child.id, child)
  assert.equal(before.isToday, true)
  assert.equal(before.steps[0].lesson.courseSlug, 'math-facts')
  assert.equal(before.steps[2].lesson.id, before.steps[3].lesson.id)
  assert.notEqual(before.steps[2].id, before.steps[3].id)
  assert.equal(before.steps.at(-1).lesson, null)
  assert.doesNotMatch(JSON.stringify(before), /"note"|"cents"|"paid"|"wallet"|"user_id"|"answers"/)
  const yesterday = (await first("SELECT ($1::date - 1)::text AS day", [before.day])).day
  const past = await read(token, yesterday)
  assert.equal(past.steps.length, 12)
  assert.ok(past.steps.every(step => step.completed && step.completedAt))
  const free = await read(second)
  assert.deepEqual(free.child, { id: sibling, name: 'Zinc', freeChoice: true })
  assert.deepEqual(free.steps, [])

  await db.exec(`RESET ROLE; SET test.uid = '${family}'`)
  await db.query('SELECT * FROM finish_daily_step($1,$2,1,$3)', [child, before.day, before.steps[0].lesson.id])
  await db.query('SELECT rebuild_today_plan($1)', [child])
  await db.query(`INSERT INTO user_progress (user_id, profile_id, lesson_id, status, completed_at)
    SELECT $1, $2, id, 'completed', now() FROM lessons WHERE id = $3 OR
      (course_id = (SELECT id FROM courses WHERE slug = 'math-ideas') AND lesson_number = 50)`,
  [family, child, before.steps[0].lesson.id])
  assert.deepEqual((await first("SELECT my_path_suits_v1($1) AS award", [sibling])).award.earned, [])
  await db.query('SELECT finish_free_choice($1,$2,gen_random_uuid())', [sibling, before.steps[1].lesson.id])
  assert.deepEqual((await first("SELECT my_path_suits_v1($1) AS award", [sibling])).award.earned, [], "one active day alone cannot earn a suit")
  const counts = () => first('SELECT (SELECT count(*) FROM child_daily_steps) AS steps, (SELECT count(*) FROM wallet_entries) AS awards')
  const initial = await counts()
  await db.exec("SET test.uid = ''; SET ROLE anon")
  const after = await read(token)
  assert.equal((await study(homeBase, child)).steps[0].status, 'done')
  assert.deepEqual((await study(siblingGrant, sibling)).extra, [before.steps[1].lesson.title])
  assert.equal(after.steps[0].id, before.steps[0].id)
  assert.equal(after.steps[0].completed, true)
  assert.equal(after.additionalCompletions.length, 1)
  assert.equal(after.additionalCompletions[0].lesson.number, 50)
  assert.deepEqual((await read(second)).additionalCompletions.map(row => row.lesson.id), [before.steps[1].lesson.id])
  assert.deepEqual((await read(token, '2020-03-08')).steps, [])
  await db.exec('RESET ROLE')
  assert.deepEqual(await counts(), initial)

  // The owner view and the child-scoped credential see the same review status.
  // Exercise real reports and decisions without changing the rest of the fixture.
  await db.exec(`BEGIN; SET LOCAL test.uid = '${family}'; SET LOCAL ROLE authenticated`)
  await password()
  await db.query('SELECT set_plan_any_order($1,true)', [child])
  const paper = after.steps.find(s => s.kind === 'offline' && !s.completed && !s.skipped)
  assert.ok(paper)
  const checkReview = async (review, completed = false) => {
    const ownerPlan = (await today()).find(row => row.child.id === child)
    await db.exec('SET LOCAL ROLE anon')
    const agentPlan = await read(token)
    await db.exec('SET LOCAL ROLE authenticated')
    for (const plan of [ownerPlan, agentPlan]) {
      const item = plan.steps.find(s => s.id === paper.id)
      assert.equal(item.review, review)
      assert.equal(Object.hasOwn(item, 'review'), !!review)
      assert.equal(item.completed, completed)
      assert.ok(plan.steps.every(s => s.id === paper.id || !Object.hasOwn(s, 'review')))
      assert.doesNotMatch(JSON.stringify(plan), /private evidence|checked_by|revision|reported_at|"note"/)
    }
  }
  await checkReview(undefined)
  await db.query('SELECT report_offline_step($1,$2,0)', [child, paper.id])
  await checkReview('pending')
  await db.query("SELECT review_offline_step($1,$2,1,'correction','private evidence')", [child, paper.id])
  await checkReview('correction')
  await db.query("SELECT review_offline_step($1,$2,2,'approve','private evidence')", [child, paper.id])
  await checkReview(undefined, true)
  await db.exec('ROLLBACK')

  await db.query('DELETE FROM child_daily_steps WHERE profile_id=$1 AND school_day=$2', [child, before.day])
  const withoutPlan = await counts()
  await db.exec('SET ROLE anon')
  assert.deepEqual((await read(token)).steps, [])
  assert.deepEqual((await study(homeBase, child)).steps, [])
  await db.query('SELECT revoke_home_base_grant($1)', [homeBase])
  assert.equal(await study(homeBase, child), null)
  assert.ok(await study(siblingGrant, sibling))
  await db.exec('RESET ROLE')
  assert.deepEqual(await counts(), withoutPlan)

  await db.exec(`SET test.uid = '${family}'; SET ROLE authenticated`)
  await password(120)
  await assert.rejects(manage(child, 'revoke'), /Fresh parent password/)
  await password()
  const replacement = (await manage(child)).token
  await db.exec('SET ROLE anon')
  assert.equal(await read(token), null)
  assert.equal((await read(replacement)).child.id, child)
  await db.exec('SET ROLE authenticated')
  await manage(child, 'revoke')
  await db.exec('SET ROLE anon')
  assert.equal(await read(replacement), null)
  assert.equal((await read(second)).child.id, sibling)
  await db.exec("RESET ROLE; UPDATE scholar_private.lesson_grants SET expires_at = now(); SET ROLE anon")
  assert.equal(await read(second), null)
  await db.exec('RESET ROLE')
  console.log('PASS: scoped lesson reads, stable steps, progress, no side effects, expiration, rotation and revocation')
}
