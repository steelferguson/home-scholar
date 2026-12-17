import test from 'node:test'
import assert from 'node:assert/strict'
import {
  keyFor, fingerFor, createTypingState, pressKey, expectedChar, isDone, accuracy, wordsPerMinute, typingSummary, charsAllowed, normalizeKey, ROWS, KEY_FINGER,
} from '../src/lib/typing.js'

const typeAll = (state, text, t0 = 0, step = 100) => {
  let s = state, t = t0
  for (const ch of text) { s = pressKey(s, ch, t).state; t += step }
  return s
}

test('every key on the drawn keyboard has a finger, home keys on the right fingers', () => {
  assert.equal(ROWS.flat().length, 30)
  assert.equal(fingerFor('f'), 'li')
  assert.equal(fingerFor('j'), 'ri')
  assert.equal(fingerFor('a'), 'lp')
  assert.equal(fingerFor(';'), 'rp')
  assert.equal(fingerFor(' '), 'th')
  assert.equal(fingerFor('g'), 'li')
  assert.equal(fingerFor('.'), 'rr')
  assert.equal(KEY_FINGER['?'], undefined)
  assert.equal(keyFor('@'), null)
})

test('a capital uses the Shift key on the other hand', () => {
  assert.deepEqual(keyFor('F'), { key: 'f', finger: 'li', shift: 'right' })
  assert.deepEqual(keyFor('J'), { key: 'j', finger: 'ri', shift: 'left' })
  assert.equal(keyFor('f').shift, null)
})

test('right keys advance, a wrong key counts and does not advance', () => {
  let s = createTypingState(['fj', 'jf'])
  assert.equal(expectedChar(s), 'f')
  let r = pressKey(s, 'f', 1000)
  assert.equal(r.result, 'right'); s = r.state
  assert.equal(s.startedAt, 1000)
  r = pressKey(s, 'k', 1100)
  assert.equal(r.result, 'wrong'); s = r.state
  assert.equal(expectedChar(s), 'j')
  assert.equal(s.wrong, 1)
  assert.deepEqual(s.missed, { j: 1 })
  r = pressKey(s, 'j', 1200)
  assert.equal(r.result, 'line'); s = r.state
  assert.equal(s.line, 1); assert.equal(s.pos, 0)
  s = pressKey(s, 'j', 1300).state
  r = pressKey(s, 'f', 1400)
  assert.equal(r.result, 'done')
  assert.ok(isDone(r.state))
  assert.equal(r.state.endedAt, 1400)
  assert.equal(pressKey(r.state, 'f').result, 'ignored')
})

test('case matters, modifier names and empty lines are ignored', () => {
  let s = createTypingState(['', 'Ab'])
  assert.equal(s.lines.length, 1)
  assert.equal(pressKey(s, 'a').result, 'wrong')
  assert.equal(pressKey(s, 'Shift').result, 'ignored')
  s = pressKey(s, 'A').state
  assert.equal(expectedChar(s), 'b')
  assert.equal(normalizeKey('\u00a0'), ' ')
})

test('accuracy and speed', () => {
  assert.equal(accuracy(createTypingState(['a'])), 100)
  assert.equal(wordsPerMinute(50, 60000), 10)
  assert.equal(wordsPerMinute(0, 60000), 0)
  assert.equal(wordsPerMinute(10, 0), 0)
  let s = createTypingState(['asdf jkl;'])
  s = pressKey(s, 'x', 0).state
  s = typeAll(s, 'asdf jkl;', 0, 1000) // 9 chars over 8 seconds
  assert.deepEqual(typingSummary(s, 90).tricky, [], 'one slip is not a tricky key')
  s = createTypingState(['asdf jkl;'])
  s = pressKey(s, 'x', 0).state
  s = pressKey(s, 'x', 0).state
  s = typeAll(s, 'asdf jkl;', 0, 1000)
  const sum = typingSummary(s, 80)
  assert.equal(sum.accuracy, 82) // 9 right of 11 presses
  assert.equal(sum.met, true)
  assert.equal(sum.wpm, wordsPerMinute(9, 8000))
  assert.deepEqual(sum.tricky, ['a'])
})

test('speed is hidden when accuracy misses the goal', () => {
  let s = createTypingState(['ff'])
  for (const k of ['j', 'j', 'f', 'f']) s = pressKey(s, k, 0).state
  const sum = typingSummary(s, 90)
  assert.equal(sum.accuracy, 50)
  assert.equal(sum.met, false)
  assert.equal(sum.wpm, null)
})

test('charsAllowed checks letters learned and Shift for capitals', () => {
  const learned = new Set(['a', 's', 'd', 'f'])
  assert.deepEqual(charsAllowed('sad fad', learned), [])
  assert.deepEqual(charsAllowed('sad lad', learned), ['l'])
  assert.deepEqual(charsAllowed('Sad', learned), ['S'])
  learned.add('shift')
  assert.deepEqual(charsAllowed('Sad', learned), [])
})
