import test from 'node:test'
import assert from 'node:assert/strict'
import { createFamilyStore, noPassword } from '../src/lib/familyStore.js'
import { createProgressStore } from '../src/lib/progressStore.js'
import { visibleCourses, isAssigned } from '../src/lib/courseAccess.js'

const profiles = [{ id: 'zinc', user_id: 'family', name: 'Zinc', role: 'child' }, { id: 'rush', user_id: 'family', name: 'Rush', role: 'child' }, { id: 'parent', user_id: 'family', name: 'Parent', role: 'parent' }]
function fixture(saved = 'zinc', assigned = [{ profile_id: 'zinc', course_id: 'spanish-kids' }], family = { data: true }) {
  const memory = new Map([['home-scholar:child:family', saved]])
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) }
  const assignments = [...assigned]
  const client = {
    auth: { signInWithPassword: async ({ password }) => password === 'test-parent-password' ? { data: { user: { id: 'family' } } } : { error: true } },
    from: table => table === 'course_assignments' ? assignmentsTable(assignments) : ({ select: () => ({ eq: () => ({ order: async () => ({ data: profiles }) }) }) }),
    rpc: async name => name === 'is_family_account' ? family : { error: { message: `unknown rpc ${name}` } },
  }
  const create = (account = {}) => createFamilyStore(client, { id: 'family', email: 'parent@example.test', ...account }, storage)
  return { create, client, storage, assignments }
}
function assignmentsTable(rows) {
  const filters = []; let insert, remove = false
  const query = {
    select: () => query,
    insert: value => { insert = value; return query },
    delete: () => { remove = true; return query },
    eq: (key, value) => { filters.push([key, value]); return query },
    then: resolve => {
      if (insert) rows.push(insert)
      if (remove) for (let i = rows.length - 1; i >= 0; i--) if (filters.every(([k, v]) => rows[i][k] === v)) rows.splice(i, 1)
      return Promise.resolve({ data: insert ? [insert] : rows.map(row => ({ ...row })) }).then(resolve)
    },
  }
  return query
}
test('reopening remembers the child but never parent authorization', async () => {
  const { create } = fixture()
  const first = create(); await first.load(); await first.unlock('test-parent-password'); first.select('rush')
  const reopened = create(); await reopened.load()
  assert.equal(reopened.getSnapshot().active.id, 'rush')
  assert.equal(reopened.getSnapshot().unlocked, false)
})
test('siblings can switch while parent controls stay locked', async () => {
  const { create } = fixture(); const store = create(); await store.load()
  for (const password of ['', 'wrong']) await assert.rejects(store.unlock(password))
  store.select('rush')
  assert.throws(() => store.select('parent'))
  assert.throws(() => store.select('unknown'))
  await assert.rejects(store.create('Other'))
  assert.equal(store.getSnapshot().active.id, 'rush')
})
test('explicit lock returns to the child and invalid legacy selections stay locked', async () => {
  const { create } = fixture(); const store = create(); await store.load(); await store.unlock('test-parent-password'); store.select('parent'); store.lock()
  assert.equal(store.getSnapshot().active.id, 'zinc')
  assert.equal(store.getSnapshot().unlocked, false)
  for (const invalid of ['parent', 'unknown']) {
    const other = fixture(invalid).create(); await other.load(); assert.equal(other.getSnapshot().active, null)
  }
})
test('backgrounding during a parent sign-in invalidates its late success', async () => {
  const { create, client } = fixture(); let finish
  client.auth.signInWithPassword = () => new Promise(resolve => { finish = resolve })
  const store = create(); await store.load(); const pending = store.unlock('test-parent-password'); store.background()
  finish({ data: { user: { id: 'family' } } }); await assert.rejects(pending)
  assert.equal(store.getSnapshot().unlocked, false)
})
test('successful authentication for a different user does not unlock parent controls', async () => {
  const { create, client } = fixture(); client.auth.signInWithPassword = async () => ({ data: { user: { id: 'other-family' } } })
  const store = create(); await store.load(); await assert.rejects(store.unlock('test-parent-password'))
})
test('profile load failures remain locked and visible', async () => {
  const { create, client } = fixture(); client.from = () => ({ select: () => ({ eq: () => ({ order: async () => ({ error: true }) }) }) })
  const store = create(); await store.load(); assert.ok(store.getSnapshot().error); assert.equal(store.getSnapshot().active, null)
})
test('two children save the same lesson without sharing progress, including reload', async () => {
  const rows = []
  const client = { from: () => {
    const filters = []; let payload
    const query = {
      select: () => query,
      eq: (key, value) => { filters.push([key,value]); return query },
      upsert: (value, options) => { assert.equal(options.onConflict, 'profile_id,lesson_id'); payload = value; return query },
      then: resolve => {
        if (payload) {
          const index = rows.findIndex(row => row.profile_id === payload.profile_id && row.lesson_id === payload.lesson_id)
          if (index < 0) rows.push(payload); else rows[index] = { ...rows[index], ...payload }
        }
        return Promise.resolve({ data: payload ? [payload] : rows.filter(row => filters.every(([k,v]) => row[k] === v)) }).then(resolve)
      },
    }; return query
  } }
  const zinc = createProgressStore(client, 'family', 'zinc'), rush = createProgressStore(client, 'family', 'rush')
  await zinc.markComplete('shared-lesson'); await rush.savePosition('shared-lesson', 25)
  await Promise.all([zinc.load(), rush.load()])
  assert.equal(zinc.getSnapshot().progress['shared-lesson'].status, 'completed')
  assert.equal(rush.getSnapshot().progress['shared-lesson'].status, 'in_progress')
  assert.equal(rush.getSnapshot().progress['shared-lesson'].last_position_seconds, 25)
})

