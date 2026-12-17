// Compare two numbers with >, < or =. The first place (from the left) where
// the digits differ decides it, so the widget points that place out.
import { checkInt } from '../util.js'
import { placeDigits } from '../../../../../lib/mathgen/item.js'

export const SYMBOLS = ['<', '=', '>']
export const SYMBOL_WORDS = { '<': 'is less than', '=': 'is equal to', '>': 'is greater than' }
const ORDER = ['thousands', 'hundreds', 'tens', 'ones']

export const answerFor = (a, b) => (a < b ? '<' : a > b ? '>' : '=')

// The biggest place where the digits differ, or null when the numbers match.
export function firstDifferentPlace(a, b) {
  const da = placeDigits(a), db = placeDigits(b)
  return ORDER.find(p => da[p] !== db[p]) ?? null
}

// Places worth showing for this pair (thousands only when one has it).
export const placesFor = (a, b) => (Math.max(a, b) >= 1000 ? ORDER : Math.max(a, b) >= 100 ? ORDER.slice(1) : ORDER.slice(2))

export const initCompare = () => ({ picked: null, wrong: [], solved: false })

export function pick(state, symbol, { a, b }) {
  if (state.solved || !SYMBOLS.includes(symbol)) return state
  if (symbol === answerFor(a, b)) return { ...state, picked: symbol, solved: true }
  return { ...state, picked: symbol, wrong: state.wrong.includes(symbol) ? state.wrong : [...state.wrong, symbol] }
}

export const goalTypes = ['solved']

export function goalMet(goal, state) {
  return goal?.type === 'solved' && Boolean(state?.solved)
}

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'a', 0, 1200)
  checkInt(errors, props, 'b', 0, 1200)
  return errors
}

export const goalReachable = goal => goal.type === 'solved'
