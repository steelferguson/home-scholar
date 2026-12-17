import test from 'node:test'
import assert from 'node:assert/strict'
import { passageWords, scoreCheck, scoreTaps, toggleMiss, describeScore, trend, BENCHMARK } from '../src/lib/fluency.js'

const passage = [{ id: 'p1', text: 'Saturday was Mom\'s birthday. Sam woke up early.' }, { id: 'p2', text: '"Yum!" said Dad \u2013 then he laughed.' }]

test('passage words keep punctuation and skip bare symbols', () => {
  const words = passageWords(passage)
  assert.deepEqual(words.map(w => w.text), ['Saturday', 'was', 'Mom\'s', 'birthday.', 'Sam', 'woke', 'up', 'early.', '"Yum!"', 'said', 'Dad', 'then', 'he', 'laughed.'])
  assert.equal(words[8].paragraph, 1)
  assert.deepEqual(passageWords(null), [])
})

test('score: words correct per minute and accuracy', () => {
  assert.deepEqual(scoreCheck({ wordsRead: 95, errors: 5, seconds: 60 }), { wordsRead: 95, errors: 5, seconds: 60, wordsCorrect: 90, wcpm: 90, accuracy: 95 })
  // Finished early: 120 words in 50 seconds, 2 errors.
  assert.equal(scoreCheck({ wordsRead: 120, errors: 2, seconds: 50 }).wcpm, 142)
  assert.equal(scoreCheck({ wordsRead: 3, errors: 1, seconds: 60 }).accuracy, 67)
  assert.equal(scoreCheck({ wordsRead: 10, errors: 50 }).errors, 10, 'errors capped at words read')
  assert.equal(scoreCheck({ wordsRead: 0, errors: 0 }).accuracy, 0)
})

test('score from taps: misses after the last word do not count', () => {
  const words = passageWords(passage)
  let misses = toggleMiss(new Set(), 2)
  misses = toggleMiss(misses, 12)
  misses = toggleMiss(misses, 5)
  misses = toggleMiss(misses, 5)
  assert.deepEqual([...misses].sort(), [12, 2])
  const s = scoreTaps({ words, misses, last: 9, seconds: 60 })
  assert.deepEqual([s.wordsRead, s.errors, s.wcpm], [10, 1, 9])
  assert.equal(scoreTaps({ words, misses, last: null, seconds: 30 }).wordsRead, 14)
})

test('describe and trend', () => {
  assert.match(describeScore({ wcpm: BENCHMARK.low, accuracy: 97 }), /^At or above/)
  assert.match(describeScore({ wcpm: 50, accuracy: 85 }), /^Building toward/)
  assert.doesNotMatch(describeScore({ wcpm: 50, accuracy: 85 }), /\u2014/)
  const rows = [{ school_day: '2026-12-10', wcpm: 70 }, { school_day: '2026-12-01', wcpm: 60 }, { school_day: '2026-12-17', wcpm: 75 }]
  assert.deepEqual(trend(rows).map(r => r.wcpm), [60, 70, 75])
  assert.deepEqual(trend(rows, 2).map(r => r.wcpm), [70, 75])
})
