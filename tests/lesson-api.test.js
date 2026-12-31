import test from 'node:test'
import assert from 'node:assert/strict'
import process from 'node:process'
import lessons from '../api/v1/lessons.js'
import spec from '../public/lesson-api.openapi.json' with { type: 'json' }

const token = 'hs_lessons_' + 'a'.repeat(64)
const lesson = { id: 'l1', title: 'Add', type: 'math_practice', number: 1, courseSlug: 'math-facts', courseTitle: 'Facts' }
const step = (slot, fields = {}) => ({
  id: 'step' + slot, slot, kind: 'course_lesson', label: 'Math', title: 'Add', lesson,
  completed: false, skipped: false, free: false, completedAt: null, ...fields,
})
const data = {
  child: { id: 'child', name: 'Ada', freeChoice: false }, day: '2026-12-29', isToday: true,
  asOf: '2026-12-29T12:00:00Z', anyOrder: false, steps: [], additionalCompletions: [],
}

function backend(t, body, status = 200) {
  process.env.VITE_SUPABASE_URL = 'https://scholar.example.test'
  process.env.VITE_SUPABASE_ANON_KEY = 'public'
  return t.mock.method(globalThis, 'fetch', async () => Response.json(body, { status }))
}

async function call(query = '', authorization = 'Bearer ' + token, method = 'GET') {
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value },
    status(code) { this.code = code; return this },
    json(body) { this.body = body; return this },
  }
  await lessons({ method, headers: { authorization }, url: '/api/v1/lessons' + query }, response)
  assert.equal(response.headers['Cache-Control'], 'private, no-store')
  return response
}

test('only a bearer credential and one optional calendar day reach the lesson RPC', async t => {
  const rpc = backend(t, null)
  for (const query of ['?day=2026-02-29', '?day=2026-12-32', '?day=tomorrow', '?day=', '?child=other', '?day=2026-01-01&day=2026-01-02']) {
    assert.equal((await call(query)).code, 400)
  }
  assert.equal((await call('', '', 'POST')).code, 405)
  for (const auth of ['', token, 'Bearer wrong']) assert.equal((await call('', auth)).code, 401)
  assert.equal(rpc.mock.calls.length, 0)
  const invalid = await call('?day=2024-02-29')
  assert.equal(invalid.code, 401)
  assert.deepEqual(invalid.body, { error: 'invalid_token' })
  const [url, options] = rpc.mock.calls[0].arguments
  assert.equal(url.href, 'https://scholar.example.test/rest/v1/rpc/lesson_snapshot_v1')
  assert.equal(options.method, 'POST')
  assert.deepEqual(JSON.parse(options.body), { p_token: token, p_day: '2024-02-29' })
  assert.equal(options.headers.apikey, 'public')
})

test('plan order, skips, offline cards, skill labels and separate completions', async t => {
  backend(t, { ...data, steps: [
    step(1, { free: true }), step(2, { skipped: true }), step(3, { completed: true, completedAt: data.asOf }),
    step(4, { kind: 'offline', title: 'Read', lesson: null }), step(5, { note: 'private' }),
  ], additionalCompletions: [{ lesson: { ...lesson, answers: 'private' }, completedAt: data.asOf }], wallet: 'private' })
  const { code, body } = await call()
  assert.equal(code, 200)
  assert.doesNotMatch(JSON.stringify(body), /private/)
  const { plan } = body
  assert.deepEqual([plan.status, plan.completed, plan.total, plan.remaining, plan.nextStepId], ['open', 1, 4, 3, 'step4'])
  assert.deepEqual(plan.steps.map(s => s.canStart), [true, false, false, true, false])
  assert.deepEqual(plan.steps.map(s => s.status), ['remaining', 'skipped', 'completed', 'remaining', 'remaining'])
  assert.equal(plan.steps[3].lesson, null)
  assert.equal(plan.steps[0].lesson.skills[0].id, 'facts.add.within10')
  assert.deepEqual(body.additionalCompletions[0].lesson, plan.steps[0].lesson)
})

test('no fabricated plan or next action for missing, finished, skipped or historical days', async t => {
  for (const [status, fields] of [
    ['missing', {}], ['free_choice', { child: { ...data.child, freeChoice: true } }],
    ['complete', { steps: [step(1, { completed: true }), step(2, { skipped: true })] }],
    ['skipped', { steps: [step(1, { skipped: true })] }],
    ['open', { isToday: false, steps: [step(1)] }],
  ]) {
    const rpc = backend(t, { ...data, ...fields })
    const { body: { plan } } = await call()
    assert.equal(plan.status, status)
    assert.equal(plan.nextStepId, null)
    assert.ok(plan.steps.every(s => !s.canStart))
    rpc.mock.restore()
  }
})

const paper = (slot, review, fields = {}) => step(slot, { kind: 'offline', title: 'Worksheet', lesson: null, review, ...fields })

test('waiting for approval releases the next lesson but never counts as completion', async t => {
  backend(t, { ...data, steps: [paper(1, 'pending'), step(2)] })
  const { body: { plan } } = await call()
  assert.equal(plan.nextStepId, 'step2')
  assert.deepEqual(plan.steps.map(s => s.canStart), [false, true])
  assert.equal(plan.steps[0].review, 'pending')
  assert.equal(plan.steps[0].status, 'remaining')
  assert.deepEqual([plan.completed, plan.remaining], [0, 2])
})

test('when all unfinished work awaits a parent, there is no next step even for flexible work', async t => {
  backend(t, { ...data, anyOrder: true, steps: [step(1, { completed: true }), paper(2, 'pending', { free: true })] })
  const { body: { plan } } = await call()
  assert.deepEqual([plan.status, plan.completed, plan.remaining, plan.nextStepId], ['open', 1, 1, null])
  assert.ok(plan.steps.every(s => !s.canStart))
})

test('corrections return to normal ordering and only safe review states leave the API', async t => {
  backend(t, { ...data, steps: [
    paper(1, 'correction', { note: 'private', checked_by: 'private' }),
    paper(2, 'pending', { completed: true }), paper(3, 'correction', { skipped: true }),
    step(4, { review: 'pending' }), paper(5, 'private'),
  ] })
  const { body: { plan } } = await call()
  assert.equal(plan.nextStepId, 'step1')
  assert.deepEqual(plan.steps.map(s => s.canStart), [true, false, false, false, false])
  assert.equal(plan.steps[0].review, 'correction')
  assert.ok(plan.steps.slice(1).every(s => !Object.hasOwn(s, 'review')))
  assert.doesNotMatch(JSON.stringify(plan), /private/)
  const { Step } = spec.components.schemas
  assert.ok(!Step.required.includes('review'))
  assert.deepEqual(Step.properties.review.enum, ['pending', 'correction'])
})

test('database failure never looks like an empty day or discloses diagnostics', async t => {
  backend(t, { message: 'private' }, 500)
  const result = await call()
  assert.equal(result.code, 503)
  assert.deepEqual(result.body, { error: 'lessons_unavailable' })
})
