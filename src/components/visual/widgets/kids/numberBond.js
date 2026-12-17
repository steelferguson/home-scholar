// Number bond logic: part + part = whole, one of the three is missing.
import { int, checkInt } from './util.js'

export function bondNumbers({ whole, parts = [] } = {}) {
  const a = int(parts[0]), b = int(parts[1])
  return { whole: whole === undefined ? a + b : int(whole), parts: [a, b] }
}

export function answer(props) {
  const { whole, parts } = bondNumbers(props)
  const missing = props.missing ?? 'whole'
  if (missing === 'whole') return parts[0] + parts[1]
  return whole - parts[missing === 0 ? 1 : 0]
}

// Three or four nearby numbers, always including the answer, in an order
// fixed by the numbers themselves so a lesson looks the same every time.
export function makeChoices(ans, count = 3) {
  const out = [ans]
  for (const d of [1, -1, 2, -2, 3, 10, -10]) {
    if (out.length >= count) break
    if (ans + d >= 0) out.push(ans + d)
  }
  const shift = ans % out.length
  return out.slice().sort((x, y) => x - y).map((_, i, sorted) => sorted[(i + shift) % sorted.length])
}

export function initBond() {
  return { picked: null, solved: false, tries: 0 }
}

export function pick(state, n, ans) {
  if (state.solved) return state
  return { picked: n, solved: n === ans, tries: state.tries + 1 }
}

export const goalTypes = ['solved']
export const goalMet = (goal, state) => goal?.type === 'solved' && state.solved

export function validate(props = {}) {
  const errors = []
  if (!Array.isArray(props.parts) || props.parts.length !== 2) errors.push('parts must be two numbers')
  else props.parts.forEach((p, i) => checkInt(errors, { [`parts[${i}]`]: p }, `parts[${i}]`, 0, 1000))
  checkInt(errors, props, 'whole', 0, 1000, { optional: true })
  const { whole, parts } = bondNumbers(props)
  if (props.whole !== undefined && parts[0] + parts[1] !== whole) errors.push('parts must add up to the whole')
  if (props.missing !== undefined && !['whole', 0, 1].includes(props.missing)) errors.push('missing must be "whole", 0 or 1')
  if (props.choices !== undefined && (!Array.isArray(props.choices) || !props.choices.includes(answer(props)))) errors.push('choices must include the answer')
  return errors
}
