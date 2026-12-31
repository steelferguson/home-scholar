import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sendPlan } from '../src/components/family/shell/planTransfer.js'

const day = '2026-01-07'
const child = { name: 'Jo', id: 'private-profile', notes: 'private' }
const steps = ['done', 'skipped', 'todo'].map((status, index) => ({
  label: 'Reading', title: `Book ${index + 1}`, status, score: 7, result: 'private', slot: index,
}))
const origin = 'https://home-base-seven-beta.vercel.app'

function popup() {
  const posts = []
  const listeners = new Set()
  const opener = { postMessage: (...args) => posts.push(args) }
  const page = {
    opener, posts, listeners, closed: false, close() { this.closed = true },
    addEventListener(type, callback) { assert.equal(type, 'message'); listeners.add(callback) },
    removeEventListener(type, callback) { assert.equal(type, 'message'); listeners.delete(callback) },
    acknowledge(overrides) {
      for (const listener of listeners) listener({ source: opener, origin, data: 'home-base:received', ...overrides })
    },
  }
  return page
}

test('only today’s displayed step labels, titles and statuses go to Home Base', () => {
  const page = popup()
  sendPlan(page, child, day, steps)
  assert.deepEqual(page.posts, [[{ type: 'home-scholar:day', name: 'Jo', day,
    steps: [
      { label: 'Reading', title: 'Book 1', status: 'done' },
      { label: 'Reading', title: 'Book 2', status: 'skipped' },
      { label: 'Reading', title: 'Book 3', status: 'todo' },
    ],
  }, origin]])
  page.acknowledge({ origin: 'https://example.com' })
  page.acknowledge({ source: {} })
  page.acknowledge({ data: 'wrong' })
  assert.equal(page.closed, false)
  page.acknowledge()
  assert.equal(page.closed, true)
  assert.equal(page.listeners.size, 0)
})

test('missing opener, closed opener, send error or empty plan leaves nothing waiting', () => {
  for (const opener of [null, { closed: true }, { postMessage() { throw new Error('blocked') } }]) {
    const page = popup()
    page.opener = opener
    assert.equal(sendPlan(page, child, day, steps), null)
    assert.equal(page.listeners.size, 0)
    assert.equal(page.closed, false)
  }
  const page = popup()
  assert.equal(sendPlan(page, child, day, []), null)
  assert.equal(page.posts.length, 0)
})

test('leaving the parent view cancels the pending acknowledgement', () => {
  const page = popup()
  const cancel = sendPlan(page, child, day, steps)
  cancel()
  page.acknowledge()
  assert.equal(page.closed, false)
})

test('only current, matching offline work carries a review status, never parent evidence', () => {
  const page = popup()
  const offline = Array.from({ length: 8 }, (_, slot) => ({
    slot, kind: 'offline', label: 'Paper', title: 'Sums', status: 'todo', note: 'private',
  }))
  offline[2].status = 'done'
  offline[3].status = 'skipped'
  offline[4].kind = 'lesson'
  const queue = offline.map(({ slot, label, title }) => ({
    slot, label, title, school_day: day, step_id: 'private', note: 'private', revision: 2, review_state: 'pending',
  }))
  queue[1].review_state = 'correction'
  queue[5].review_state = 'private'
  queue[6].school_day = '2026-01-06'
  queue[7].title = 'New step'
  sendPlan(page, child, day, offline, queue)
  assert.deepEqual(page.posts[0][0].steps, offline.map(({ label, title, status }, i) => ({
    label, title, status, ...(i < 2 ? { review: i === 0 ? 'pending' : 'correction' } : {}),
  })))
})
