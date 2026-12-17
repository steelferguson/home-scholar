import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkSpelling, createStepSession, createTracker, statRows, wordWeight, pickWords, findWordInSentence,
  possibleResults, validateWordWork, playableActivities, abcSorted, scramble, normalizeWord, starsFor,
} from '../src/lib/wordWork.js'

// Deterministic rng for sampling tests.
function seeded(seed = 1) {
  let s = seed
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
}

test('spelling compare ignores case, spaces and curly apostrophes', () => {
  assert.equal(checkSpelling('  Rain ', 'rain').correct, true)
  assert.equal(checkSpelling('CAN\u2019T', "can't").correct, true)
  assert.equal(checkSpelling('rane', 'rain').correct, false)
})

test('spelling feedback marks only the letters that differ', () => {
  assert.deepEqual(checkSpelling('tran', 'train').wrong, [3]) // the missing i
  assert.deepEqual(checkSpelling('rane', 'rain').wrong.sort(), [2, 3])
  assert.deepEqual(checkSpelling('plai', 'play').wrong, [3])
  const extra = checkSpelling('trainn', 'train')
  assert.deepEqual(extra.wrong, [])
  assert.equal(extra.extra, true)
  assert.deepEqual(checkSpelling('', 'cat').wrong, [0, 1, 2])
})

test('a missed step returns once at the end, then moves on', () => {
  const session = createStepSession([{ key: 'a' }, { key: 'b' }, { key: 'c' }])
  assert.equal(session.answer(false).comesBack, true) // a
  assert.equal(session.current.key, 'b')
  session.answer(true) // b
  session.answer(true) // c
  assert.equal(session.current.key, 'a')
  assert.equal(session.returning, true)
  const again = session.answer(false) // a missed again: no third time
  assert.equal(again.comesBack, false)
  assert.equal(session.done, true)
  assert.equal(session.answered, 3)
  assert.deepEqual(session.results(), { a: { correct: false, misses: 2 }, b: { correct: true, misses: 0 }, c: { correct: true, misses: 0 } })
})

test('a returned step answered right still counts as not first try', () => {
  const session = createStepSession([{ key: 'a' }])
  session.answer(false)
  session.answer(true)
  assert.equal(session.done, true)
  assert.deepEqual(session.results().a, { correct: false, misses: 1 })
})

test('tracker summary: first try count, stars, spelling results keyed by word', () => {
  const t = createTracker()
  t.record('0:rain', { kind: 'spell', word: 'rain', correct: false })
  t.record('0:rain', { kind: 'spell', word: 'rain', correct: true })
  t.record('0:play', { kind: 'spell', word: 'play', correct: true })
  t.record('1:train', { kind: 'build', word: 'train', correct: true })
  const s = t.summary()
  assert.equal(s.total, 3)
  assert.equal(s.firstTry, 2)
  assert.equal(s.stars, 2)
  assert.deepEqual(s.spelling.results, { rain: { correct: false, misses: 1 }, play: { correct: true, misses: 0 } })
})

test('stars', () => {
  assert.equal(starsFor(10, 10), 3)
  assert.equal(starsFor(9, 10), 3)
  assert.equal(starsFor(6, 10), 2)
  assert.equal(starsFor(5, 10), 1)
  assert.equal(starsFor(0, 0), 3)
})

test('statRows adds to stored counts, like mathFacts.statRows', () => {
  const rows = statRows({ results: { rain: { correct: false, misses: 2 }, play: { correct: true, misses: 0 } } },
    { rain: { correct_count: 3, incorrect_count: 1 } })
  assert.deepEqual(rows, [
    { card_key: 'rain', correct_count: 3, incorrect_count: 3 },
    { card_key: 'play', correct_count: 1, incorrect_count: 0 },
  ])
  assert.deepEqual(statRows(undefined), [])
})

test('missed words are picked more often', () => {
  assert.equal(wordWeight(undefined), 1)
  assert.equal(wordWeight({ correct_count: 0, incorrect_count: 2 }), 7)
  const words = ['rain', 'wait', 'paint', 'train', 'play', 'stay', 'gray', 'today'].map(word => ({ word }))
  const stats = { rain: { correct_count: 0, incorrect_count: 4 } }
  const rng = seeded(7)
  let withRain = 0
  for (let i = 0; i < 400; i++) if (pickWords(words, stats, 3, rng).some(w => w.word === 'rain')) withRain++
  // Unweighted it would be 3/8 of 400 = 150.
  assert.ok(withRain > 300, `rain picked in ${withRain} of 400 sets`)
  const all = pickWords(words, {}, undefined, seeded(3))
  assert.equal(all.length, 8)
  assert.equal(new Set(all.map(w => w.word)).size, 8)
})

