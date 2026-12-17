import test from 'node:test'
import assert from 'node:assert/strict'
import {
  splitSentences, sentenceMap, sentenceText, countWords, passageWordCount, readingLockMs,
  checkAnswer, evidenceParagraph, evidenceSentence, sequenceOrder, createReadingSession,
  summarize, starsFor, glossarySegments, validatePassage, isSupported,
} from '../src/lib/reading.js'

const passage = [
  { id: 'p1', text: 'Mia has a dog named Pickles. Pickles loves socks! Does he eat them? No, he hides them.' },
  { id: 'p2', text: 'One day Mr. Lopez lost a sock. Mia looked under the porch. There were twelve socks.' },
]

const goodContent = () => ({
  type: 'reading_passage', schema_version: 1, title: 'Pickles', genre: 'realistic', lexile_estimate: 450,
  passage: [
    ...passage,
    { id: 'p3', text: 'Everyone laughed, even Mr. Lopez. He said Pickles could keep one sock as a prize. Pickles wagged his tail so hard that his whole body wiggled. Mia gave the other socks back to their owners. Then she bought Pickles a squeaky toy shaped like a sock. He hid that under the porch too, of course. Now the neighbors check the porch first whenever something goes missing. They usually find it there, along with a very proud dog. Mia thinks Pickles is the best detective on the whole street, even though he is really the thief.' },
  ],
  glossary: { porch: 'a covered floor outside a door', detective: 'a person who solves mysteries' },
  questions: [
    { id: 'q1', type: 'choice', skill: 'comp.key_details', prompt: 'What does Pickles love?', choices: ['bones', 'socks', 'balls'], answer: 1, evidence: 'p1.s2' },
    { id: 'q2', type: 'find_evidence', skill: 'comp.inference', prompt: 'Tap the sentence that shows where the socks were.', answer: 'p2.s2' },
    { id: 'q3', type: 'in_text', skill: 'comp.evidence', statement: 'Pickles eats socks.', answer: 'no', evidence: 'p1.s4' },
    { id: 'q4', type: 'sequence', skill: 'comp.retell', prompt: 'Put these in order.', items: ['Mr. Lopez lost a sock.', 'Mia looked under the porch.', 'Mia found twelve socks.'] },
    { id: 'q5', type: 'vocab_context', skill: 'vocab.context', prompt: 'What is a porch?', word: 'porch', choices: ['a roof', 'a covered floor outside a door', 'a garden'], answer: 1, evidence: 'p2' },
    { id: 'q6', type: 'short_response', skill: 'lit.theme', prompt: 'Would you like a dog like Pickles? Why?' },
  ],
})

test('splitSentences splits on end marks, keeps abbreviations and quotes', () => {
  assert.deepEqual(splitSentences('Hi there. Mr. Lopez waved! "Is it hot?" she asked. Yes'), ['Hi there.', 'Mr. Lopez waved!', '"Is it hot?" she asked.', 'Yes'])
  assert.deepEqual(splitSentences('Wait... what? Okay. Wow!! Yes.'), ['Wait... what?', 'Okay.', 'Wow!!', 'Yes.'])
  assert.deepEqual(splitSentences(''), [])
  assert.deepEqual(splitSentences('The cat sat on the mats. Next line.'), ['The cat sat on the mats.', 'Next line.'])
})

test('sentenceMap addresses sentences as pN.sM', () => {
  const map = sentenceMap(passage)
  assert.deepEqual(map[0].sentences.map(s => s.id), ['p1.s1', 'p1.s2', 'p1.s3', 'p1.s4'])
  assert.equal(map[1].sentences[0].text, 'One day Mr. Lopez lost a sock.')
  assert.equal(sentenceText(passage, 'p2.s3'), 'There were twelve socks.')
  assert.equal(sentenceText(passage, 'p9.s1'), null)
  const poem = sentenceMap([{ id: 'p1', text: 'The yard was white.\nIt almost never snows,\nbut it snowed last night. Hooray!' }])[0].sentences
  assert.deepEqual(poem.map(s => [s.text, s.breakAfter]), [['The yard was white.', true], ['It almost never snows,\nbut it snowed last night.', false], ['Hooray!', false]])
})