test('a child sees only assigned courses; parents and the unassigned see all or none', () => {
  const courses = [{ id: 'spanish-kids' }, { id: 'czech' }, { id: 'math' }]
  const assignments = { zinc: ['spanish-kids', 'math'] }
  assert.deepEqual(visibleCourses(courses, profiles[0], assignments).map(c => c.id), ['spanish-kids', 'math'])
  assert.deepEqual(visibleCourses(courses, profiles[1], assignments), [])
  assert.equal(visibleCourses(courses, profiles[2], assignments).length, 3)
  assert.equal(visibleCourses(courses, null, assignments).length, 3)
  assert.equal(isAssigned(profiles[1], assignments, 'czech'), false)
  const freeChoice = { ...profiles[0], free_choice_profiles: { profile_id: 'zinc' } }
  assert.deepEqual(visibleCourses(courses, freeChoice, assignments).map(c => c.id), ['spanish-kids', 'math'])
  assert.equal(isAssigned(freeChoice, assignments, 'czech'), false)
})
test('assignments load with the family and only an unlocked parent can change them', async () => {
  const { create, assignments } = fixture(); const store = create(); await store.load()
  assert.deepEqual(store.getSnapshot().assignments, { zinc: ['spanish-kids'] })
  await assert.rejects(store.assign('rush', 'spanish-kids', true))
  assert.equal(assignments.length, 1)
  await store.unlock('test-parent-password')
  await store.assign('rush', 'spanish-kids', true); await store.assign('rush', 'math', true)
  assert.deepEqual(store.getSnapshot().assignments.rush, ['spanish-kids', 'math'])
  await store.assign('rush', 'spanish-kids', false)
  assert.deepEqual(store.getSnapshot().assignments.rush, ['math'])
  assert.deepEqual(assignments.map(r => `${r.profile_id}:${r.course_id}`), ['zinc:spanish-kids', 'rush:math'])
  await assert.rejects(store.assign('stranger', 'math', true))
  const reopened = create(); await reopened.load()
  assert.deepEqual(reopened.getSnapshot().assignments, { zinc: ['spanish-kids'], rush: ['math'] })
})
test('a failed assignment write changes nothing and surfaces an error', async () => {
  const { create, client } = fixture(); const store = create(); await store.load(); await store.unlock('test-parent-password')
  const real = client.from; client.from = table => table === 'course_assignments' ? { insert: () => ({ then: resolve => Promise.resolve({ error: true }).then(resolve) }) } : real(table)
  await assert.rejects(store.assign('rush', 'math', true), /Could not update/)
  assert.equal(store.getSnapshot().assignments.rush, undefined)
})
test('an assignments load failure keeps the family locked and visible as an error', async () => {
  const { create, client } = fixture(); const real = client.from
  client.from = table => table === 'course_assignments' ? { select: () => ({ then: resolve => Promise.resolve({ error: true }).then(resolve) }) } : real(table)
  const store = create(); await store.load(); assert.ok(store.getSnapshot().error); assert.equal(store.getSnapshot().active, null)
})
test('creating a child assigns the given courses; a failed assignment keeps the child', async () => {
  const { create, client, assignments } = fixture('zinc', [])
  const real = client.from
  const inserted = []
  client.from = table => table === 'profiles'
    ? { ...real(table), insert: row => ({ select: () => ({ single: async () => { inserted.push(row); return { data: { id: 'sam', ...row } } } }) }) }
    : real(table)
  const store = create(); await store.load(); await store.unlock('test-parent-password')
  await store.create('Sam', 'child', ['c1', 'c2'])
  assert.equal(inserted.length, 1)
  assert.deepEqual(assignments, [{ profile_id: 'sam', course_id: 'c1' }, { profile_id: 'sam', course_id: 'c2' }])
  assert.deepEqual(store.getSnapshot().assignments.sam, ['c1', 'c2'])

  const failing = fixture('zinc', []); const failingReal = failing.client.from; let writes = 0
  failing.client.from = table => table === 'profiles'
    ? { ...failingReal(table), insert: row => ({ select: () => ({ single: async () => ({ data: { id: 'ava', ...row } }) }) }) }
    : table === 'course_assignments' && writes++ > 0
      ? { insert: () => ({ then: resolve => Promise.resolve({ error: true }).then(resolve) }) }
      : failingReal(table)
  const other = failing.create(); await other.load(); await other.unlock('test-parent-password'); writes = 0
  await assert.rejects(other.create('Ava', 'child', ['c1', 'c2']), { message: 'Added, but we could not add the courses. Tick them below.', childAdded: true })
  assert.ok(other.getSnapshot().profiles.some(p => p.id === 'ava'))
  assert.deepEqual(other.getSnapshot().assignments.ava, ['c1'])
})
test('the family flag loads with the profiles; a failed check is a load error, never a default', async () => {
  for (const [answer, expected] of [[true, true], [false, false]]) {
    const store = fixture('zinc', undefined, { data: answer }).create(); await store.load()
    assert.equal(store.getSnapshot().isFamily, expected)
    assert.equal(store.getSnapshot().error, null)
  }
  const failed = fixture('zinc', undefined, { error: { message: 'down' } }).create(); await failed.load()
  assert.ok(failed.getSnapshot().error)
  assert.equal(failed.getSnapshot().isFamily, undefined)
  assert.equal(failed.getSnapshot().active, null)
})
test('deleting the account re-checks the password, then deletes, clears this account and signs out', async () => {
  const { create, client, storage } = fixture('zinc', undefined, { data: false })
  const calls = []
  const rpc = client.rpc
  client.rpc = async name => { calls.push(name); return name === 'delete_my_account' ? { data: null } : rpc(name) }
  client.auth.signOut = async options => { calls.push(`signOut:${options?.scope}`); return {} }
  storage.setItem('home-scholar:profile:family', 'parent')
  const store = create(); await store.load(); await store.unlock('test-parent-password'); calls.length = 0
  await assert.rejects(store.deleteAccount('wrong'), { message: 'Check your password and try again.' })
  assert.deepEqual(calls, [], 'a wrong password calls nothing')
  await store.deleteAccount('test-parent-password')
  assert.deepEqual(calls, ['delete_my_account', 'signOut:local'])
  assert.equal(storage.getItem('home-scholar:profile:family'), undefined)
  assert.equal(storage.getItem('home-scholar:child:family'), undefined)
})
test('an account with no password deletes by typing its own email', async () => {
  const { create, client } = fixture('zinc', undefined, { data: false })
  const calls = []
  const rpc = client.rpc
  client.rpc = async name => { calls.push(name); return name === 'delete_my_account' ? { data: null } : rpc(name) }
  client.auth.signOut = async options => { calls.push(`signOut:${options?.scope}`); return {} }
  const store = create({ noPassword: true }); await store.load()
  await assert.rejects(store.deleteAccount('parent@example.test'), { message: 'Parent sign-in required.' })
  await store.unlock('test-parent-password'); calls.length = 0
  client.auth.signInWithPassword = async () => { calls.push('signInWithPassword'); return { error: true } }
  for (const wrong of ['', 'other@example.test', 'test-parent-password']) {
    await assert.rejects(store.deleteAccount(wrong), { message: 'That is not the email for this account. Check it and try again.' })
  }
  assert.deepEqual(calls, [], 'a wrong email calls nothing')
  await store.deleteAccount('  Parent@Example.TEST ')
  assert.deepEqual(calls, ['delete_my_account', 'signOut:local'])
})
test('a password account cannot delete by typing its email', async () => {
  const { create, client } = fixture('zinc', undefined, { data: false })
  const calls = []
  const store = create({ noPassword: false }); await store.load(); await store.unlock('test-parent-password')
  client.rpc = async name => { calls.push(name); return { data: null } }
  await assert.rejects(store.deleteAccount('parent@example.test'), { message: 'Check your password and try again.' })
  assert.deepEqual(calls, [])
})
test('only an account known to have no email sign-in counts as having no password', () => {
  assert.equal(noPassword({ identities: [{ provider: 'google' }] }), true)
  assert.equal(noPassword({ identities: [{ provider: 'google' }, { provider: 'email' }] }), false)
  assert.equal(noPassword({ app_metadata: { providers: ['google'] } }), true)
  assert.equal(noPassword({ app_metadata: { providers: ['email', 'google'] } }), false)
  for (const unknown of [{}, { identities: [] }]) assert.equal(noPassword(unknown), false)
})
test('a failed delete keeps the account signed in and says so', async () => {
  const { create, client, storage } = fixture('zinc', undefined, { data: false })
  let signedOut = false
  const rpc = client.rpc
  client.rpc = async name => name === 'delete_my_account' ? { error: { message: 'Family accounts are removed by hand' } } : rpc(name)
  client.auth.signOut = async () => { signedOut = true; return {} }
  const store = create(); await store.load()
  await assert.rejects(store.deleteAccount('test-parent-password'), { message: 'Parent sign-in required.' })
  await store.unlock('test-parent-password')
  await assert.rejects(store.deleteAccount('test-parent-password'), { message: 'We couldn’t delete your account. Please try again.' })
  assert.equal(signedOut, false)
  assert.equal(storage.getItem('home-scholar:child:family'), 'zinc')
})

