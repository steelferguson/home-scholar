// Ruler logic. `offset` is where the object's left end sits on the ruler,
// in units. Measuring means sliding until the left end is at 0, then reading
// the number under the right end.
import { int, clamp, checkInt, checkOneOf } from '../util.js'

export const CM_PER_INCH = 2.54
export const UNIT_WORDS = { in: ['inch', 'inches'], cm: ['centimeter', 'centimeters'] }

export const unitWord = (unit, n) => UNIT_WORDS[unit][n === 1 ? 0 : 1]

export function initRuler({ start = 2 } = {}) {
  return { offset: int(start, 2), moves: 0 }
}

// Slide by whole units, kept so the object stays on the ruler.
export function slide(state, delta, { max = 12, length = 4 } = {}) {
  const offset = clamp(state.offset + delta, 0, Math.max(0, max - length))
  return offset === state.offset ? state : { offset, moves: state.moves + 1 }
}

// Drop after a drag: snap to the nearest whole unit.
export function dropAt(state, rawOffset, opts = {}) {
  const snapped = Math.round(rawOffset)
  return slide(state, snapped - state.offset, opts)
}

export const aligned = state => state.offset === 0

// Where the right end lands on the ruler.
export const endMark = (state, length) => state.offset + length

// The same object in centimeters, rounded (a 5 inch pencil is about 13 cm).
export const inchesToCm = inches => Math.round(inches * CM_PER_INCH)

export const goalTypes = ['aligned', 'counted']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'aligned': return aligned(state)
    case 'counted': return Boolean(state.counted?.in && state.counted?.cm)
    default: return false
  }
}

const OBJECT_SHAPES = ['pencil', 'crayon', 'worm', 'block', 'ribbon']

export function validate(props = {}) {
  const errors = []
  const unit = props.unit ?? 'in'
  checkOneOf(errors, props, 'unit', ['in', 'cm'])
  checkOneOf(errors, props, 'mode', ['slide-object', 'slide-ruler', 'units'])
  const top = unit === 'cm' ? 30 : 12
  checkInt(errors, props, 'max', 2, top, { optional: true })
  const max = props.max ?? (unit === 'cm' ? 15 : 8)
  const o = props.object
  if (!o || typeof o !== 'object') errors.push('object is required')
  else {
    if (!Number.isInteger(o.length) || o.length < 1) errors.push('object.length must be a whole number of units')
    if (o.shape !== undefined && !OBJECT_SHAPES.includes(o.shape)) errors.push(`object.shape must be one of ${OBJECT_SHAPES.join(', ')}`)
    if (props.mode === 'units') {
      if (unit !== 'in') errors.push('units mode measures an object given in inches')
      if (o.length > 8) errors.push('units mode: object up to 8 inches')
    } else if (o.length > max) errors.push('object is longer than the ruler')
    else checkInt(errors, props, 'start', 0, max - o.length, { optional: true })
  }
  return errors
}

export function goalReachable(goal, props = {}) {
  if (goal.type === 'counted') return props.mode === 'units'
  if (goal.type === 'aligned') return props.mode !== 'units' && props.editable !== false
  return false
}
