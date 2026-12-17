// Number line logic: a marker that hops; every hop is kept so it can be
// drawn as a labeled arc. Modes: "hop" (add or take away), "count-up"
// (subtraction as the distance from start to target) and "skip" (equal hops).
import { int, checkInt, checkOneOf } from './util.js'

export function initNumberLine({ start = 0 } = {}) {
  return { pos: int(start), hops: [] }
}

export function hop(state, delta, { min = 0, max = 20 } = {}) {
  const to = state.pos + int(delta)
  if (delta === 0 || to < min || to > max) return state
  return { pos: to, hops: [...state.hops, { from: state.pos, to }] }
}

export const hopTo = (state, value, opts) => hop(state, int(value) - state.pos, opts)

export function undo(state) {
  if (!state.hops.length) return state
  const hops = state.hops.slice(0, -1)
  return { pos: state.hops[state.hops.length - 1].from, hops }
}

export const hopLabel = ({ from, to }) => (to > from ? `+${to - from}` : `-${from - to}`)

// Which hop buttons to offer, as signed deltas.
export function jumpButtons({ mode = 'hop', jumps = [1], step = 2, direction = 'forward' } = {}) {
  const sizes = mode === 'skip' ? [int(step, 2)] : jumps.map(j => int(j, 1)).filter(j => j > 0)
  const out = []
  if (direction !== 'back' || mode === 'count-up') out.push(...sizes)
  if ((direction === 'back' || direction === 'both') && mode !== 'count-up') out.push(...sizes.map(s => -s))
  return out
}

// The number sentence the hops so far make, or null before the first hop.
export function sentence(state, { mode = 'hop', start = 0, step = 2 } = {}) {
  if (!state.hops.length) return null
  const moved = state.pos - start
  if (mode === 'count-up') return `${state.pos} - ${start} = ${moved}`
  if (mode === 'skip') {
    const marks = [start, ...state.hops.map(h => h.to)].join(', ')
    return start === 0 && moved >= 0 ? `${marks}   (${state.hops.length} × ${int(step, 2)} = ${state.pos})` : marks
  }
  return moved >= 0 ? `${start} + ${moved} = ${state.pos}` : `${start} - ${-moved} = ${state.pos}`
}

// Tick values and which of them get a number label.
export function ticks({ min = 0, max = 20, tickEvery = 1, labelEvery } = {}) {
  const every = Math.max(1, int(tickEvery, 1))
  const label = Math.max(1, int(labelEvery, max - min > 30 ? 10 : 1))
  const out = []
  for (let v = min; v <= max; v += every) out.push({ value: v, label: (v - min) % label === 0 || v === max })
  return out
}

export const goalTypes = ['land-on', 'hops']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'land-on': return state.pos === goal.value
    case 'hops': return state.hops.length >= int(goal.value, 1)
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  const min = props.min ?? 0, max = props.max ?? 20
  checkInt(errors, props, 'min', 0, 1000, { optional: true })
  checkInt(errors, props, 'max', 1, 1000, { optional: true })
  if (max <= min) errors.push('max must be more than min')
  checkOneOf(errors, props, 'mode', ['hop', 'count-up', 'skip'])
  checkOneOf(errors, props, 'direction', ['forward', 'back', 'both'])
  checkInt(errors, props, 'start', min, max, { optional: true })
  checkInt(errors, props, 'target', min, max, { optional: true })
  if (props.mode === 'count-up' && props.target === undefined) errors.push('count-up needs a target')
  if (props.jumps !== undefined && (!Array.isArray(props.jumps) || props.jumps.some(j => !Number.isInteger(j) || j < 1))) errors.push('jumps must be whole numbers above 0')
  return errors
}
