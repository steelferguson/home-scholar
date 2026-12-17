// Sorting logic for social-sort (and the sort mode of goods-services): one
// card at a time, the child taps the bin it belongs in. Pure, no DOM.
import { isNonEmptyString } from './shared.js'

export const initSort = (count = 0) => ({ count, index: 0, sorted: [], last: null })

export function choose(state, binId, items = []) {
  if (state.index >= items.length) return state
  const item = items[state.index]
  const right = item.bin === binId
  return {
    ...state,
    index: state.index + (right ? 1 : 0),
    sorted: right ? [...state.sorted, { index: state.index, bin: binId }] : state.sorted,
    last: { index: state.index, bin: binId, right },
  }
}

export const goalTypes = ['sorted']
export const goalMet = (goal, state) => goal?.type === 'sorted' && Boolean(state) && state.count > 0 && state.index >= state.count

export function validateSort({ bins, items } = {}) {
  const errors = []
  if (!Array.isArray(bins) || bins.length < 2 || bins.length > 3) errors.push('bins must be 2 or 3')
  else bins.forEach((b, i) => { if (!isNonEmptyString(b?.id) || !isNonEmptyString(b?.label)) errors.push(`bins[${i}] needs id and label`) })
  const ids = new Set((bins || []).map(b => b?.id))
  if (!Array.isArray(items) || items.length < 3 || items.length > 12) errors.push('items must be 3 to 12')
  else items.forEach((it, i) => {
    if (!isNonEmptyString(it?.label)) errors.push(`items[${i}] needs a label`)
    if (!ids.has(it?.bin)) errors.push(`items[${i}] bin ${it?.bin} is not one of the bins`)
  })
  return errors
}

export const validate = props => validateSort(props)
