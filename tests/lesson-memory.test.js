import test from 'node:test'
import assert from 'node:assert/strict'
import {
  LESSON_MEMORY_VERSION, MAX_ENTRIES, MAX_ENTRY, MAX_TOTAL, attemptMemoryKey, fingerprint, forgetLesson, isIndexList, lessonMemoryKey, recallLesson, rememberLesson,
} from '../src/lib/lessonMemory.js'

function fakeStorage(limit = Infinity) {
  const map = new Map()
  const size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0)
  return {
    get length() { return map.size }, key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null, removeItem: k => { map.delete(k) },
    setItem: (k, v) => {
      const before = map.get(k); map.set(k, String(v))
      if (size() > limit) { if (before === undefined) map.delete(k); else map.set(k, before); throw new Error('QuotaExceededError') }
    },
  }
}
const rush = { id: 'rush', role: 'child' }
const key = (lessonId = 'l1', scope = 'plan') => lessonMemoryKey({ profileId: 'rush', lessonId, scope })
const noon = new Date('2027-01-05T18:00:00Z')

test('keys: one per child, lesson and kind of attempt; nobody else is remembered', () => {
  const plan = attemptMemoryKey(rush, 'l1', { finishPlan: () => {} })
  assert.equal(plan, `lesson-memory:v${LESSON_MEMORY_VERSION}:rush:plan:l1`)
  const extra = attemptMemoryKey(rush, 'l1', { finishPlan: () => {}, extraPractice: true })
  assert.equal(new Set([plan, extra, attemptMemoryKey({ ...rush, id: 'jett' }, 'l1', { finishPlan: () => {} }), attemptMemoryKey(rush, 'l2', { finishPlan: () => {} })]).size, 4)
  assert.equal(attemptMemoryKey(rush, 'l1', {}), null, 'free choice has no plan')
  assert.equal(attemptMemoryKey({ id: 'p', role: 'parent' }, 'l1', { finishPlan: () => {} }), null)
  assert.equal(attemptMemoryKey(null, 'l1', { finishPlan: () => {} }), null, 'the preview has no child')
  const storage = fakeStorage()
  assert.equal(rememberLesson(null, { a: 1 }, { storage }), false)
  assert.equal(recallLesson(null, { storage }), null)
  assert.equal(storage.length, 0)
})

test('a replay never reads or clears the plan attempt', () => {
  const storage = fakeStorage(), o = { storage, now: noon }
  rememberLesson(key('l1', 'plan'), { at: 7 }, o)
  assert.equal(recallLesson(key('l1', 'extra'), o), null)
  rememberLesson(key('l1', 'extra'), { at: 2 }, o)
  forgetLesson(key('l1', 'extra'), { storage })
  assert.deepEqual(recallLesson(key('l1', 'plan'), o), { at: 7 })
})

test('the school day ends at midnight in Chicago, not in UTC', () => {
  const storage = fakeStorage()
  rememberLesson(key(), { at: 3 }, { storage, now: new Date('2027-01-05T20:00:00Z') })
  assert.deepEqual(recallLesson(key(), { storage, now: new Date('2027-01-06T05:59:00Z') }), { at: 3 }, '11:59 pm in Chicago')
  assert.equal(recallLesson(key(), { storage, now: new Date('2027-01-06T06:01:00Z') }), null, 'a new day')
  assert.equal(storage.length, 0, 'and it is cleaned up')
})

test('an attempt that runs past midnight stays on the day it was started', () => {
  const storage = fakeStorage()
  rememberLesson(key(), { at: 3 }, { storage, now: new Date('2027-01-06T05:58:00Z') })
  rememberLesson(key(), { at: 4 }, { storage, now: new Date('2027-01-06T06:02:00Z') })
  assert.equal(recallLesson(key(), { storage, now: new Date('2027-01-06T15:00:00Z') }), null)
})

