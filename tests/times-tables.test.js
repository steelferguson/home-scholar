// When Times Tables is suggested, and what the one tap changes
// (src/lib/timesTables.js, the Needs you list, the plan editor).
import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PLAN, canPay, slotProblem } from '../src/lib/dailyPlan.js'
import { READY_SKILLS, hasTimesTables, swapInTimesTables, timesTablesReady } from '../src/lib/timesTables.js'
import { factSkillResults } from '../src/lib/skills.js'
import { needsYou } from '../src/components/family/shell/needs.js'

const rows = state => READY_SKILLS.map(skill_id => ({ skill_id, state }))

test('ready once adding and taking away to 20 are mastered', () => {
  assert.equal(timesTablesReady(rows('mastered')), true)
  assert.equal(timesTablesReady(rows('mastered').slice(1)), false)
  assert.equal(timesTablesReady([...rows('mastered').slice(1), { skill_id: READY_SKILLS[0], state: 'practicing' }]), false)
  assert.equal(timesTablesReady(Object.fromEntries(rows('mastered').map(r => [r.skill_id, r]))), true)
  assert.equal(timesTablesReady(null), false)
  // The daily sets are what reports them.
  const summary = { results: { '3+4': { correct: true }, '8+5': { correct: true }, '7-4': { correct: true }, '13-5': { correct: true } } }
  assert.deepEqual(factSkillResults({ operation: 'mixed' }, summary).map(r => r.skill).sort(), READY_SKILLS.slice().sort())
})

test('the swap: one Math Facts set becomes the next Times Tables lesson, still paid', () => {
  const next = swapInTimesTables(DEFAULT_PLAN)
  assert.equal(next.length, DEFAULT_PLAN.length)
  const changed = next.map((s, i) => i).filter(i => next[i] !== DEFAULT_PLAN[i])
  assert.deepEqual(changed, [4], 'the last of the four sets')
  assert.deepEqual(next[4], { kind: 'next_lesson', config: { course: 'times-tables' }, paid: true, label: 'Times Tables' })
  assert.equal(slotProblem(next[4]), null); assert.equal(canPay(next[4]), true)
  assert.equal(next.filter(s => s.paid).length, 4, 'the day still holds four paid sets')
  assert.equal(hasTimesTables(DEFAULT_PLAN), false); assert.equal(hasTimesTables(next), true)
  assert.equal(swapInTimesTables(next), null, 'only once')
  assert.equal(swapInTimesTables([{ kind: 'offline', config: { title: 'x' } }]), null)
  assert.equal(swapInTimesTables([{ kind: 'next_lesson', config: { course: 'math-facts' }, paid: false }])[0].paid, false)
})

test('Needs you suggests it, and stops once it is in the plan', () => {
  const child = { id: 'rush', name: 'Rush' }
  const ask = more => needsYou({ today: '2027-02-03', children: [{ child, planned: true, facts: rows('mastered'), template: DEFAULT_PLAN, ...more }] })
  assert.deepEqual(ask().map(i => [i.id, i.section, i.hash, i.childId, i.title]), [['times-rush', 'plan', '#times-tables', 'rush', 'Rush is ready for times tables']])
  assert.deepEqual(ask({ template: swapInTimesTables(DEFAULT_PLAN) }), [])
  assert.deepEqual(ask({ facts: rows('practicing') }), [])
  assert.deepEqual(ask({ facts: null }), []); assert.deepEqual(ask({ template: null }), []); assert.deepEqual(ask({ planned: false }), [])
})
