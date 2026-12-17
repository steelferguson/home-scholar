import test from 'node:test'
import assert from 'node:assert/strict'
import { saveWorkItem, mergeQueue, groupByChild, loadPrompts, loadReviewQueue, reviewItem, loadNotes } from '../src/lib/workItems.js'
import { workItemFor, plannerRecord, validateWritingPrompt, checklistFor, countWords, DEFAULT_CHECKLIST } from '../src/lib/writing.js'

// A tiny stand-in for the Supabase query builder: records calls, answers from `tables`.
function fakeClient(tables = {}, { errors = {}, rpcError = null } = {}) {
  const calls = []
  return {
    calls,
    rpc: async (name, args) => { calls.push(['rpc', name, args]); return { data: null, error: rpcError } },
    from(table) {
      const q = { table, ops: [] }
      const chain = new Proxy({}, {
        get(_, op) {
          if (op === 'then') return (resolve, reject) => Promise.resolve(
            errors[table] ? { data: null, error: errors[table] } : { data: q.insert ? null : (tables[table] || []), error: null },
          ).then(resolve, reject)
          return (...args) => { q.ops.push([op, ...args]); if (op === 'insert') q.insert = args[0]; return chain }
        },
      })
      calls.push(q)
      return chain
    },
  }
}

const content = {
  type: 'writing_prompt', schema_version: 1, title: 'Robot Pal', genre: 'story', skill: 'write.story', week: 1,
  prompt: 'Write about a robot.', starter: 'One morning my robot',
  planner: [{ label: 'First' }, { label: 'Next' }, { label: 'Last' }],
}

test('writing: the record for paper and typed work', () => {
  const paper = workItemFor(content, { mode: 'paper', body: 'ignored', plan: [' wakes up ', '', 'naps'], checked: [true] })
  assert.equal(paper.mode, 'paper'); assert.equal(paper.body, null); assert.equal(paper.kind, 'writing')
  assert.deepEqual(paper.planner, [{ label: 'First', text: 'wakes up' }, { label: 'Last', text: 'naps' }])
  assert.equal(paper.prompt, 'Write about a robot.\nStory starter: One morning my robot')
  assert.equal(paper.checklist.length, DEFAULT_CHECKLIST.length)
  assert.deepEqual(paper.checklist[0], { item: DEFAULT_CHECKLIST[0], checked: true })
  assert.equal(paper.checklist[1].checked, false)
  const typed = workItemFor(content, { mode: 'typed', body: '  My robot is Bolt.  ', plan: [], checked: [] })
  assert.equal(typed.body, 'My robot is Bolt.'); assert.equal(typed.mode, 'typed'); assert.deepEqual(typed.planner, [])
  assert.deepEqual(plannerRecord({}, ['a']), [{ label: 'First', text: 'a' }], 'default planner')
  assert.equal(checklistFor({ checklist: ['a', 'b'] }).length, 2)
  assert.equal(countWords("My robot's name is Bolt!"), 5)
})

test('writing: validator', () => {
  assert.deepEqual(validateWritingPrompt(content), [])
  assert.ok(validateWritingPrompt({ ...content, genre: 'essay' }).some(e => /genre/.test(e)))
  assert.ok(validateWritingPrompt({ ...content, week: 19 }).some(e => /week/.test(e)))
  assert.ok(validateWritingPrompt({ ...content, planner: [{ label: 'x' }] }).some(e => /planner/.test(e)))
  assert.ok(validateWritingPrompt({ ...content, prompt: 'a \u2014 b' }).some(e => /em dash/.test(e)))
})

test('saveWorkItem inserts the contract fields and never throws', async () => {
  const client = fakeClient()
  assert.equal(await saveWorkItem(client, { profile_id: 'p1', lesson_id: 'l1', ...workItemFor(content, { mode: 'paper', plan: [], checked: [] }) }), true)
  const row = client.calls[0].insert
  assert.deepEqual(Object.keys(row).sort(), ['body', 'checklist', 'kind', 'lesson_id', 'mode', 'planner', 'profile_id', 'prompt', 'title'])
  assert.equal(await saveWorkItem(fakeClient({}, { errors: { work_items: { code: '42P01', message: 'relation does not exist' } } }), { profile_id: 'p1' }), false)
  const throwing = { from: () => { throw new Error('offline') } }
  assert.equal(await saveWorkItem(throwing, { profile_id: 'p1' }), false)
  assert.equal(await saveWorkItem(client, {}), false, 'no profile, no save')
})

