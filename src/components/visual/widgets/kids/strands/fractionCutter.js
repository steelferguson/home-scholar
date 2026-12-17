// Fraction cutter logic.
//   cut:   cut a shape (or two, to count past one whole) into 2, 4 or 8
//          equal parts and tap parts to shade them.
//   equal: look at shapes one at a time and sort them: equal parts or not.
//   sizes: halves, fourths and eighths of the same bar, one above another.
import { int, clamp, checkInt, checkOneOf } from '../util.js'

export const CUTS = [2, 4, 8]
const UNIT = { 1: ['whole', 'wholes'], 2: ['half', 'halves'], 4: ['fourth', 'fourths'], 8: ['eighth', 'eighths'] }
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen']

export const unitName = (parts, n = 1) => (UNIT[parts] ? UNIT[parts][n === 1 ? 0 : 1] : null)

// "three fourths", "one half", "five eighths", "two halves".
export function fractionWords(shaded, parts) {
  if (!UNIT[parts] || shaded < 0 || shaded >= COUNT_WORDS.length) return ''
  return `${COUNT_WORDS[shaded]} ${unitName(parts, shaded)}`
}

export function initCutter({ parts = 1, wholes = 1, shaded = 0 } = {}) {
  const p = [1, ...CUTS].includes(parts) ? parts : 1
  const w = clamp(int(wholes, 1), 1, 2)
  const s = clamp(int(shaded, 0), 0, p * w)
  return { parts: p, wholes: w, shaded: Array.from({ length: p * w }, (_, i) => i < s), cuts: 0 }
}

// Cutting again starts fresh: new equal parts, nothing shaded.
export function cut(state, parts) {
  if (![1, ...CUTS].includes(parts)) return state
  return { ...state, parts, shaded: Array(parts * state.wholes).fill(false), cuts: state.cuts + 1 }
}

export function tapPart(state, index) {
  if (state.parts === 1 && state.wholes === 1 && index !== 0) return state
  if (index < 0 || index >= state.shaded.length) return state
  const shaded = state.shaded.slice()
  shaded[index] = !shaded[index]
  return { ...state, shaded }
}

export const shadedCount = state => state.shaded.filter(Boolean).length

// What the shading says, in words: "three fourths", and past one whole
// "five fourths (one whole and one fourth)".
export function describe(state) {
  const n = shadedCount(state), p = state.parts
  if (p === 1) return n === 0 ? 'one whole, not shaded' : n === 1 ? 'one whole' : 'two wholes'
  const words = fractionWords(n, p)
  if (n === p) return `${words}: one whole`
  if (n === 2 * p) return `${words}: two wholes`
  if (n > p) return `${words}: one whole and ${fractionWords(n - p, p)}`
  return words
}

// Pieces for the equal-parts sorting mode. Each item is a shape cut into
// parts given by their sizes (shares of the whole); equal when all match.
export const isEqualItem = item => Array.isArray(item.sizes) ? item.sizes.every(s => Math.abs(s - item.sizes[0]) < 1e-9) : true

export function partsOf(item) {
  if (Array.isArray(item.sizes)) return item.sizes
  const n = item.parts || 2
  return Array(n).fill(1 / n)
}

export function initSort() {
  return { index: 0, answers: [], wrong: 0, done: false }
}

export function sortItem(state, items, saysEqual) {
  if (state.done) return state
  const item = items[state.index]
  if (!item) return state
  if (isEqualItem(item) !== saysEqual) return { ...state, wrong: state.wrong + 1, lastWrong: true }
  const index = state.index + 1
  return { index, answers: [...state.answers, saysEqual], wrong: state.wrong, done: index >= items.length, lastWrong: false }
}

export const goalTypes = ['parts', 'shaded', 'sorted', 'cut']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'parts': return state.parts === goal.value
    case 'cut': return (state.cuts || 0) >= 1
    case 'shaded': return shadedCount(state) === goal.value && (goal.parts === undefined || state.parts === goal.parts)
    case 'sorted': return Boolean(state.done)
    default: return false
  }
}

const SHAPES = ['circle', 'rect', 'square', 'bar']

export function validate(props = {}) {
  const errors = []
  const mode = props.mode ?? 'cut'
  checkOneOf(errors, props, 'mode', ['cut', 'equal', 'sizes'])
  checkOneOf(errors, props, 'shape', SHAPES)
  if (mode === 'cut') {
    checkInt(errors, props, 'wholes', 1, 2, { optional: true })
    if (props.parts !== undefined && ![1, ...CUTS].includes(props.parts)) errors.push('parts must be 1, 2, 4 or 8')
    if (props.cuts !== undefined && (!Array.isArray(props.cuts) || props.cuts.some(c => !CUTS.includes(c)))) errors.push('cuts must be a list of 2, 4, 8')
    checkInt(errors, props, 'shaded', 0, (props.parts ?? 1) * (props.wholes ?? 1), { optional: true })
  }
  if (mode === 'equal') {
    if (!Array.isArray(props.items) || !props.items.length) errors.push('equal mode needs items')
    else props.items.forEach((it, i) => {
      if (!SHAPES.includes(it.shape ?? 'rect')) errors.push(`item ${i + 1}: unknown shape`)
      if (it.sizes !== undefined) {
        if (!Array.isArray(it.sizes) || it.sizes.length < 2 || it.sizes.length > 8) errors.push(`item ${i + 1}: sizes needs 2 to 8 parts`)
        else if (Math.abs(it.sizes.reduce((a, b) => a + b, 0) - 1) > 0.01) errors.push(`item ${i + 1}: sizes must add up to 1`)
      } else if (![2, 3, 4, 6, 8].includes(it.parts ?? 2)) errors.push(`item ${i + 1}: parts must be 2, 3, 4, 6 or 8`)
    })
  }
  return errors
}

export function goalReachable(goal, props = {}) {
  const mode = props.mode ?? 'cut'
  if (goal.type === 'sorted') return mode === 'equal'
  if (mode !== 'cut') return false
  const cuts = props.cuts || CUTS
  const canCut = props.cutting !== false
  if (goal.type === 'cut') return canCut
  if (goal.type === 'parts') return canCut ? cuts.includes(goal.value) : (props.parts ?? 1) === goal.value
  if (goal.type === 'shaded') {
    const parts = goal.parts ?? props.parts ?? 1
    const partsOk = goal.parts === undefined || (canCut ? cuts.includes(goal.parts) || goal.parts === (props.parts ?? 1) : goal.parts === (props.parts ?? 1))
    return partsOk && props.shading !== false && goal.value >= 0 && goal.value <= parts * (props.wholes ?? 1)
  }
  return false
}
