// Place value chart logic: thousands, hundreds, tens and ones columns, each
// changed with its own stepper. The number never goes past `max`.
import { int, clamp, checkInt } from '../util.js'
import { fmt, expanded, numberWords, placeDigits } from '../../../../../lib/mathgen/item.js'

export const PLACES = ['thousands', 'hundreds', 'tens', 'ones']
export const PLACE_VALUE = { thousands: 1000, hundreds: 100, tens: 10, ones: 1 }
export const MAX = 1200

export const valueOf = state => PLACES.reduce((n, p) => n + (state[p] || 0) * PLACE_VALUE[p], 0)

export function initPlaceValue({ start = 0, max = 999 } = {}) {
  const n = clamp(int(start, 0), 0, clamp(int(max, 999), 1, MAX))
  return { ...placeDigits(n), steps: 0 }
}

// Which columns show: the thousands column only when the chart can reach 1,000.
export const columns = ({ max = 999 } = {}) => (max >= 1000 ? PLACES : PLACES.slice(1))

// Can this place go up (delta 1) or down (delta -1) and stay a real digit
// within max? Each column holds 0 to 9 (thousands up to 1).
export function canStep(state, place, delta, { max = 999 } = {}) {
  const d = (state[place] || 0) + delta
  if (d < 0 || d > 9) return false
  return valueOf(state) + delta * PLACE_VALUE[place] <= Math.min(max, MAX)
}

export function step(state, place, delta, opts = {}) {
  if (!canStep(state, place, delta, opts)) return state
  return { ...state, [place]: state[place] + delta, steps: state.steps + 1 }
}

export const standardForm = state => fmt(valueOf(state))
export const expandedForm = state => expanded(valueOf(state))
export const wordForm = state => numberWords(valueOf(state))

export const goalTypes = ['value', 'expanded', 'digits']

export function goalMet(goal, state) {
  const v = valueOf(state)
  switch (goal?.type) {
    case 'value': return v === goal.value
    case 'expanded': return Array.isArray(goal.parts) && v === goal.parts.reduce((a, b) => a + b, 0)
    case 'digits': return PLACES.every(p => goal[p] === undefined || state[p] === goal[p])
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'max', 1, MAX, { optional: true })
  checkInt(errors, props, 'start', 0, props.max ?? 999, { optional: true })
  return errors
}

// Can a goal be reached with these props? Used by the content tests.
export function goalReachable(goal, props = {}) {
  const max = props.max ?? 999
  if (props.editable === false) return false
  if (goal.type === 'value') return goal.value >= 0 && goal.value <= max
  if (goal.type === 'expanded') {
    const sum = (goal.parts || []).reduce((a, b) => a + b, 0)
    return sum <= max && (goal.parts || []).every(p => Object.values(PLACE_VALUE).some(u => p % u === 0 && p / u >= 1 && p / u <= 9))
  }
  if (goal.type === 'digits') {
    const n = PLACES.reduce((s, p) => s + (goal[p] || 0) * PLACE_VALUE[p], 0)
    return n <= max
  }
  return false
}
