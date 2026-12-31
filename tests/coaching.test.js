import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cueForSkill, practiceIdeas } from '../src/lib/coaching.js'

const today = '2026-04-01'
const session = (day, correct, attempts = 5) => ({ day, correct, attempts })
const practice = (a, b) => ({
  state: 'practicing', sessions: [session('2026-03-31', a), session(today, b)],
  correct_count: 100, attempt_count: 100, profile_id: 'private', answers: 'private',
})
const skill = id => ({ id, name: id, sources: [{ course: 'math-practice', lesson_number: 4, role: 'practice' }] })
const map = { skills: ['facts.add.within10', 'facts.sub.within10', 'facts.strategy.doubles', 'frac.compare'].map(skill) }
const due = { state: 'mastered', next_review: today }

test('uses recent evidence instead of lifetime totals and keeps private details out of coaching', () => {
  const record = practice(2, 3)
  const before = structuredClone(record)
  assert.deepEqual(cueForSkill(map.skills[0], record, today), { skillId: 'facts.add.within10', approach: 'model' })
  assert.deepEqual(record, before)
  assert.equal(cueForSkill(map.skills[0], practice(4, 3), today).approach, 'practice')
  assert.equal(cueForSkill(map.skills[0], practice(5, 4), today).approach, 'explain')
  assert.equal(cueForSkill(map.skills[0], due, today).approach, 'recall')
  assert.equal(cueForSkill(map.skills[0], { ...practice(1, 1), state: 'mastered', next_review: '2026-04-02' }, today), null)
})

test('requires reliable results on separate days within the past week, or a valid due date', () => {
  for (const bad of [session('2026-03-25', 1), session(today, 1), session('2026-04-02', 2), session('2026-03-30', 9),
    session('2026-03-30', -1), session('2026-03-30', 1, 1.5), null]) {
    assert.equal(cueForSkill(map.skills[0], { state: 'learning', sessions: [bad, session(today, 1)] }, today), null)
  }
  assert.equal(cueForSkill(map.skills[0], { state: 'learning', sessions: [session('2026-03-31', 1, 1), session(today, 1, 1)] }, today), null)
  assert.equal(cueForSkill(map.skills[0], { ...due, next_review: '2026-02-30' }, today), null)
  assert.equal(cueForSkill(map.skills[0], null, today), null)
  assert.equal(cueForSkill({ ...map.skills[0], sources: [{ course: 'checkups', lesson_number: 1, role: 'practice' }] }, practice(2, 3), today), null)
})

test('ranks guided help and due reviews before challenges, with evidence and a limit', () => {
  const progress = {
    'facts.add.within10': practice(4, 5), 'facts.sub.within10': due,
    'facts.strategy.doubles': practice(4, 4), 'frac.compare': practice(1, 3),
    'unknown.other': practice(0, 0),
  }
  const picks = practiceIdeas(map, progress, today)
  assert.deepEqual(picks.map(p => p.approach), ['model', 'recall', 'practice'])
  assert.match(picks[0].reason, /4 of 10/)
  assert.match(picks[0].reason, /2 days/)
  assert.equal(JSON.stringify(picks).includes('private'), false)
  assert.deepEqual(practiceIdeas(map, null, today), [])
  assert.deepEqual(practiceIdeas(map, progress, today, s => s.id === 'facts.add.within10').map(p => p.approach), ['explain'])
})