test('a lesson may ask for more days (visual lessons)', () => {
  const storage = fakeStorage()
  rememberLesson(key(), { met: [1] }, { storage, now: noon, days: 30 })
  assert.deepEqual(recallLesson(key(), { storage, now: new Date('2027-01-20T18:00:00Z') }), { met: [1] })
  assert.equal(recallLesson(key(), { storage, now: new Date('2027-02-20T18:00:00Z') }), null)
})

test('another version, damaged entries and the old format start fresh and are removed', () => {
  const storage = fakeStorage(), o = { storage, now: noon }
  const good = { v: LESSON_MEMORY_VERSION, day: '2027-01-05', days: 1, at: 1, data: { a: 1 } }
  storage.setItem(key('ok'), JSON.stringify(good))
  storage.setItem(key('newer'), JSON.stringify({ ...good, v: LESSON_MEMORY_VERSION + 1 }))
  storage.setItem('lesson-memory:v0:rush:plan:old', JSON.stringify({ ...good, v: 0 }))
  storage.setItem(key('cut'), '{"v":1,"day":"2027-')
  storage.setItem(key('null'), 'null')
  storage.setItem(key('text'), JSON.stringify({ ...good, data: 'hello' }))
  storage.setItem(key('day'), JSON.stringify({ ...good, day: 5 }))
  storage.setItem('kid-lesson:rush:l1', '{}')
  storage.setItem('writing-draft:rush:l1', '{}')
  for (const id of ['newer', 'cut', 'null', 'text', 'day']) assert.equal(recallLesson(key(id), o), null, id)
  assert.deepEqual(recallLesson(key('ok'), o), { a: 1 })
  assert.equal(storage.length, 2, 'only the good entry and what belongs to others')
})

test('the size is capped, oldest attempts first', () => {
  const storage = fakeStorage()
  for (let i = 0; i < MAX_ENTRIES + 5; i++) rememberLesson(key(`l${i}`), { i }, { storage, now: new Date(noon.getTime() + i * 1000) })
  assert.equal(storage.length, MAX_ENTRIES)
  assert.equal(recallLesson(key('l0'), { storage, now: noon }), null)
  assert.deepEqual(recallLesson(key(`l${MAX_ENTRIES + 4}`), { storage, now: noon }), { i: MAX_ENTRIES + 4 })
  const big = fakeStorage()
  for (let i = 0; i < 12; i++) rememberLesson(key(`b${i}`), { text: 'x'.repeat(25000) }, { storage: big, now: new Date(noon.getTime() + i * 1000) })
  recallLesson(key('b11'), { storage: big, now: noon })
  const total = Array.from({ length: big.length }, (_, i) => big.getItem(big.key(i)).length).reduce((a, b) => a + b, 0)
  assert.ok(total <= MAX_TOTAL, String(total))
  assert.ok(recallLesson(key('b11'), { storage: big, now: noon }))
  assert.equal(rememberLesson(key('huge'), { text: 'x'.repeat(MAX_ENTRY) }, { storage, now: noon }), false)
  assert.equal(recallLesson(key('huge'), { storage, now: noon }), null)
})

test('a full or missing storage never throws', () => {
  const storage = fakeStorage(900)
  rememberLesson(key('a'), { text: 'x'.repeat(500) }, { storage, now: noon })
  assert.equal(rememberLesson(key('b'), { text: 'y'.repeat(500) }, { storage, now: noon }), true, 'room was made')
  assert.ok(recallLesson(key('b'), { storage, now: noon }))
  assert.equal(rememberLesson(key('c'), { text: 'z'.repeat(2000) }, { storage, now: noon }), false)
  assert.equal(rememberLesson(key(), { a: 1 }, { storage: null }), false)
  assert.equal(recallLesson(key(), { storage: null }), null)
  forgetLesson(key(), { storage: null })
})

test('helpers', () => {
  assert.equal(fingerprint({ a: 1 }), fingerprint({ a: 1 }))
  assert.notEqual(fingerprint({ a: 1 }), fingerprint({ a: 2 }))
  assert.equal(isIndexList([2, 0], 3), true)
  for (const bad of [[3], [0, 0], [-1], [0.5], 'x', null]) assert.equal(isIndexList(bad, 3), false)
})
