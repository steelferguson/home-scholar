// Coin tray logic. Coins are cents: 1 penny, 5 nickel, 10 dime, 25 quarter.
// `make` mode: tap coins in the bank to put them in the tray.
// `count` mode: the tray is set; tap each coin to count it, biggest first.
import { checkInt, checkOneOf } from '../util.js'

export const COIN_VALUES = [25, 10, 5, 1]
export const COIN_NAMES = { 1: 'penny', 5: 'nickel', 10: 'dime', 25: 'quarter', 100: 'dollar' }
export const MAX_COINS = 20

export const isCoin = v => COIN_VALUES.includes(v)

export function initTray({ start = [] } = {}) {
  return { tray: start.filter(isCoin), counted: [] }
}

export const total = state => state.tray.reduce((a, b) => a + b, 0)

export function addCoin(state, value, { max = MAX_COINS } = {}) {
  if (!isCoin(value) || state.tray.length >= max) return state
  return { ...state, tray: [...state.tray, value] }
}

export function removeCoin(state, index) {
  if (index < 0 || index >= state.tray.length) return state
  return { ...state, tray: state.tray.filter((_, i) => i !== index), counted: [] }
}

// Count mode: tap the coin at `index` to count it next.
export function countCoin(state, index) {
  if (index < 0 || index >= state.tray.length || state.counted.includes(index)) return state
  return { ...state, counted: [...state.counted, index] }
}

export const countedTotal = state => state.counted.reduce((n, i) => n + state.tray[i], 0)
export const allCounted = state => state.tray.length > 0 && state.counted.length === state.tray.length

// Running totals for a list of coins: [25, 10, 5, 1] -> [25, 35, 40, 41].
export function runningTotals(coins) {
  let sum = 0
  return coins.map(c => (sum += c))
}

// Did he count biggest coins first? (Each coin is no bigger than the one before.)
export const biggestFirst = coins => coins.every((c, i) => i === 0 || c <= coins[i - 1])

// The fewest coins that make `amount` from the kinds allowed. Greedy works
// for US coins.
export function fewestCoins(amount, kinds = COIN_VALUES) {
  const out = []
  let left = amount
  for (const c of [...kinds].sort((a, b) => b - a)) while (left >= c) { out.push(c); left -= c }
  return left === 0 ? out : null
}

export const cents = n => `${n}¢`
export const dollars = n => `$${(n / 100).toFixed(2)}`

export const goalTypes = ['amount', 'fewest', 'counted']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'amount': return total(state) === goal.value
    case 'fewest': {
      const best = fewestCoins(goal.value, goal.kinds || COIN_VALUES)
      return total(state) === goal.value && Boolean(best) && state.tray.length === best.length
    }
    case 'counted': return allCounted(state)
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['make', 'count'])
  checkInt(errors, props, 'max', 1, MAX_COINS, { optional: true })
  if (props.coins !== undefined && (!Array.isArray(props.coins) || !props.coins.length || props.coins.some(c => !isCoin(c)))) errors.push('coins must be a list of 1, 5, 10, 25')
  if (props.start !== undefined && (!Array.isArray(props.start) || props.start.some(c => !isCoin(c)) || props.start.length > MAX_COINS)) errors.push('start must be a list of coins (1, 5, 10, 25), at most 20')
  if (props.mode === 'count' && !(props.start || []).length) errors.push('count mode needs start coins')
  return errors
}

export function goalReachable(goal, props = {}) {
  const kinds = props.coins || COIN_VALUES
  const max = props.max ?? MAX_COINS
  if (goal.type === 'counted') return props.mode === 'count'
  if (props.mode === 'count') return false
  const startTotal = (props.start || []).reduce((a, b) => a + b, 0)
  if (goal.type === 'amount' || goal.type === 'fewest') {
    const best = fewestCoins(goal.value, goal.kinds || kinds)
    return startTotal === 0 && Boolean(best) && best.length <= max && best.every(c => kinds.includes(c))
  }
  return false
}
