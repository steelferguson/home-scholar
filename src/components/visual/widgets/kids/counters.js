// Counters logic. "take-away": tap counters to cross them out.
// "compare": two rows; each tap of Match pairs one top counter with one
// bottom counter, and when every pair is made the extra ones are the gap.
import { int, checkInt, checkOneOf } from './util.js'

export function initCounters({ mode = 'take-away', total = 10 } = {}) {
  return mode === 'compare'
    ? { matched: 0 }
    : { crossed: Array(Math.max(0, int(total))).fill(false) }
}

export function toggleCross(state, i) {
  if (!state.crossed || i < 0 || i >= state.crossed.length) return state
  const crossed = state.crossed.slice()
  crossed[i] = !crossed[i]
  return { ...state, crossed }
}

export const crossedCount = state => (state.crossed ? state.crossed.filter(Boolean).length : 0)
export const left = state => (state.crossed ? state.crossed.length - crossedCount(state) : 0)

export function matchNext(state, top, bottom) {
  return { ...state, matched: Math.min(state.matched + 1, Math.min(top, bottom)) }
}

export const allMatched = (state, top, bottom) => state.matched >= Math.min(top, bottom)
export const gap = (top, bottom) => Math.abs(int(top) - int(bottom))

export const goalTypes = ['taken', 'matched']

// "matched" needs the row sizes, which the widget puts on its state.
export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'taken': return crossedCount(state) === goal.value
    case 'matched': return state.matched !== undefined && state.matched >= Math.min(state.top ?? 0, state.bottom ?? 0)
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['take-away', 'compare'])
  checkOneOf(errors, props, 'shape', ['circle', 'star', 'square', 'apple', 'fish'])
  if (props.mode === 'compare') {
    checkInt(errors, props, 'top', 0, 20)
    checkInt(errors, props, 'bottom', 0, 20)
  } else {
    checkInt(errors, props, 'total', 1, 20)
    checkInt(errors, props, 'take', 0, props.total ?? 20, { optional: true })
  }
  return errors
}
