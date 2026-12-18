import test from 'node:test'
import assert from 'node:assert/strict'
import * as pf from '../src/components/visual/widgets/kids/reading/proofFinder.js'
import * as ck from '../src/components/visual/widgets/kids/reading/clueAndKnow.js'
import { READING_LOGIC } from '../src/components/visual/widgets/kids/reading/logic.js'
import { KID_WIDGET_LOGIC, isGated, checkGoal, validateWidget } from '../src/components/visual/widgets/kids/goals.js'

const sentences = ['Mia went to the lake.', 'She found a shell under the dock.', 'It was pink.']
const find = { sentences, questions: [{ ask: 'Where did Mia find the shell?', proof: 1, answer: 'Under the dock.' }, { ask: 'What color was it?', proof: [2] }] }
const sort = { sentences, mode: 'sort', statements: [
  { text: 'The shell was pink.', inText: true, proof: 2 },
  { text: 'Mia kept the shell in her room.', inText: false, why: 'The text never says where she kept it.' },
] }

test('reading widgets are registered in the goal table', () => {
  for (const [id, logic] of Object.entries(READING_LOGIC)) assert.equal(KID_WIDGET_LOGIC[id], logic, id)
  assert.deepEqual(Object.keys(READING_LOGIC).sort(), ['clue-and-know', 'proof-finder'])
})

test('proof finder (find): only the proof sentence answers; misses reveal, never lock', () => {
  let s = pf.initProof(find)
  assert.equal(s.n, 2)
  s = pf.tapSentence(s, 0, find)
  assert.equal(s.at, 0)
  assert.equal(s.misses, 1)
  assert.equal(pf.revealing(s), false)
  s = pf.tapSentence(s, 2, find)
  assert.equal(pf.revealing(s), true, 'two misses point at the proof')
  s = pf.tapSentence(s, 1, find)
  assert.equal(s.at, 1)
  assert.equal(s.misses, 0)
  assert.deepEqual(s.found, [1])
  assert.equal(pf.goalMet({ type: 'count', value: 1 }, s), true)
  assert.equal(pf.goalMet({ type: 'done' }, s), false)
  s = pf.tapSentence(s, 2, find)
  assert.equal(pf.allDone(s), true)
  assert.equal(pf.goalMet({ type: 'done' }, s), true)
  assert.equal(pf.tapSentence(s, 1, find), s, 'nothing happens once done')
  assert.equal(pf.sortStatement(pf.initProof(find), 'in', find).finished, 0, 'sorting does nothing in find mode')
})

test('proof finder (sort): in the text needs the in bin, made up needs the out bin', () => {
  let s = pf.initProof(sort)
  s = pf.sortStatement(s, 'out', sort)
  assert.equal(s.misses, 1)
  assert.equal(s.at, 0)
  s = pf.sortStatement(s, 'in', sort)
  assert.equal(s.at, 1)
  assert.deepEqual(s.found, [2], 'the proof of an in-text statement lights up')
  assert.equal(pf.sortStatement(s, 'maybe', sort), s)
  s = pf.sortStatement(s, 'in', sort)
  assert.equal(s.last.ok, false)
  s = pf.sortStatement(s, 'out', sort)
  assert.equal(pf.goalMet({ type: 'done' }, s), true)
  assert.equal(pf.tapSentence(pf.initProof(sort), 2, sort).finished, 0, 'tapping does nothing in sort mode')
})

test('proof finder validate', () => {
  assert.deepEqual(pf.validate(find), [])
  assert.deepEqual(pf.validate(sort), [])
  assert.ok(pf.validate({ ...find, sentences: ['one'] }).length)
  assert.ok(pf.validate({ ...find, questions: [{ ask: 'x', proof: 5 }] }).length)
  assert.ok(pf.validate({ ...find, questions: [{ ask: 'x', proof: [1, 'a'] }] }).length)
  assert.ok(pf.validate({ ...find, mode: 'guess' }).length)
  assert.ok(pf.validate({ ...sort, statements: [{ text: 'a', inText: true, proof: 0 }, { text: 'b', inText: true, proof: 1 }] }).length, 'needs both kinds')
  assert.ok(pf.validate({ ...sort, statements: [{ text: 'a', inText: true }, { text: 'b', inText: false }] }).length, 'in-text needs proof')
  assert.ok(pf.validate({ ...sort, statements: [{ text: 'a', inText: true, proof: 0 }, { text: 'b', inText: false, proof: 1 }] }).length, 'made up has no proof')
})

