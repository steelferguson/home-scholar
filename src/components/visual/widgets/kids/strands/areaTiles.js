// Area tiles: a rectangle of rows x cols cells. Tap a cell to lay a square
// tile on it (tap again to lift it). Tiles keep the order they were laid,
// so each shows its count.
import { int, clamp, checkInt, checkOneOf } from '../util.js'

export function initTiles({ rows = 3, cols = 4, filled = false } = {}) {
  const r = clamp(int(rows, 3), 1, 8), c = clamp(int(cols, 4), 1, 8)
  return { rows: r, cols: c, order: filled ? Array.from({ length: r * c }, (_, i) => i) : [] }
}

export const count = state => state.order.length
export const area = state => state.rows * state.cols
export const isFull = state => count(state) === area(state)

export function tapCell(state, index) {
  if (index < 0 || index >= area(state)) return state
  const has = state.order.includes(index)
  return { ...state, order: has ? state.order.filter(i => i !== index) : [...state.order, index] }
}

// Lay tiles on every empty cell of one row.
export function fillRow(state, row) {
  if (row < 0 || row >= state.rows) return state
  const add = Array.from({ length: state.cols }, (_, c) => row * state.cols + c).filter(i => !state.order.includes(i))
  return add.length ? { ...state, order: [...state.order, ...add] } : state
}

export const tileNumber = (state, index) => state.order.indexOf(index) + 1 // 0 when empty

export const rowCounts = state => Array.from({ length: state.rows }, (_, r) => state.order.filter(i => Math.floor(i / state.cols) === r).length)

// "4 + 4 + 4 = 12" once every row is covered.
export function repeatedAddition(state) {
  if (!isFull(state)) return null
  return `${Array(state.rows).fill(state.cols).join(' + ')} = ${area(state)}`
}

export const goalTypes = ['full', 'tiles']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'full': return isFull(state)
    case 'tiles': return count(state) === goal.value
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'rows', 1, 8, { optional: true })
  checkInt(errors, props, 'cols', 1, 8, { optional: true })
  checkOneOf(errors, props, 'mode', ['tap', 'show'])
  return errors
}

export function goalReachable(goal, props = {}) {
  if (props.mode === 'show') return false
  if (goal.type === 'full') return true
  if (goal.type === 'tiles') return goal.value >= 1 && goal.value <= (props.rows ?? 3) * (props.cols ?? 4)
  return false
}
