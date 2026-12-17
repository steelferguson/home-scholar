// Hundred chart logic. With a `step`, the pattern is start, start+step, ...
// and only those squares take color (a wrong tap just wiggles). Without a
// step, any square toggles.
import { int, clamp, checkInt, checkOneOf } from './util.js'

export function chartRange({ from = 1, to = 100 } = {}) {
  const lo = clamp(int(from, 1), 0, 100)
  return { from: lo, to: clamp(int(to, 100), lo, 120) }
}

export function pattern({ step, start, from = 1, to = 100 } = {}) {
  const s = int(step, 0)
  if (s <= 0) return []
  const r = chartRange({ from, to })
  const out = []
  for (let v = int(start, s); v <= r.to; v += s) if (v >= r.from) out.push(v)
  return out
}

export const initChart = (pre = []) => ({ colored: [...new Set(pre)].sort((a, b) => a - b), wrong: null })

export function tap(state, n, props = {}) {
  const pat = pattern(props)
  const has = state.colored.includes(n)
  if (pat.length && !pat.includes(n)) return { ...state, wrong: n }
  if (pat.length && has) return { ...state, wrong: null } // pattern squares stay colored
  const colored = has ? state.colored.filter(v => v !== n) : [...state.colored, n].sort((a, b) => a - b)
  return { colored, wrong: null }
}

export const showAll = (state, props) => ({ colored: [...new Set([...state.colored, ...pattern(props)])].sort((a, b) => a - b), wrong: null })

export const goalTypes = ['pattern', 'colored']

// "pattern" uses the goal's own step/start/to so the goal reads on its own.
export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'pattern': {
      const want = pattern(goal)
      return want.length > 0 && want.every(v => state.colored.includes(v))
    }
    case 'colored': return Array.isArray(goal.values) && goal.values.every(v => state.colored.includes(v))
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'from', 0, 100, { optional: true })
  checkInt(errors, props, 'to', 10, 120, { optional: true })
  checkInt(errors, props, 'step', 1, 50, { optional: true })
  checkOneOf(errors, props, 'mode', ['show', 'tap'])
  return errors
}
