import test from 'node:test'
import assert from 'node:assert/strict'
import { measureStroke, startTrace, moveTrace, reachedEnd } from '../src/lib/handwriting/trace.js'

// Supply an evenly parameterized path like SVGPathElement, without a browser.
function path(length, at) {
  return measureStroke({ getTotalLength: () => length, getPointAtLength: at })
}
const pt = (x, y) => ({ x, y })
const down = path(200, t => pt(150, 50 + t))
const slide = (track, points) => points.slice(1).reduce((state, point) => moveTrace(state, point), startTrace(track, points[0]))

test('start at the top, allow small wiggles and a finger just shy of the end', () => {
  const points = Array.from({ length: 20 }, (_, i) => pt(150 + 10 * Math.sin(i), 50 + i * 10))
  assert.equal(startTrace(down, pt(150, 250)), null)
  assert.equal(startTrace(down, pt(149, 125)), null)
  const halfway = slide(down, points.slice(0, 11))
  assert.ok(halfway.progress >= .48 && halfway.progress <= .52)
  assert.equal(reachedEnd(halfway), false)
  assert.equal(reachedEnd(slide(down, points)), true)
})

test('no jumps, scribbling back to the start or cutting across blank paper', () => {
  const start = pt(150, 50)
  assert.equal(slide(down, [start, pt(150, 250)]), null)
  assert.equal(slide(down, [start, pt(150, 80), pt(150, 110), pt(150, 75)]), null)
  assert.equal(slide(down, [start, pt(180, 65)]), null)
  assert.equal(slide(down, [start, pt(180, 65), start]), null)
  assert.equal(reachedEnd(null), false)
})

test('a loop has to go around in order before it can finish where it started', () => {
  const at = angle => pt(150 - 50 * Math.sin(angle), 150 - 50 * Math.cos(angle))
  const loop = path(100 * Math.PI, t => at(t / 50))
  const points = Array.from({ length: 41 }, (_, i) => at(i * Math.PI / 20))
  assert.equal(reachedEnd(startTrace(loop, points[0])), false)
  assert.equal(reachedEnd(slide(loop, points)), true)
  assert.equal(reachedEnd(slide(loop, points.reverse())), false)
})

test('tap a dot, but trace a short crossbar', () => {
  const dot = path(1, t => pt(150, 55 + t))
  const bar = path(50, t => pt(115 + t, 120))
  assert.equal(reachedEnd(startTrace(dot, pt(158, 61))), true)
  assert.equal(reachedEnd(slide(dot, [pt(150, 55), pt(150, 90)])), false)
  assert.equal(reachedEnd(startTrace(bar, pt(115, 120))), false)
  assert.equal(reachedEnd(slide(bar, [pt(115, 120), pt(140, 120), pt(165, 120)])), true)
})

test('a slight fingertip offset at the point of a V can turn the corner', () => {
  const length = Math.hypot(50, 100)
  const at = t => pt(100 + t * 50 / length, 250 - Math.abs(1 - t / length) * 100)
  const v = path(length * 2, at)
  const touches = Array.from({ length: 29 }, (_, i) => {
    const p = at(i * length / 14)
    return pt(p.x - 9, p.y - 9)
  })
  assert.equal(reachedEnd(slide(v, touches)), true)
})
