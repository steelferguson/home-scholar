// Fair share logic. "share": deal one at a time onto N plates, round and
// round, until there are not enough left for every plate to get one more.
// "group": take groups of a set size out of the pile and count the groups.
import { int, checkInt, checkOneOf } from './util.js'

export function initShare({ mode = 'share', total = 12, plates = 3 } = {}) {
  const pile = Math.max(0, int(total, 12))
  return mode === 'group'
    ? { pile, groups: [] }
    : { pile, plates: Array(Math.max(1, int(plates, 3))).fill(0), next: 0 }
}

export function isDone(state, { mode = 'share', size = 3 } = {}) {
  if (mode === 'group') return state.pile < Math.max(1, int(size, 3))
  return state.pile === 0 || (state.next === 0 && state.pile < state.plates.length)
}

export function deal(state, opts = {}) {
  if (isDone(state, opts)) return state
  const plates = state.plates.slice()
  plates[state.next] += 1
  return { ...state, pile: state.pile - 1, plates, next: (state.next + 1) % plates.length }
}

export function makeGroup(state, { size = 3 } = {}) {
  const n = Math.max(1, int(size, 3))
  if (state.pile < n) return state
  return { ...state, pile: state.pile - n, groups: [...state.groups, n] }
}

// Keep going to the end (the "do the rest" button).
export function finish(state, opts = {}) {
  let s = state
  for (let guard = 0; guard < 500 && !isDone(s, opts); guard++) {
    s = opts.mode === 'group' ? makeGroup(s, opts) : deal(s, opts)
  }
  return s
}

export function sentence(state, { mode = 'share', total = 12, size = 3 } = {}) {
  if (mode === 'group') return `${total} ÷ ${int(size, 3)} = ${state.groups.length}`
  return `${total} ÷ ${state.plates.length} = ${state.plates[0]}`
}

export const leftover = state => state.pile

export const goalTypes = ['done']
export const goalMet = (goal, state) => goal?.type === 'done' && Boolean(state.done)

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['share', 'group'])
  checkInt(errors, props, 'total', 1, 30)
  if (props.mode === 'group') checkInt(errors, props, 'size', 1, 10)
  else checkInt(errors, props, 'plates', 1, 6)
  checkOneOf(errors, props, 'shape', ['circle', 'star', 'square', 'apple', 'fish'])
  return errors
}
