// Every kind of practice, left partway and brought back through JSON (what
// localStorage does): same questions, same place, same first tries, each
// question counted once. The screens are in tests/resume-browser.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildSet, createSession, factsFor, restoreSession, statRows, toQuestion } from '../src/lib/mathFacts.js'
import { buildSkillSet, createSkillSession, restoreSkillSession } from '../src/lib/mathgen/session.js'
import { buildPracticeSet, createCogSession, restoreCogSession } from '../src/lib/cogPractice.js'
import { createTypingState, isDone, expectedChar, pauseTyping, pressKey, restartTyping, restoreTyping, typingSnapshot, typingSummary } from '../src/lib/typing.js'
import { createStepSession, createTracker, dealLesson, playableActivities, restoreLesson } from '../src/lib/wordWork.js'
import { answersGiven, answerFact, answerSurvey, factsQuestions, newResults, nextPosition, surveyProgress } from '../src/lib/checkpoint.js'
import { factSkillResults } from '../src/lib/skills.js'
import { skillPracticeResults, wordWorkSkillResults } from '../src/lib/skillResults.js'

const json = value => JSON.parse(JSON.stringify(value))
const content = path => JSON.parse(readFileSync(new URL(`../public/content/${path}`, import.meta.url), 'utf8'))
const damaged = [null, undefined, 5, 'x', {}, [], { set: 'x' }, { queue: [[99, 0]] }]

/* ---------- Math Facts ---------- */
const facts = factsFor({ operation: 'addition', max: 5 })
const mathSet = form => buildSet(facts, {}, 6).map(f => toQuestion(f, form))
for (const form of [undefined, 'missing']) test(`Math Facts (${form || 'plain'}): same set, place and first tries`, () => {
  const set = mathSet(form)
  const before = createSession(set)
  before.answer(set[0].answer, 1200)
  before.answer(set[1].answer + 1, 2000) // the miss
  before.answer(set[2].answer, 1500)
  const after = restoreSession(facts, json(before.snapshot()))
  assert.equal(after.answered, 2); assert.equal(after.total, 6); assert.equal(after.started, true)
  assert.deepEqual(json(after.current), json(set[3]))
  while (!after.done) after.answer(after.current.answer, 900)
  const sum = after.summary()
  assert.equal(sum.firstTry, 5, 'the miss is still a miss')
  assert.deepEqual(sum.results[set[1].key], { correct: false, misses: 1, ms: 2000 })
  assert.equal(statRows(sum).reduce((n, r) => n + r.correct_count + r.incorrect_count, 0), 6, 'each fact counted once')
  assert.equal(factSkillResults({ operation: 'addition', max: 5 }, sum).reduce((n, r) => n + r.attempts, 0), 6)
})
test('Math Facts: starting over cannot wipe a miss, spoil a right answer or change the questions', () => {
  const set = mathSet()
  const s = createSession(set)
  s.answer(set[0].answer, 1000); s.answer(99, 1000)
  const back = restoreSession(facts, json(s.snapshot()))
  back.restart()
  assert.equal(back.answered, 0)
  assert.deepEqual(back.snapshot().set, s.snapshot().set)
  back.answer(99, 300) // right the first time, wrong now
  while (!back.done) back.answer(back.current.answer, 300)
  const sum = back.summary()
  assert.equal(sum.firstTry, 5)
  assert.equal(sum.results[set[0].key].correct, true); assert.equal(sum.results[set[0].key].ms, 1000)
  assert.equal(sum.results[set[1].key].correct, false)
  for (let i = 0; i < 3; i++) back.restart()
  assert.equal(back.summary().firstTry, 5)
})
test('Math Facts: a set that no longer fits starts fresh', () => {
  const good = createSession(mathSet()).snapshot()
  assert.ok(restoreSession(facts, good))
  for (const bad of [...damaged, { ...good, queue: [0, 0] }, { ...good, queue: [6] }, { ...good, set: [['9+9']] }, { ...good, results: { '9+9': { correct: true, misses: 0 } } }, { ...good, results: { [good.set[0][0]]: { correct: 'yes', misses: 0 } } }]) assert.equal(restoreSession(facts, bad), null)
})