const work = [
  { id: 'w1', profile_id: 'kid', kind: 'writing', mode: 'paper', title: 'Robot', created_at: '2027-01-05T10:00:00Z', planner: [{ label: 'First', text: 'x' }] },
  { id: 'w2', profile_id: 'kid', kind: 'writing', mode: 'typed', title: 'Dog', body: 'Dogs run.', created_at: '2027-01-03T10:00:00Z', reviewed_at: '2027-01-04T00:00:00Z', sticker: '🌟', parent_note: 'Nice' },
  { id: 'w3', profile_id: 'kid', kind: 'short_response', source_id: 'r2', created_at: '2027-01-06T00:00:00Z', reviewed_at: '2027-01-06T00:00:00Z', sticker: '😂' },
]
const responses = [
  { id: 'r1', profile_id: 'kid', lesson_id: 'L', question_id: 'q6', response: 'Syrup!', created_at: '2027-01-04T10:00:00Z', lessons: { title: 'Pancakes', content_url: '/c/1.json' } },
  { id: 'r2', profile_id: 'kid', lesson_id: 'L', question_id: 'q7', response: 'A fort.', created_at: '2027-01-02T10:00:00Z', lessons: { title: 'Pancakes', content_url: '/c/1.json' } },
  { id: 'r3', profile_id: 'kid', lesson_id: 'L', question_id: 'q8', response: '   ', created_at: '2027-01-02T10:00:00Z' },
]

test('mergeQueue: newest first, short responses reviewed through source_id, skipped answers hidden', () => {
  const items = mergeQueue(work, responses, { 'L:q6': 'What would you add?' })
  assert.deepEqual(items.map(i => i.key), ['w:w1', 'r:r1', 'w:w2', 'r:r2'])
  const r1 = items.find(i => i.key === 'r:r1')
  assert.equal(r1.prompt, 'What would you add?'); assert.equal(r1.title, 'Pancakes'); assert.equal(r1.reviewedAt, null)
  const r2 = items.find(i => i.key === 'r:r2')
  assert.equal(r2.sticker, '😂'); assert.ok(r2.reviewedAt)
  const groups = groupByChild(items, ['kid', 'other'])
  assert.deepEqual(groups.kid.waiting.map(i => i.key), ['w:w1', 'r:r1'])
  assert.deepEqual(groups.kid.reviewed.map(i => i.key), ['w:w2', 'r:r2'])
  assert.deepEqual(groups.other, { waiting: [], reviewed: [] })
})

test('loadPrompts fetches each lesson once and survives failures', async () => {
  let fetches = 0
  const prompts = await loadPrompts(responses, async url => { fetches++; if (url !== '/c/1.json') throw new Error(); return { questions: [{ id: 'q6', prompt: 'P6' }, { id: 'q7', prompt: 'P7' }] } })
  assert.equal(fetches, 1)
  assert.deepEqual(prompts, { 'L:q6': 'P6', 'L:q7': 'P7' })
  assert.deepEqual(await loadPrompts(responses, async () => { throw new Error('offline') }), {})
})

test('loadReviewQueue: merges both tables; a missing work_items table is reported, not thrown', async () => {
  const both = await loadReviewQueue(fakeClient({ work_items: work, reading_responses: responses }), ['kid'], async () => null)
  assert.equal(both.missing, false); assert.equal(both.items.length, 4)
  const noTable = await loadReviewQueue(fakeClient({ reading_responses: responses }, { errors: { work_items: { code: 'PGRST205', message: 'Could not find the table' } } }), ['kid'], async () => null)
  assert.equal(noTable.missing, true); assert.equal(noTable.items.length, 2)
  const nothing = await loadReviewQueue(fakeClient({}, { errors: { work_items: { code: '42P01' }, reading_responses: { code: '42P01' } } }), ['kid'], async () => null)
  assert.deepEqual(nothing, { items: [], missing: true })
  assert.deepEqual(await loadReviewQueue(fakeClient(), []), { items: [], missing: false })
})

test('reviewItem calls the right function and cleans its input', async () => {
  const client = fakeClient()
  const done = await reviewItem(client, { source: 'work_item', id: 'w1' }, { sticker: '🌟', note: '  Great!  ' })
  assert.deepEqual(client.calls[0], ['rpc', 'review_work_item', { p_id: 'w1', p_sticker: '🌟', p_note: 'Great!' }])
  assert.ok(done.reviewedAt); assert.equal(done.note, 'Great!')
  await reviewItem(client, { source: 'reading_response', id: 'r1' }, { sticker: '<script>', note: '' })
  assert.deepEqual(client.calls[1], ['rpc', 'review_short_response', { p_response_id: 'r1', p_sticker: null, p_note: null }])
  await assert.rejects(reviewItem(fakeClient({}, { rpcError: { message: 'Could not find the function public.review_work_item' } }), { source: 'work_item', id: 'w' }), /setup_review\.sql/)
  await assert.rejects(reviewItem(fakeClient({}, { rpcError: { message: 'boom' } }), { source: 'work_item', id: 'w' }), /try again/)
})

test('loadNotes: only reviewed items with a sticker or note, and [] on failure', async () => {
  const rows = [{ id: 'a', sticker: '🌟' }, { id: 'b' }, { id: 'c', parent_note: 'Hi' }, { id: 'd', sticker: '👍' }, { id: 'e', sticker: '🚀' }]
  assert.deepEqual((await loadNotes(fakeClient({ work_items: rows }), 'kid')).map(r => r.id), ['a', 'c', 'd'])
  assert.deepEqual(await loadNotes(fakeClient({}, { errors: { work_items: { code: '42P01' } } }), 'kid'), [])
  assert.deepEqual(await loadNotes(null, 'kid'), [])
})
