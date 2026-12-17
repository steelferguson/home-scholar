import test from 'node:test'
import assert from 'node:assert/strict'

import { buildSkillSet, createSkillSession } from '../src/lib/mathgen/session.js'
import { lessonEntries, questionCount, validateLesson, DEFAULT_QUESTIONS } from '../src/lib/mathgen/lesson.js'
import { IMPLEMENTED } from '../src/lib/mathgen/index.js'

const right = (item) => (item.answerType === 'number' || item.answerType === 'money' ? String(item.answer) : item.answer)
const wrong = (item) => {
  switch (item.answerType) {
    case 'number': case 'money': return String(item.answer + 1)
    case 'choice': return (item.answer + 1) % item.choices.length
    case 'compare': return item.answer === '<' ? '>' : '<'
    case 'time': return { hour: item.answer.hour, minute: (item.answer.minute + 1) % 60 }
    case 'order': return [...item.answer].reverse()
  }
}

test('a single-skill set has the asked number of distinct items at that level', () => {
  const items = buildSkillSet({ type: 'skill_practice', skill: 'add2.regroup', level: 2, questions: 10 }, 3)
  assert.equal(items.length, 10)
  assert.ok(items.every((i) => i.skill === 'add2.regroup' && i.level === 2))
  assert.equal(new Set(items.map((i) => JSON.stringify(i.display))).size, 10)
})

test('every skill at every level can fill a 10 question set without repeats', () => {
  for (const skill of IMPLEMENTED) for (const level of [1, 2, 3, 4]) for (const round of [0, 1, 2]) {
    const items = buildSkillSet({ skill, level, questions: 10 }, round)
    assert.equal(items.length, 10, `${skill} L${level} round ${round}`)
    const looks = items.map((i) => JSON.stringify([i.prompt, i.display, i.choices]))
    assert.equal(new Set(looks).size, 10, `${skill} L${level} repeats`)
  }
})

test('sets are deterministic per round and differ between rounds', () => {
  const content = { skill: 'time.read', level: 3, questions: 8 }
  assert.deepEqual(buildSkillSet(content, 5), buildSkillSet(content, 5))
  assert.notDeepEqual(buildSkillSet(content, 5), buildSkillSet(content, 6))
})

test('a mixed set deals the skills out in turn, each at its own level', () => {
  const content = { skills: ['pv.compare', { skill: 'time.read', level: 3 }, 'money.count'], level: 2, questions: 9 }
  const items = buildSkillSet(content, 1)
  assert.deepEqual(items.map((i) => i.skill), ['pv.compare', 'time.read', 'money.count', 'pv.compare', 'time.read', 'money.count', 'pv.compare', 'time.read', 'money.count'])
  assert.deepEqual(items.map((i) => i.level), [2, 3, 2, 2, 3, 2, 2, 3, 2])
})

test('unknown skills are left out; with none left the set is empty', () => {
  const { ready, unknown } = lessonEntries({ skills: ['pv.read', 'calculus.limits', { skill: 'pv.read', level: 9 }], level: 1 })
  assert.deepEqual(ready, [{ skill: 'pv.read', level: 1 }])
  assert.equal(unknown.length, 2)
  assert.deepEqual(buildSkillSet({ skill: 'calculus.limits', level: 1 }), [])
  assert.deepEqual(buildSkillSet({}), [])
  assert.deepEqual(buildSkillSet(null), [])
  assert.equal(buildSkillSet({ skills: ['pv.read', 'nope'], level: 1, questions: 4 }).length, 4)
})

test('question count defaults and caps', () => {
  assert.equal(questionCount({}), DEFAULT_QUESTIONS)
  assert.equal(questionCount({ questions: 'lots' }), DEFAULT_QUESTIONS)
  assert.equal(questionCount({ questions: 500 }), 30)
  assert.equal(questionCount({ questions: 6 }), 6)
})