/* ---------- Skill practice ---------- */
const practice = content('math-practice/lesson_20.json')
const right = (session, items) => { const item = session.current; assert.ok(items.includes(item)); return item.answer }
const wrongFor = item => ({ number: () => item.answer + 1, money: () => item.answer + 1, choice: () => (item.answer + 1) % item.choices.length, compare: () => (item.answer === '<' ? '>' : '<'), time: () => ({ hour: item.answer.hour % 12 + 1, minute: item.answer.minute }), order: () => [...item.answer].reverse() })[item.answerType]()
test('Skill practice: the seed deals the same problems and a miss stays a miss', () => {
  const items = buildSkillSet(practice, 77)
  const s = createSkillSession(items)
  s.answer(right(s, items)); s.answer(wrongFor(s.current)); s.answer(right(s, items))
  const again = buildSkillSet(practice, 77)
  const back = restoreSkillSession(again, json(s.snapshot()))
  assert.equal(back.answered, 2); assert.equal(back.current, again[3])
  while (!back.done) back.answer(right(back, again))
  const sum = back.summary()
  assert.equal(sum.firstTry, items.length - 1)
  assert.equal(sum.results[1].firstTry, false); assert.equal(sum.results[1].correct, true)
  assert.equal(skillPracticeResults(sum).reduce((n, r) => n + r.attempts, 0), items.length)
})
test('Skill practice: start over keeps first answers; returning problems keep their place', () => {
  const items = buildSkillSet(practice, 5)
  const s = createSkillSession(items)
  s.answer(wrongFor(s.current))
  while (s.answered < items.length - 1) s.answer(right(s, items))
  const back = restoreSkillSession(items, json(s.snapshot()))
  assert.equal(back.returning, true); assert.equal(back.current, items[0])
  back.restart()
  assert.equal(back.current, items[0]); assert.equal(back.returning, false)
  back.answer(right(back, items)); back.answer(wrongFor(back.current))
  while (!back.done) back.answer(right(back, items))
  assert.equal(back.summary().firstTry, items.length - 1)
  assert.equal(back.summary().results[0].firstTry, false); assert.equal(back.summary().results[1].firstTry, true)
})
test('Skill practice: other problems or a damaged entry start fresh', () => {
  const items = buildSkillSet(practice, 1), good = createSkillSession(items).snapshot()
  assert.ok(restoreSkillSession(items, good))
  assert.equal(restoreSkillSession(buildSkillSet(practice, 2), good), null)
  for (const bad of [...damaged, { ...good, answered: 3 }, { ...good, results: [] }, { ...good, queue: [[0, 5]] }]) assert.equal(restoreSkillSession(items, bad), null)
})

/* ---------- Mind Quest ---------- */
const quest = { subtests: ['number_series', 'number_puzzles'], questions: 5, level: 1 }
const deal = seed => buildPracticeSet(quest, { seed })
test('Mind Quest: same puzzles and extras, each recorded once, also after starting over', () => {
  const s = createCogSession(deal(9), { seed: 9 })
  s.answer(s.current.answer, 4); s.next()
  s.answer((s.current.answer + 1) % s.current.choices.length, 6) // wrong, and he leaves on the answer
  const back = restoreCogSession(deal(9), json(s.snapshot(true)), { seed: 9 })
  assert.equal(back.index, 2); assert.equal(back.total, 6, 'the extra is still to come')
  back.restart()
  assert.equal(back.index, 0)
  while (!back.done) { back.answer(back.current.answer, 1); back.next() }
  const sum = back.summary()
  assert.equal(sum.answered, 6); assert.equal(sum.correct, 5); assert.equal(sum.firstSet, 4)
  assert.equal(new Set(sum.attempts.map(a => a.itemId)).size, 6)
  assert.equal(sum.attempts[1].correct, false); assert.equal(sum.attempts[1].seconds, 6)
})
test('Mind Quest: another set or a damaged entry starts fresh', () => {
  const good = createCogSession(deal(9), { seed: 9 }).snapshot()
  assert.ok(restoreCogSession(deal(9), good, { seed: 9 }))
  assert.equal(restoreCogSession(deal(10), good, { seed: 10 }), null)
  for (const bad of [...damaged, { ...good, index: 2 }, { ...good, answers: [['a', 1]] }]) assert.equal(restoreCogSession(deal(9), bad, { seed: 9 }), null)
})

/* ---------- Typing ---------- */
const lines = ['fj fj', 'dk dk']
const type = (state, keys, at = 0) => [...keys].reduce((s, key, i) => pressKey(s, key, at + i * 1000).state, state)
test('Typing: same letter, same misses, and time away is not slow typing', () => {
  const s = type(createTypingState(lines), 'fxj f') // one wrong, four right, in 4 seconds
  const back = restoreTyping(lines, json(typingSnapshot(s)))
  assert.equal(back.line, 0); assert.equal(back.pos, 4); assert.equal(back.wrong, 1); assert.equal(back.ms, 4000)
  const end = type(back, 'jdk dk', 9e6)
  assert.ok(isDone(end))
  const sum = typingSummary(end, 80)
  assert.equal(sum.correct, 10); assert.equal(sum.wrong, 1)
  assert.equal(sum.wpm, Math.round(10 / 5 / (9000 / 60000)))
  assert.deepEqual(typingSummary(restoreTyping(lines, json(typingSnapshot(end))), 80), sum, 'finished but not saved: the same result')
  assert.equal(pauseTyping(createTypingState(lines)).ms, undefined)
})
test('Typing: letters typed again after a start over count for nothing', () => {
  let s = restartTyping(type(createTypingState(lines), 'fxj f'))
  assert.equal(expectedChar(s), 'f'); assert.equal(s.far, 4)
  s = type(s, 'qfj f', 50000)
  assert.equal(s.correct, 4); assert.equal(s.wrong, 1); assert.equal(s.pos, 4)
  s = restartTyping(restoreTyping(lines, json(typingSnapshot(s))))
  assert.equal(s.far, 4)
  const sum = typingSummary(type(s, 'fj fjdk dk', 90000), 80)
  assert.equal(sum.correct, 10); assert.equal(sum.wrong, 1)
})
test('Typing: a damaged entry starts fresh', () => {
  const good = typingSnapshot(createTypingState(lines))
  assert.ok(restoreTyping(lines, good))
  for (const bad of [...damaged, { ...good, line: 3 }, { ...good, pos: 5 }, { ...good, wrong: -1 }, { ...good, missed: null }]) assert.equal(restoreTyping(lines, bad), null)
})