test('finds the word or an inflection in its sentence', () => {
  assert.equal(findWordInSentence('The rain fell all day.', 'rain').form, 'rain')
  assert.equal(findWordInSentence('We are training for the race.', 'train').form, 'training')
  assert.equal(findWordInSentence('She smiled at me.', 'smile').form, 'smiled')
  assert.equal(findWordInSentence('He hopped away.', 'hop').form, 'hopped')
  assert.equal(findWordInSentence('The puppies ran.', 'puppy').form, 'puppies')
  assert.equal(findWordInSentence("I can't reach it.", "can't").form, "can't")
  assert.equal(findWordInSentence('Rain is wet.', 'rain').before, '')
  assert.equal(findWordInSentence('The sun is hot.', 'rain'), null)
  assert.equal(findWordInSentence('The brain is smart.', 'rain'), null)
})

test('word part results allow drop-e, doubling and y to i', () => {
  assert.ok(possibleResults('happy', 'un-').has('unhappy'))
  assert.ok(possibleResults('make', '-ing').has('making'))
  assert.ok(possibleResults('hop', '-ing').has('hopping'))
  assert.ok(possibleResults('cry', '-ed').has('cried'))
  assert.ok(possibleResults('baby', '-s').has('babies'))
  assert.ok(possibleResults('box', '-es').has('boxes'))
  assert.ok(possibleResults('big', '-est').has('biggest'))
  assert.ok(possibleResults('play', '-ed').has('played'))
  assert.ok(!possibleResults('play', '-ed').has('plaied'))
})

test('abc order and scramble', () => {
  assert.deepEqual(abcSorted(['cat', 'Apple', 'bat']), ['Apple', 'bat', 'cat'])
  const list = ['a', 'b', 'c']
  for (let i = 0; i < 20; i++) assert.notDeepEqual(scramble(list, seeded(i)), list)
  assert.deepEqual(scramble(['x'], seeded(1)), ['x'])
  assert.equal(normalizeWord(' Don\u2019t '), "don't")
})

const good = {
  type: 'word_work', title: 'ai and ay', pattern: 'ai and ay',
  activities: [
    { kind: 'sort', skill: 'phon.vowel_team', bins: [{ id: 'ai', label: 'ai' }, { id: 'ay', label: 'ay' }],
      items: [{ word: 'rain', bin: 'ai' }, { word: 'play', bin: 'ay' }, { word: 'wait', bin: 'ai' }, { word: 'stay', bin: 'ay' }] },
    { kind: 'build', skill: 'phon.vowel_team', words: [{ word: 'train', tiles: ['tr', 'ai', 'n'], extra: ['ay'], clue: 'It runs on a track.' }] },
    { kind: 'word_parts', skill: 'phon.suffix', items: [{ base: 'play', part: '-ing', result: 'playing', result_choices: ['playing', 'plaing'], meaning_choices: ['doing play now', 'played before'], meaning_answer: 0 }] },
    { kind: 'match', skill: 'vocab.synonym', relation: 'synonym', pairs: [['big', 'large'], ['fast', 'quick'], ['glad', 'happy']] },
    { kind: 'abc_order', skill: 'vocab.abc_order', sets: [{ words: ['cat', 'ant', 'bee'], answer: ['ant', 'bee', 'cat'] }] },
    { kind: 'context', skill: 'vocab.context', items: [{ sentence: 'The dog will bark at the cat.', word: 'bark', choices: ['the sound a dog makes', 'the skin of a tree'], answer: 0 }] },
    { kind: 'spell', skill: 'spell.pattern', words: [{ word: 'rain', sentence: 'The rain fell all day.' }] },
  ],
}

test('validator accepts good content', () => {
  assert.deepEqual(validateWordWork(good), [])
  assert.equal(playableActivities(good).length, 7)
})

test('validator catches the mistakes content can make', () => {
  const bad = structuredClone(good)
  bad.activities[0].items[0].bin = 'ee'
  bad.activities[1].words[0].tiles = ['tr', 'ay', 'n']
  bad.activities[2].items[0].result = 'plaing'
  bad.activities[4].sets[0].answer = ['bee', 'ant', 'cat']
  bad.activities[5].items[0].answer = 5
  bad.activities[6].words[0].sentence = 'The sun is out.'
  bad.title = 'a \u2014 b'
  const errors = validateWordWork(bad).join('\n')
  for (const needle of ['bin "ee"', 'do not spell "train"', '"plaing" is not a way', 'ABC order', 'answer out of range', 'does not use it', 'em dash']) {
    assert.ok(errors.includes(needle), `expected an error about ${needle}\n${errors}`)
  }
})

test('unknown activity kinds are skipped by the player, flagged by the validator', () => {
  const newer = { ...good, activities: [{ kind: 'rhyme_time', words: [] }, ...good.activities, { kind: 'spell', words: [] }] }
  assert.equal(playableActivities(newer).length, 7)
  assert.ok(validateWordWork(newer).some(e => e.includes('unknown kind')))
  assert.deepEqual(playableActivities({}), [])
})