test('validateLesson catches broken content', () => {
  assert.deepEqual(validateLesson({ type: 'skill_practice', title: 'Add', skill: 'add2.regroup', level: 2, questions: 10 }), [])
  assert.deepEqual(validateLesson({ type: 'skill_practice', title: 'Mix', skills: ['pv.read', { skill: 'time.read', level: 4 }], level: 1 }), [])
  assert.ok(validateLesson({ type: 'skill_practice', title: 'X', skill: 'nope', level: 1 }).length)
  assert.ok(validateLesson({ type: 'skill_practice', title: 'X', skill: 'pv.read', level: 5 }).length)
  assert.ok(validateLesson({ type: 'skill_practice', skill: 'pv.read', level: 1 }).length)
  assert.ok(validateLesson({ type: 'math_practice', title: 'X', skill: 'pv.read' }).length)
  assert.ok(validateLesson({ type: 'skill_practice', title: 'X', skill: 'pv.read', skills: ['pv.read'] }).length)
  assert.ok(validateLesson({ type: 'skill_practice', title: 'X', skill: 'pv.read', questions: 0 }).length)
})

test('all right first time: every item once, all first-try', () => {
  const items = buildSkillSet({ skill: 'pv.read', level: 2, questions: 5 }, 0)
  const s = createSkillSession(items)
  assert.equal(s.total, 5)
  while (!s.done) assert.equal(s.answer(right(s.current)).correct, true)
  assert.equal(s.answered, 5)
  const sum = s.summary()
  assert.equal(sum.firstTry, 5)
  assert.deepEqual(sum.bySkill, { 'pv.read': { total: 5, firstTry: 5, misses: 0 } })
  assert.equal(s.answer('1'), null)
})

test('a miss comes back once at the end; right on return is not first-try', () => {
  const items = buildSkillSet({ skill: 'add2.regroup', level: 1, questions: 3 }, 0)
  const s = createSkillSession(items)
  const first = s.current
  const out = s.answer(wrong(first))
  assert.deepEqual([out.correct, out.willReturn], [false, true])
  assert.equal(s.answered, 0)
  assert.equal(s.answer(right(s.current)).correct, true)
  assert.equal(s.answer(right(s.current)).correct, true)
  assert.equal(s.current, first)
  assert.equal(s.returning, true)
  assert.equal(s.answer(right(first)).correct, true)
  assert.ok(s.done)
  const sum = s.summary()
  assert.equal(sum.firstTry, 2)
  assert.equal(sum.results.find((r) => r.id === first.id).misses, 1)
  assert.equal(sum.results.find((r) => r.id === first.id).correct, true)
})

test('a second miss on the returned item ends it: no loop', () => {
  const items = buildSkillSet({ skill: 'time.read', level: 3, questions: 2 }, 0)
  const s = createSkillSession(items)
  const a = s.current
  s.answer(wrong(a))
  s.answer(right(s.current))
  assert.equal(s.current, a)
  const out = s.answer(wrong(a))
  assert.deepEqual([out.correct, out.willReturn], [false, false])
  assert.ok(s.done)
  assert.equal(s.answered, 2)
  const r = s.summary().results.find((x) => x.id === a.id)
  assert.deepEqual([r.firstTry, r.correct, r.misses], [false, false, 2])
})

test('every answer type round-trips through a session', () => {
  const content = { skills: ['pv.compare', 'pv.order', 'time.read', 'money.count', 'frac.name', 'add2.regroup'], level: 3, questions: 12 }
  const s = createSkillSession(buildSkillSet(content, 2))
  const types = new Set()
  let n = 0
  while (!s.done) {
    const item = s.current
    types.add(item.answerType)
    // Miss every third question, then get it right when it returns.
    const r = n++ % 3 === 0 && !s.returning ? s.answer(wrong(item)) : s.answer(right(item))
    assert.ok(r)
  }
  assert.ok(types.size >= 5, [...types].join())
  const sum = s.summary()
  assert.equal(sum.total, 12)
  assert.equal(sum.firstTry, 8)
  assert.equal(Object.values(sum.bySkill).reduce((t, b) => t + b.total, 0), 12)
})
