import assert from 'node:assert/strict'
import test from 'node:test'
import { glyphs } from '../src/lib/handwriting/glyphs.js'

// Check the pen itself, not Bézier control points which can lie beyond the ink.
function points(d) {
  assert.match(d, /^M \d+ \d+(?: (?:L \d+ \d+|Q(?: \d+){4}|C(?: \d+){6}))+$/)
  const tokens = d.split(' ')
  const pair = () => [Number(tokens.shift()), Number(tokens.shift())]
  tokens.shift()
  const out = [pair()]
  while (tokens.length) {
    const count = { L: 1, Q: 2, C: 3 }[tokens.shift()]
    const polygon = [out.at(-1), ...Array.from({ length: count }, pair)]
    for (let i = 1; i <= 100; i++) {
      let p = polygon
      while (p.length > 1) {
        p = p.slice(1).map(([x, y], j) => [
          p[j][0] + (x - p[j][0]) * i / 100,
          p[j][1] + (y - p[j][1]) * i / 100,
        ])
      }
      out.push(p[0])
    }
  }
  return out
}

test('the manuscript covers each numeral and both alphabets with one continuous path per cue', () => {
  assert.equal(Object.keys(glyphs).sort().join(''), '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz')
  for (const [letter, strokes] of Object.entries(glyphs)) {
    assert.ok(strokes.length >= 1 && strokes.length <= 4, letter)
    for (const { d, cue } of strokes) {
      assert.ok(cue.trim().length > 0 && cue.length <= 80, letter)
      const path = points(d)
      assert.ok(path.every(([x, y]) => x >= 22 && x <= 278 && y >= 49 && y <= 311), letter)
      const length = path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i][0], y - path[i][1]), 0)
      if (cue.includes('dot')) assert.equal(length, 1, letter)
      else assert.ok(length >= 32, letter)
    }
  }
})

test('the letter sizes and tails meet the writing lines', () => {
  for (const [letter, strokes] of Object.entries(glyphs)) {
    const ys = strokes.flatMap(({ d }) => points(d).map(p => p[1]))
    const top = 'ijt'.includes(letter) ? 0 : /[a-z]/.test(letter) && !'bdfhkl'.includes(letter) ? 150 : 50
    if (top) assert.ok(Math.abs(Math.min(...ys) - top) < 1, letter)
    const bottom = 'gjpqy'.includes(letter) ? 310 : 250
    assert.ok(Math.abs(Math.max(...ys) - bottom) < 1, letter)
  }
})

test('stems come down, bars go right and i and j finish with a dot', () => {
  for (const [letter, index] of Object.entries({ 1: 0, 4: 1, B: 0, D: 0, E: 0, F: 0, H: 0, L: 0, P: 0, R: 0, a: 1, b: 0, d: 1, h: 0, i: 0, k: 0, l: 0, p: 0, t: 0 })) {
    const pen = points(glyphs[letter][index].d)
    assert.ok(pen[0][1] < pen.at(-1)[1], letter)
  }
  for (const letter of '5AEFHft') {
    const pen = points(glyphs[letter].at(-1).d)
    assert.ok(pen[0][0] < pen.at(-1)[0], letter)
    assert.equal(pen[0][1], pen.at(-1)[1], letter)
  }
  for (const letter of 'ij') {
    const dot = glyphs[letter].at(-1)
    assert.match(dot.cue, /dot/)
    assert.equal(dot.dot, true)
    assert.ok(points(dot.d)[0][1] < 130)
  }
})

test('ovals start high and close counterclockwise on the page', () => {
  for (const letter of '0Oo9adgq') {
    const pen = points(glyphs[letter][0].d)
    assert.deepEqual(pen[0], pen.at(-1), letter)
    assert.ok(pen[0][1] < Math.max(...pen.map(p => p[1])) - 55, letter)
    const area = pen.slice(1).reduce((sum, [x, y], i) => sum + pen[i][0] * y - pen[i][1] * x, 0)
    assert.ok(area < 0, letter)
  }
})
