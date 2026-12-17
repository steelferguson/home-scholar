import test from 'node:test'
import assert from 'node:assert/strict'
import {
  tokenize, fixIndexes, tapFix, isRightFix, fixedSentence, isRightBin, splitBlank, fillBlank,
  isRightChoice, isRightSentenceCall, validateGrammarQuestion, promptFor,
} from '../src/lib/grammar.js'

const fix = {
  type: 'fix-sentence', skill: 'gram.capitals',
  sentence: 'my dog ran to the park',
  fixes: [
    { word: 'my', fix: 'My', choices: ['My', 'MY'] },
    { word: 'park', fix: 'park.', choices: ['park.', 'park,'] },
  ],
}

test('tokenize splits on spaces and keeps punctuation with its word', () => {
  assert.deepEqual(tokenize(' We ran,  fast. '), ['We', 'ran,', 'fast.'])
})

test('fix-sentence: taps find the wrong words, once each', () => {
  assert.deepEqual(fixIndexes(fix), [0, 5])
  assert.equal(tapFix(fix, 0), 0)
  assert.equal(tapFix(fix, 5), 1)
  assert.equal(tapFix(fix, 2), -1)
  assert.equal(tapFix(fix, 0, [0]), -1, 'a fixed word is not a mistake any more')
  assert.ok(isRightFix(fix, 0, 'My'))
  assert.ok(!isRightFix(fix, 0, 'MY'))
  assert.equal(fixedSentence(fix), 'My dog ran to the park.')
  assert.equal(fixedSentence(fix, [0]), 'My dog ran to the park')
})

test('fix-sentence: `at` picks one of two equal words', () => {
  const q = { ...fix, sentence: 'The cat and the dog is here.', fixes: [{ word: 'is', fix: 'are', choices: ['are', 'am'] }] }
  assert.deepEqual(fixIndexes(q), [5])
  const twice = { type: 'fix-sentence', skill: 'gram.capitals', sentence: 'i think i can.', fixes: [{ word: 'i', at: 2, fix: 'I', choices: ['I', 'i.'] }, { word: 'i', at: 0, fix: 'I', choices: ['I', 'Ii'] }] }
  assert.deepEqual(fixIndexes(twice), [2, 0])
  assert.equal(fixedSentence(twice), 'I think I can.')
  assert.deepEqual(validateGrammarQuestion(twice), [])
  assert.equal(fixIndexes({ ...twice, fixes: [{ word: 'i', fix: 'I', choices: ['I', 'X'] }] })[0], -1, 'ambiguous without at')
})

test('sort-words, choose-word, sentence-or-not checks', () => {
  const sort = { bins: ['noun', 'verb'], items: [{ word: 'dog', bin: 'noun' }, { word: 'run', bin: 'verb' }] }
  assert.ok(isRightBin(sort, 'dog', 'noun'))
  assert.ok(!isRightBin(sort, 'dog', 'verb'))
  const choose = { sentence: 'The dogs ___ loudly.', choices: ['bark', 'barks'], answer: 0 }
  assert.deepEqual(splitBlank(choose.sentence), ['The dogs ', ' loudly.'])
  assert.equal(fillBlank(choose, 0), 'The dogs bark loudly.')
  assert.ok(isRightChoice(choose, 0))
  assert.ok(!isRightChoice(choose, 1))
  assert.ok(isRightSentenceCall({ answer: false }, false))
  assert.ok(!isRightSentenceCall({ answer: false }, true))
  assert.equal(promptFor({ type: 'choose-word' }), 'Pick the word that fits.')
  assert.equal(promptFor({ type: 'choose-word', prompt: 'Which one?' }), 'Which one?')
})

test('validator accepts good questions of every type', () => {
  assert.deepEqual(validateGrammarQuestion(fix), [])
  assert.deepEqual(validateGrammarQuestion({ type: 'sort-words', skill: 'gram.nouns', bins: ['noun', 'verb'], items: [{ word: 'dog', bin: 'noun' }, { word: 'cat', bin: 'noun' }, { word: 'run', bin: 'verb' }, { word: 'jump', bin: 'verb' }] }), [])
  assert.deepEqual(validateGrammarQuestion({ type: 'choose-word', skill: 'gram.agreement', sentence: 'The dogs ___ loudly.', choices: ['bark', 'barks'], answer: 0 }), [])
  assert.deepEqual(validateGrammarQuestion({ type: 'sentence-or-not', skill: 'gram.sentences', text: 'Ran fast.', answer: false, why: 'It does not say who ran.' }), [])
  assert.deepEqual(validateGrammarQuestion({ type: 'word-order', skill: 'gram.sentences', words: ['The', 'cat', 'naps.'] }), [])
})

test('validator rejects ambiguous or broken questions', () => {
  const has = (q, pattern) => assert.ok(validateGrammarQuestion(q).some(e => pattern.test(e)), JSON.stringify(validateGrammarQuestion(q)))
  has({ ...fix, fixes: [{ word: 'cat', fix: 'Cat', choices: ['Cat', 'CAT'] }] }, /not exactly one word/)
  has({ ...fix, fixes: [{ word: 'my', fix: 'My', choices: ['Mine', 'MY'] }] }, /must be one of the choices/)
  has({ ...fix, fixes: [{ word: 'my', fix: 'My', choices: ['My', 'my'] }] }, /wrong word cannot be a choice/)
  has({ ...fix, fixes: [fix.fixes[0]] }, /end with/)
  has({ type: 'sort-words', skill: 'gram.nouns', bins: ['noun', 'verb'], items: [{ word: 'dog', bin: 'noun' }, { word: 'run', bin: 'verb' }, { word: 'big', bin: 'adjective' }, { word: 'cat', bin: 'noun' }] }, /unknown bin/)
  has({ type: 'sort-words', skill: 'gram.nouns', bins: ['noun', 'verb'], items: [{ word: 'dog', bin: 'noun' }, { word: 'dog', bin: 'verb' }, { word: 'run', bin: 'verb' }, { word: 'cat', bin: 'noun' }] }, /duplicate words/)
  has({ type: 'choose-word', skill: 'gram.x', sentence: 'The dogs bark.', choices: ['a', 'b'], answer: 0 }, /exactly one ___/)
  has({ type: 'choose-word', skill: 'gram.x', sentence: 'The dogs ___.', choices: ['a', 'a'], answer: 0 }, /duplicate choices/)
  has({ type: 'choose-word', skill: 'gram.x', sentence: 'The dogs ___.', choices: ['a', 'b'], answer: 2 }, /out of range/)
  has({ type: 'sentence-or-not', skill: 'gram.x', text: 'Ran.', answer: 'no', why: 'x' }, /true or false/)
  has({ type: 'choose-word', skill: 'spanish', sentence: 'A ___.', choices: ['a', 'b'], answer: 0 }, /gram\./)
  has({ type: 'sentence-or-not', skill: 'gram.x', text: 'A \u2014 b.', answer: true, why: 'x' }, /em dash/)
  has({ type: 'mystery' }, /unknown type/)
})
