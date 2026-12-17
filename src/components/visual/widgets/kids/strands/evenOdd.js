// Even and odd: things pair up two by two. If one is left over, the number
// is odd; if every one has a partner, it is even.
import { int, clamp, checkInt, checkOneOf } from '../util.js'

export const MAX = 40

export function initPairs({ count = 8 } = {}) {
  return { count: clamp(int(count, 8), 1, MAX), pairs: 0, changes: 0 }
}

export const maxPairs = state => Math.floor(state.count / 2)
export const isEven = n => n % 2 === 0
export const allPaired = state => state.pairs === maxPairs(state)
export const leftover = state => state.count - 2 * state.pairs

export const pairOne = state => (allPaired(state) ? state : { ...state, pairs: state.pairs + 1 })
export const pairAll = state => ({ ...state, pairs: maxPairs(state) })

// Changing how many starts the pairing over.
export function setCount(state, delta, { min = 1, max = MAX } = {}) {
  const count = clamp(state.count + delta, min, max)
  return count === state.count ? state : { count, pairs: 0, changes: state.changes + 1 }
}

// "12 is even. 6 pairs, none left over." / "13 is odd. 6 pairs and 1 left over."
export function verdict(state) {
  if (!allPaired(state)) return null
  const n = state.count, p = state.pairs
  const pairs = `${p} pair${p === 1 ? '' : 's'}`
  return isEven(n) ? `${n} is even: ${pairs}, none left over.` : `${n} is odd: ${pairs} and 1 left over.`
}

export const goalTypes = ['paired', 'count']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'paired': return allPaired(state) && (goal.count === undefined || state.count === goal.count)
    case 'count': return state.count === goal.value
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'count', 1, MAX, { optional: true })
  checkInt(errors, props, 'min', 1, MAX, { optional: true })
  checkInt(errors, props, 'max', 1, MAX, { optional: true })
  checkOneOf(errors, props, 'shape', ['circle', 'star', 'square', 'apple', 'fish'])
  return errors
}

export function goalReachable(goal, props = {}) {
  const start = props.count ?? 8
  if (goal.type === 'paired') return goal.count === undefined ? true : goal.count === start || (props.editable === true && goal.count >= (props.min ?? 1) && goal.count <= (props.max ?? MAX))
  if (goal.type === 'count') return props.editable === true && goal.value >= (props.min ?? 1) && goal.value <= (props.max ?? MAX)
  return false
}