test('word counts and reading lock', () => {
  assert.equal(countWords("Pickles's sock isn't red-and-blue."), 4)
  assert.equal(passageWordCount(passage), 33)
  assert.equal(readingLockMs(0), 5000)
  assert.equal(readingLockMs(150), 15000)
  assert.equal(readingLockMs(600), 20000)
})

test('checkAnswer for each graded type', () => {
  const q = goodContent().questions
  assert.equal(checkAnswer(q[0], 1), true)
  assert.equal(checkAnswer(q[0], 0), false)
  assert.equal(checkAnswer(q[0], '1'), false)
  assert.equal(checkAnswer(q[1], 'p2.s2'), true)
  assert.equal(checkAnswer({ ...q[1], answer: ['p2.s2', 'p2.s3'] }, 'p2.s3'), true)
  assert.equal(checkAnswer(q[1], 'p2.s1'), false)
  assert.equal(checkAnswer(q[2], 'no'), true)
  assert.equal(checkAnswer(q[2], 'not_said'), false)
  assert.equal(checkAnswer(q[3], [0, 1, 2]), true)
  assert.equal(checkAnswer(q[3], [1, 0, 2]), false)
  assert.equal(checkAnswer(q[3], [0, 1]), false)
  assert.equal(checkAnswer(q[4], 1), true)
  assert.equal(checkAnswer({ type: 'mystery' }, 1), false)
})

test('evidence paragraph and sentence', () => {
  const q = goodContent().questions
  assert.equal(evidenceParagraph(q[0]), 'p1')
  assert.equal(evidenceSentence(q[0]), 'p1.s2')
  assert.equal(evidenceParagraph(q[1]), 'p2')
  assert.equal(evidenceSentence(q[1]), 'p2.s2')
  assert.equal(evidenceParagraph(q[4]), 'p2')
  assert.equal(evidenceSentence(q[4]), null)
  assert.equal(evidenceParagraph(q[5]), null)
})

test('sequenceOrder is stable, a permutation, and never already solved', () => {
  for (let n = 2; n <= 5; n++) for (let k = 0; k < 30; k++) {
    const question = { id: `s${n}-${k}`, items: Array.from({ length: n }, (_, i) => `item ${i}`) }
    const order = sequenceOrder(question)
    assert.deepEqual([...order].sort(), Array.from({ length: n }, (_, i) => i))
    assert.notDeepEqual(order, Array.from({ length: n }, (_, i) => i))
    assert.deepEqual(sequenceOrder(question), order)
  }
})

test('session: first try, one retry, then reveal; short response never graded', () => {
  const s = createReadingSession(goodContent().questions)
  assert.equal(s.total, 6)
  assert.deepEqual(s.answer(1), { outcome: 'correct', correct: true })
  s.next()
  assert.equal(s.answer('p2.s1').outcome, 'retry')
  s.next() // cannot move on before a right answer or the reveal
  assert.equal(s.index, 1)
  assert.equal(s.answer('p2.s2').outcome, 'correct')
  s.next()
  assert.equal(s.answer('yes').outcome, 'retry')
  assert.equal(s.answer('not_said').outcome, 'reveal')
  assert.equal(s.answer('no'), null) // already revealed
  s.next()
  assert.equal(s.answer([0, 1, 2]).outcome, 'correct'); s.next()
  assert.equal(s.answer(1).outcome, 'correct'); s.next()
  assert.equal(s.answer('  I would! He is funny.  ').outcome, 'saved'); s.next()
  assert.equal(s.done, true)
  const sum = s.summary()
  assert.equal(sum.total, 5)
  assert.equal(sum.firstTry, 3)
  assert.equal(sum.stars, 2)
  assert.deepEqual(sum.bySkill['comp.inference'], { total: 1, firstTry: 0 })
  assert.deepEqual(sum.bySkill['comp.key_details'], { total: 1, firstTry: 1 })
  assert.deepEqual(sum.responses, [{ id: 'q6', skill: 'lit.theme', response: 'I would! He is funny.' }])
  assert.equal(sum.results.find(r => r.id === 'q3').revealed, true)
  assert.equal(sum.results.find(r => r.id === 'q3').tries, 2)
})