test('refresh only applies the active learner’s courses and never unlocks the device', async () => {
  const { create, assignments, storage } = fixture()
  const store = create()
  await store.load()
  assignments.splice(0, 1, { profile_id: 'zinc', course_id: 'writing-print' }, { profile_id: 'rush', course_id: 'math' })
  storage.setItem('home-scholar:profile:family', 'parent')
  await store.refreshAssignments()
  assert.deepEqual(store.getSnapshot().assignments, { zinc: ['writing-print'] })
  assert.equal(store.getSnapshot().active.id, 'zinc')
  assert.equal(store.getSnapshot().unlocked, false)
  assignments.length = 0
  await store.refreshAssignments()
  assert.deepEqual(store.getSnapshot().assignments.zinc, [])
})

test('late refresh cannot follow a profile switch or undo a local assignment', async () => {
  const { create, client } = fixture()
  const store = create()
  await store.load()
  const orig = client.from
  for (const switchChild of [false, true]) {
    let finish
    client.from = () => ({ select: () => ({ eq: () => new Promise(resolve => { finish = resolve }) }) })
    const pending = store.refreshAssignments()
    client.from = orig
    if (switchChild) store.select('rush')
    else {
      await store.unlock('test-parent-password')
      await store.assign('zinc', 'math', true)
    }
    finish({ data: [{ profile_id: 'zinc', course_id: 'stale' }] })
    await pending
    assert.deepEqual(store.getSnapshot().assignments.zinc, ['spanish-kids', 'math'])
  }
})
