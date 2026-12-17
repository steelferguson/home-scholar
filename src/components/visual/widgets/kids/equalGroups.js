// Equal groups logic: some plates, the same number of things on each.
import { int, clamp, checkInt, checkOneOf } from './util.js'

export function initGroups({ groups = 3, each = 2, min = 1, max = 6 } = {}) {
  return { groups: clamp(int(groups, 3), int(min, 1), int(max, 6)), each: Math.max(0, int(each, 2)) }
}

export const changeGroups = (state, delta, { min = 1, max = 6 } = {}) =>
  ({ ...state, groups: clamp(state.groups + delta, min, max) })

export const changeEach = (state, delta, { eachMin = 1, eachMax = 10 } = {}) =>
  ({ ...state, each: clamp(state.each + delta, eachMin, eachMax) })

export const total = state => state.groups * state.each

export function additionSentence(state) {
  if (state.groups < 2) return `${state.each} = ${total(state)}`
  return `${Array(state.groups).fill(state.each).join(' + ')} = ${total(state)}`
}

export const multiplicationSentence = state => `${state.groups} × ${state.each} = ${total(state)}`

export const goalTypes = ['groups', 'each', 'total']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'groups': return state.groups === goal.value
    case 'each': return state.each === goal.value
    case 'total': return total(state) === goal.value
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'groups', 0, 10, { optional: true })
  checkInt(errors, props, 'each', 0, 10, { optional: true })
  checkInt(errors, props, 'min', 0, 10, { optional: true })
  checkInt(errors, props, 'max', 1, 10, { optional: true })
  checkOneOf(errors, props, 'shape', ['circle', 'star', 'square', 'apple', 'fish'])
  return errors
}
