// Array grid logic: rows x columns of dots, stepper buttons, a turn button.
import { int, clamp, checkInt } from './util.js'

export function initArray({ rows = 3, cols = 4, min = 1, max = 10 } = {}) {
  return { rows: clamp(int(rows, 3), min, max), cols: clamp(int(cols, 4), min, max), turns: 0 }
}

export const changeRows = (state, delta, { min = 1, max = 10 } = {}) => ({ ...state, rows: clamp(state.rows + delta, min, max) })
export const changeCols = (state, delta, { min = 1, max = 10 } = {}) => ({ ...state, cols: clamp(state.cols + delta, min, max) })
export const rotate = state => ({ rows: state.cols, cols: state.rows, turns: state.turns + 1 })

export const total = state => state.rows * state.cols

// Skip count down the rows: after row 1, after row 2, ...
export const skipLabels = state => Array.from({ length: state.rows }, (_, r) => (r + 1) * state.cols)

export const sentence = state => `${state.rows} × ${state.cols} = ${total(state)}`

export const goalTypes = ['size', 'total', 'rotated']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'size': {
      const exact = state.rows === goal.rows && state.cols === goal.cols
      return exact || (Boolean(goal.anyOrder) && state.rows === goal.cols && state.cols === goal.rows)
    }
    case 'total': return total(state) === goal.value
    case 'rotated': return state.turns >= 1
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'rows', 1, 10, { optional: true })
  checkInt(errors, props, 'cols', 1, 10, { optional: true })
  checkInt(errors, props, 'min', 1, 10, { optional: true })
  checkInt(errors, props, 'max', 1, 10, { optional: true })
  return errors
}