/* ---------- Word Work ---------- */
test('Word Work: the same words, place and first tries; a start over keeps them', () => {
  const activities = playableActivities(content('word-work-2/lesson_01.json')).filter(a => a.kind === 'spell')
  const orders = dealLesson(activities)
  const saved = { orders, index: 0, part: null, results: {} }
  const tracker = createTracker()
  const steps = orders[0].map(i => activities[0].words[i])
  const session = createStepSession(steps, w => w.word)
  tracker.record('a', { kind: 'spell', word: steps[0].word, correct: false, skill: 'spell.pattern' }); session.answer(false)
  tracker.record('b', { kind: 'spell', word: steps[1].word, correct: true, skill: 'spell.pattern' }); session.answer(true)
  const back = restoreLesson(activities, json({ ...saved, part: session.snapshot(), results: tracker.results }))
  const again = createStepSession(back.orders[0].map(i => activities[0].words[i]), w => w.word, back.part)
  assert.equal(again.current, steps[2]); assert.equal(again.answered, 1)
  const kept = createTracker(back.results)
  kept.record('a', { kind: 'spell', word: steps[0].word, correct: true })
  kept.record('b', { kind: 'spell', word: steps[1].word, correct: false })
  const sum = kept.summary()
  assert.equal(sum.total, 2); assert.equal(sum.firstTry, 1); assert.equal(sum.results.a.correct, false); assert.equal(sum.results.b.correct, true)
  assert.deepEqual(wordWorkSkillResults(sum), [{ skill: 'spell.pattern', correct: 1, attempts: 2 }])
  for (const bad of [...damaged, { ...saved, orders: [] }, { ...saved, index: 99 }, { ...saved, results: { a: 1 } }]) assert.equal(restoreLesson(activities, bad), null)
  assert.equal(createStepSession(steps, w => w.word, { queue: [[0, 0], [0, 1]] }).answered, 0, 'a damaged activity starts over alone')
})
test('Word Work: spelling asks as many words as before, sorting and matching are mixed', () => {
  for (let n = 1; n <= 10; n++) {
    const activities = playableActivities(content(`word-work-2/lesson_${String(n).padStart(2, '0')}.json`))
    dealLesson(activities).forEach((order, i) => {
      const a = activities[i], list = a.words || a.items || a.pairs || a.sets
      assert.equal(order.length, a.kind === 'spell' ? a.count ?? list.length : list.length)
      assert.equal(new Set(order).size, order.length)
      if (a.kind === 'match' || a.kind === 'sort') assert.ok(order.some((v, k) => v !== k))
    })
  }
})

/* ---------- Check-up ---------- */
test('Check-up: comes back to the exact question, also inside the survey', () => {
  const def = { sections: [
    { id: 'facts', kind: 'facts', operation: 'addition', max: 5, questions: 4 },
    { id: 'likes', kind: 'survey', questions: [{ id: 'a', choices: [{ id: 'x' }] }, { id: 'b', choices: [{ id: 'y' }] }] },
  ] }
  let r = newResults(3)
  const asked = factsQuestions(def.sections[0], r)
  r = answerFact(def.sections[0], r, asked[0].answer, 900); r = answerFact(def.sections[0], r, 99, 900)
  const back = json(r)
  assert.equal(factsQuestions(def.sections[0], back)[back.sections.facts.answers.length].key, asked[2].key)
  assert.equal(back.sections.facts.answers[1].correct, false)
  const on = surveyProgress(def.sections[1], back, { a: ['x'] }, 1)
  assert.ok(answersGiven(on) > answersGiven(back) && answersGiven(back) > answersGiven(newResults(3)))
  assert.equal(nextPosition(def, { ...on, sections: { ...on.sections, facts: { done: true, answers: [] } } }).section, 'likes')
  const done = answerSurvey(def.sections[1], on, { ...on.sections.likes.answers, b: ['y'] })
  assert.deepEqual(done.sections.likes.answers, { a: ['x'], b: ['y'] }); assert.equal(done.sections.likes.done, true)
})
