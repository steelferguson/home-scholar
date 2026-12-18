import test from 'node:test'
import assert from 'node:assert/strict'
import { validatePracticeQuestion, isRightPick, isRightCall, isNextInOrder, isPair, promptFor, cardKey, PRACTICE_TYPES } from '../src/lib/practice.js'
import { tallyFirstTries } from '../src/lib/skillResults.js'

const pick = { type: 'pick-one', skill: 'sci.matter.states', prompt: 'Which one flows?', choices: [{ emoji: '🧃', label: 'juice' }, { emoji: '🧱', label: 'brick' }], answer: 0, why: 'Liquids flow.' }
const call = { type: 'true-or-not', skill: 'soc.geo.directions', text: 'North is up on most maps.', answer: true, why: 'Yes.' }
const order = { type: 'put-in-order', skill: 'sci.life.life-cycles', prompt: 'In order.', items: [{ label: 'egg' }, { label: 'caterpillar' }, { label: 'butterfly' }], why: 'It grows.' }
const match = { type: 'match-up', skill: 'soc.civ.leaders', pairs: [{ left: { label: 'mayor' }, right: { label: 'city' } }, { left: { label: 'governor' }, right: { label: 'state' } }, { left: { label: 'president' }, right: { emoji: '🇺🇸' } }] }

test('valid questions pass', () => {
  for (const q of [pick, call, order, match]) assert.deepEqual(validatePracticeQuestion(q), [], q.type)
  assert.deepEqual(PRACTICE_TYPES, ['pick-one', 'true-or-not', 'put-in-order', 'match-up'])
})

test('the validator catches broken questions', () => {
  assert.ok(validatePracticeQuestion({ ...pick, answer: 2 }).includes('answer out of range'))
  assert.ok(validatePracticeQuestion({ ...pick, choices: [{ label: 'a' }] }).includes('needs 2 to 4 choices'))
  assert.ok(validatePracticeQuestion({ ...pick, choices: [{ label: 'Juice' }, { label: 'juice' }] }).includes('duplicate choices'))
  assert.ok(validatePracticeQuestion({ ...pick, skill: 'gram.nouns' }).includes('skill must be a sci.* or soc.* id'))
  assert.ok(validatePracticeQuestion({ ...pick, why: '' }).includes('needs a why'))
  assert.ok(validatePracticeQuestion({ ...pick, choices: [{ label: 'a' }, {}] }).some(e => e.startsWith('choice 1')))
  assert.ok(validatePracticeQuestion({ ...call, answer: 'yes' }).includes('answer must be true or false'))
  assert.ok(validatePracticeQuestion({ ...order, items: order.items.slice(0, 2) }).includes('needs 3 to 5 items'))
  assert.ok(validatePracticeQuestion({ ...match, pairs: [...match.pairs, { left: { label: 'mayor' }, right: { label: 'town' } }] }).includes('duplicate left cards'))
  assert.ok(validatePracticeQuestion({ ...call, text: 'A \u2014 B' }).includes('contains an em dash'))
  assert.ok(validatePracticeQuestion({ ...call, type: 'spin-the-wheel' }).includes('unknown type spin-the-wheel'))
})

test('answer checks', () => {
  assert.equal(isRightPick(pick, 0), true); assert.equal(isRightPick(pick, 1), false)
  assert.equal(isRightCall(call, true), true); assert.equal(isRightCall(call, false), false)
  assert.equal(isNextInOrder(0, 0), true); assert.equal(isNextInOrder(1, 2), false)
  assert.equal(isPair(2, 2), true); assert.equal(isPair(0, 1), false); assert.equal(isPair(null, null), false)
  assert.equal(promptFor(call), 'Is this true?'); assert.equal(promptFor(pick), 'Which one flows?')
  assert.notEqual(cardKey({ emoji: '🌕' }), cardKey({ emoji: '🌙' }))
})

test('a practice round reports one result per skill, first tries only', () => {
  const answers = [
    { skill: 'sci.matter.states', firstTry: true }, { skill: 'sci.matter.states', firstTry: false },
    { skill: 'sci.matter.properties', firstTry: true },
  ]
  assert.deepEqual(tallyFirstTries(answers), [
    { skill: 'sci.matter.states', correct: 1, attempts: 2 },
    { skill: 'sci.matter.properties', correct: 1, attempts: 1 },
  ])
})