test('session skips unknown question types and allows skipping a short response', () => {
  const s = createReadingSession([{ id: 'x', type: 'hologram' }, null, { id: 'w', type: 'short_response', prompt: 'Why?' }])
  assert.equal(s.total, 1)
  s.next()
  assert.equal(s.done, true)
  assert.deepEqual(s.summary().responses, [{ id: 'w', skill: null, response: '' }])
  assert.equal(s.summary().stars, 3)
  assert.equal(createReadingSession(undefined).done, true)
  assert.equal(isSupported({ type: 'choice' }), true)
  assert.equal(isSupported({ type: 'tap-picture' }), false)
})

test('stars', () => {
  assert.equal(starsFor(5, 5), 3)
  assert.equal(starsFor(3, 5), 2)
  assert.equal(starsFor(0, 5), 1)
  assert.equal(summarize([]).total, 0)
})

test('glossarySegments marks whole words, case-insensitive', () => {
  const segs = glossarySegments('The Porch and the porches. A porch!', { porch: 'x' })
  assert.deepEqual(segs.filter(s => s.word).map(s => s.text), ['Porch', 'porch'])
  assert.equal(segs.map(s => s.text).join(''), 'The Porch and the porches. A porch!')
  assert.deepEqual(glossarySegments('plain', {}), [{ text: 'plain' }])
})

test('validatePassage accepts good content', () => {
  assert.deepEqual(validatePassage(goodContent()), [])
})

test('validatePassage reports each kind of problem', () => {
  const has = (content, pattern, options) => assert.ok(validatePassage(content, options).some(p => pattern.test(p)), `expected ${pattern}: ${validatePassage(content, options).join(' | ')}`)
  const edit = fn => { const c = goodContent(); fn(c); return c }
  has(edit(c => { c.type = 'visual' }), /type must be/)
  has(edit(c => { c.schema_version = 2 }), /schema_version/)
  has(edit(c => { c.genre = 'scifi' }), /genre/)
  for (const genre of ['play', 'drama', 'persuasive', 'letter']) assert.deepEqual(validatePassage(edit(c => { c.genre = genre })), [], genre)
  has(edit(c => { c.title += ' \u2014 part 1' }), /em dash/)
  has(edit(c => { c.passage[1].id = 'p7' }), /must have id "p2"/)
  has(goodContent(), /words, outside 150 to 200/, { wordBand: [150, 200] })
  has(edit(c => { c.word_count = 20 }), /word_count says/)
  has(edit(c => { c.glossary.volcano = 'a hot mountain' }), /"volcano" is not in the passage/)
  has(edit(c => { c.glossary = { porch: 'x' } }), /glossary has 1 words/)
  has(edit(c => { c.questions[0].answer = 3 }), /out of range/)
  has(edit(c => { c.questions[0].evidence = 'p9' }), /evidence "p9"/)
  has(edit(c => { delete c.questions[0].evidence }), /needs evidence/)
  has(edit(c => { c.questions[1].answer = 'p2.s9' }), /"p2.s9" is not a sentence id/)
  has(edit(c => { c.questions[1].type = 'choice_v2' }), /unknown type/)
  has(edit(c => { c.questions[2].answer = 'maybe' }), /answer must be one of/)
  has(edit(c => { delete c.questions[2].evidence }), /needs evidence when the text does say it/)
  has(edit(c => { c.questions[3].items = ['a', 'a', 'b'] }), /distinct/)
  has(edit(c => { c.questions[4].word = 'kangaroo' }), /"kangaroo" is not in the passage/)
  has(edit(c => { c.questions[0].skill = 'Recall' }), /skill/)
  has(edit(c => { c.questions[1].id = 'q1' }), /repeated/)
  has(edit(c => { c.questions = c.questions.filter(q => q.type !== 'find_evidence') }), /find_evidence/)
  has(edit(c => { c.questions = c.questions.filter(q => q.type !== 'in_text') }), /in_text/)
  has(edit(c => { for (const q of c.questions) if (q.type !== 'short_response') q.skill = 'comp.key_details' }), /plain recall/)
  has(edit(c => { c.questions.push({ id: 'q7', type: 'choice', skill: 'comp.inference', prompt: 'Why?', choices: ['a', 'b'], answer: 1, evidence: 'p1' }, { id: 'q8', type: 'choice', skill: 'comp.inference', prompt: 'Who?', choices: ['a', 'b'], answer: 1, evidence: 'p1' }) }), /same position/)
  assert.deepEqual(validatePassage(null), ['content is not an object'])
})
