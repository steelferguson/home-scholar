// Ten frame logic: one or two 2x5 frames, counters in color "a" or "b".
import { int, clamp, checkInt, checkOneOf } from './util.js'

export function initTenFrame({ frames, start = {}, fixed = true } = {}) {
  const a = Math.max(0, int(start.a))
  const b = Math.max(0, int(start.b))
  const count = clamp(int(frames, a + b > 10 ? 2 : 1), 1, 2)
  const cells = Array(count * 10).fill(null)
  let i = 0
  for (let k = 0; k < a && i < cells.length; k++) cells[i++] = 'a'
  for (let k = 0; k < b && i < cells.length; k++) cells[i++] = 'b'
  return { cells, fixed: cells.map(c => Boolean(fixed) && c !== null) }
}

// Tap a cell: an empty cell gets a counter of `color`, a counter is taken off.
// Counters placed by the lesson (fixed) stay put.
export function tapCell(state, i, color = 'a') {
  if (i < 0 || i >= state.cells.length || state.fixed[i]) return state
  const cells = state.cells.slice()
  cells[i] = cells[i] === null ? color : null
  return { ...state, cells }
}

export function counts(state) {
  const a = state.cells.filter(c => c === 'a').length
  const b = state.cells.filter(c => c === 'b').length
  return { a, b, total: a + b }
}

export function sentence(state) {
  const { a, b, total } = counts(state)
  if (a === 0 || b === 0) return null
  return `${a} + ${b} = ${total}`
}

export const goalTypes = ['total', 'counts', 'full']

export function goalMet(goal, state) {
  const c = counts(state)
  switch (goal?.type) {
    case 'total': return c.total === goal.value
    case 'counts': return (goal.a === undefined || c.a === goal.a) && (goal.b === undefined || c.b === goal.b)
    case 'full': {
      const frame = clamp(int(goal.frame, 1), 1, state.cells.length / 10)
      return state.cells.slice((frame - 1) * 10, frame * 10).every(cell => cell !== null)
    }
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'frames', 1, 2, { optional: true })
  checkOneOf(errors, props, 'add', ['a', 'b', 'both', 'none'])
  const a = int(props.start?.a), b = int(props.start?.b)
  const cap = (props.frames ?? (a + b > 10 ? 2 : 1)) * 10
  if (a < 0 || b < 0 || a + b > cap) errors.push(`start counters must fit in ${cap} cells`)
  return errors
}
