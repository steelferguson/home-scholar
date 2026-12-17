import test from 'node:test'
import assert from 'node:assert/strict'
import { IMPLEMENTED } from '../src/lib/cog/index.js'
import {
  buildPracticeSet, createCogSession, playableSubtests, questionCount, levelFor, normalizeProgress, applySetResult, kidExplain, kidSubtest, KID_SUBTESTS, MAX_EXTRA,
} from '../src/lib/cogPractice.js'

test('every engine subtest has a kid name and a how-it-works line', () => {
  for (const s of IMPLEMENTED) assert.ok(KID_SUBTESTS[s]?.name && KID_SUBTESTS[s]?.how, s)
  assert.ok(kidSubtest('made_up').name)
})

test('unknown subtests are dropped, none left means all', () => {
  assert.deepEqual(playableSubtests(['number_series', 'nope', 'number_series']), ['number_series'])
  assert.deepEqual(playableSubtests(['nope']), IMPLEMENTED)
  assert.deepEqual(playableSubtests(undefined), IMPLEMENTED)
})

test('question count has a default and a ceiling', () => {
  assert.equal(questionCount({}), 8)
  assert.equal(questionCount({ questions: 5 }), 5)
  assert.equal(questionCount({ questions: 500 }), 20)
  assert.equal(questionCount({ questions: -1 }), 8)
})

test('level: fixed by the lesson, else stored per subtest, else 1', () => {
  assert.equal(levelFor({ level: 3 }, 'number_series', { number_series: 7 }), 3)
  assert.equal(levelFor({}, 'number_series', { number_series: 7 }), 7)
  assert.equal(levelFor({}, 'number_series', null), 1)
  assert.equal(levelFor({ level: 99 }, 'number_series'), 12)
})

test('a set is deterministic, round robin, all distinct, at the right level', () => {
  const content = { subtests: ['number_series', 'paper_folding'], level: 1, questions: 8 }
  const a = buildPracticeSet(content, { seed: 42 })
  const b = buildPracticeSet(content, { seed: 42 })
  assert.deepEqual(a.map(i => i.id), b.map(i => i.id))
  assert.equal(a.length, 8)
  a.forEach((item, i) => assert.equal(item.subtest, i % 2 ? 'paper_folding' : 'number_series'))
  assert.equal(new Set(a.map(i => i.id)).size, 8)
  assert.ok(a.every(i => i.level === 1))
  const stored = buildPracticeSet({ subtests: ['number_series'], questions: 3 }, { levels: { number_series: 4 } })
  assert.ok(stored.every(i => i.level === 4))
})

test('a single-subtest set of 12 never repeats an item', () => {
  for (const s of IMPLEMENTED) {
    const set = buildPracticeSet({ subtests: [s], level: 1, questions: 12 }, { seed: 7 })
    assert.equal(new Set(set.map(i => i.id)).size, 12, s)
  }
})

test('a miss queues one fresh item of the same kind, capped', () => {
  const items = buildPracticeSet({ subtests: ['number_puzzles'], level: 1, questions: 5 }, { seed: 1 })
  const session = createCogSession(items, { seed: 1 })
  let misses = 0
  while (!session.done) {
    const item = session.current
    const wrong = (item.answer + 1) % item.choices.length
    const out = session.answer(misses < 5 ? wrong : item.answer, 3)
    if (!out.correct) misses++
    session.next()
  }
  assert.equal(session.total, 5 + MAX_EXTRA)
  const sum = session.summary()
  assert.equal(sum.firstSetTotal, 5)
  assert.equal(sum.answered, 5 + MAX_EXTRA)
  assert.equal(sum.attempts.length, sum.answered)
  assert.ok(sum.attempts.every(a => a.subtest === 'number_puzzles' && a.targetSeconds > 0))
  assert.equal(new Set(sum.attempts.map(a => a.itemId)).size, sum.attempts.length)
})

test('all right: no extras, summary counts', () => {
  const items = buildPracticeSet({ subtests: ['number_series', 'verbal_analogies'], level: 1, questions: 4 })
  const session = createCogSession(items)
  while (!session.done) { session.answer(session.current.answer, 5); session.next() }
  const sum = session.summary()
  assert.equal(sum.correct, 4)
  assert.equal(sum.firstSet, 4)
  assert.deepEqual(sum.bySubtest.number_series, { correct: 2, total: 2 })
})

test('progress: damaged or old rows normalize; a set result is recorded and settled', () => {
  const fresh = normalizeProgress(null)
  assert.ok(IMPLEMENTED.every(s => fresh.levels[s] === 1))
  const old = normalizeProgress({ levels: { number_series: 5, gone: 3 }, bites: 2 })
  assert.equal(old.levels.number_series, 5)
  assert.equal(old.levels.paper_folding, 1)
  assert.equal(old.bites, 2)
  assert.equal(normalizeProgress({ levels: 'x' }).bites, 0)

  // Eight fast right answers at level 1 move number_series up to 2.
  const attempts = Array.from({ length: 8 }, (_, i) => ({ subtest: 'number_series', itemId: `number_series:1:${i}`, level: 1, correct: true, seconds: 5, targetSeconds: 33 }))
  const next = applySetResult(null, [...attempts, { subtest: 'not_a_subtest', itemId: 'x', level: 1, correct: true, seconds: 1, targetSeconds: 10 }])
  assert.equal(next.levels.number_series, 2)
  assert.equal(next.bites, 1)
  assert.ok(next.seen.number_series)
  assert.equal(next.levels.paper_folding, 1)
  assert.doesNotThrow(() => JSON.stringify(next))
})

test('kidExplain removes the long dash', () => {
  assert.equal(kidExplain('all furniture \u2014 and so is desk.'), 'all furniture, and so is desk.')
  assert.equal(kidExplain(undefined), '')
})