const clues = {
  sentences: ['Leo yawned at the table.', 'His eyes kept closing.', 'It was dark outside.'],
  puzzles: [
    { ask: 'How does Leo feel?', clue: [0, 1],
      know: { choices: ['People yawn when they are sleepy.', 'Tables are made of wood.'], answer: 0 },
      so: { choices: ['Leo is sleepy.', 'Leo is mad at his sister.', 'Leo is hungry.'], answer: 0 }, madeUp: [1] },
    { ask: 'When is it?', clue: 2, so: { choices: ['Morning', 'Night'], answer: 1 } },
  ],
}

test('clue and know: clue, then know, then so; made-up guesses are flagged', () => {
  let s = ck.initClues(clues)
  assert.equal(s.stage, 'clue')
  assert.equal(ck.pickSo(s, 0, clues), s, 'stages go in order')
  s = ck.tapClue(s, 2, clues)
  assert.equal(s.misses, 1)
  s = ck.tapClue(s, 1, clues)
  assert.equal(s.stage, 'know')
  assert.equal(s.clue, 1)
  assert.equal(s.misses, 0)
  s = ck.pickKnow(s, 1, clues)
  assert.equal(s.stage, 'know')
  s = ck.pickKnow(s, 1, clues)
  assert.equal(ck.revealing(s), true)
  s = ck.pickKnow(s, 0, clues)
  assert.equal(s.stage, 'so')
  s = ck.pickSo(s, 1, clues)
  assert.equal(s.last.madeUp, true)
  s = ck.pickSo(s, 2, clues)
  assert.equal(s.last.madeUp, false)
  s = ck.pickSo(s, 0, clues)
  assert.equal(s.finished, 1)
  assert.equal(s.stage, 'clue')
  assert.equal(ck.goalMet({ type: 'count', value: 1 }, s), true)
  s = ck.tapClue(s, 2, clues)
  assert.equal(s.stage, 'so', 'no know stage when the puzzle has none')
  s = ck.pickSo(s, 1, clues)
  assert.equal(ck.goalMet({ type: 'done' }, s), true)
  assert.equal(ck.tapClue(s, 0, clues), s)
})

test('clue and know validate', () => {
  assert.deepEqual(ck.validate(clues), [])
  assert.ok(ck.validate({ ...clues, puzzles: [] }).length)
  assert.ok(ck.validate({ ...clues, puzzles: [{ ...clues.puzzles[0], madeUp: [0] }] }).length, 'the answer cannot be made up')
  assert.ok(ck.validate({ ...clues, puzzles: [{ ...clues.puzzles[0], clue: 9 }] }).length)
  assert.ok(ck.validate({ ...clues, puzzles: [{ ...clues.puzzles[0], so: { choices: ['a', 'a'], answer: 0 } }] }).length)
  assert.ok(ck.validate({ ...clues, puzzles: [{ ...clues.puzzles[1], know: { choices: ['a'], answer: 0 } }] }).length)
})

test('goals: known goals gate the step, empty states never pass, unknown goals never lock', () => {
  for (const widget of ['proof-finder', 'clue-and-know']) {
    assert.equal(isGated({ type: 'widget', widget, goal: { type: 'done' } }), true)
    assert.equal(isGated({ type: 'widget', widget, goal: { type: 'someday' } }), false)
    assert.equal(checkGoal(widget, { type: 'done' }, {}), false)
    assert.equal(checkGoal(widget, { type: 'done' }, { finished: 0, n: 0 }), false)
  }
  assert.deepEqual(validateWidget('proof-finder', find), [])
})
