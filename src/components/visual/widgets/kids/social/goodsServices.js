// Goods and services, producers and consumers, needs and wants (sort mode),
// and a tiny shop with a saving jar (shop mode). Pure, no DOM.
import { initSort, choose, validateSort, goalMet as sortGoalMet } from './sort.js'
import { isNonEmptyString } from './shared.js'
import { checkInt, checkOneOf } from '../util.js'

export { initSort, choose }

export const KINDS = {
  'good-service': {
    bins: [
      { id: 'good', label: 'Good', emoji: '📦', note: 'a thing you can touch' },
      { id: 'service', label: 'Service', emoji: '🤝', note: 'work someone does for you' },
    ],
    items: [
      { label: 'An apple', emoji: '🍎', bin: 'good' },
      { label: 'A haircut', emoji: '💇', bin: 'service', why: 'Someone does work for you.' },
      { label: 'A toy car', emoji: '🚗', bin: 'good' },
      { label: 'A dentist cleans your teeth', emoji: '🦷', bin: 'service', why: 'The dentist does work for you.' },
      { label: 'A book', emoji: '📕', bin: 'good' },
      { label: 'A car wash', emoji: '🧽', bin: 'service', why: 'Someone washes the car for you.' },
    ],
  },
  'producer-consumer': {
    bins: [
      { id: 'producer', label: 'Producer', emoji: '🧑‍🌾', note: 'makes, grows or does it' },
      { id: 'consumer', label: 'Consumer', emoji: '🛒', note: 'buys or uses it' },
    ],
    items: [
      { label: 'A farmer grows corn', emoji: '🌽', bin: 'producer' },
      { label: 'A family buys corn at the store', emoji: '🛍️', bin: 'consumer' },
      { label: 'A baker makes bread', emoji: '🍞', bin: 'producer' },
      { label: 'A boy eats a sandwich', emoji: '🥪', bin: 'consumer' },
      { label: 'A barber cuts hair', emoji: '💈', bin: 'producer', why: 'The barber does the work. That is producing a service.' },
      { label: 'A girl gets a haircut', emoji: '💇', bin: 'consumer', why: 'She uses the service.' },
    ],
  },
  'need-want': {
    bins: [
      { id: 'need', label: 'Need', emoji: '🏠', note: 'you must have it to live' },
      { id: 'want', label: 'Want', emoji: '🎈', note: 'nice to have' },
    ],
    items: [
      { label: 'Food', emoji: '🍲', bin: 'need' },
      { label: 'A video game', emoji: '🎮', bin: 'want' },
      { label: 'Water', emoji: '💧', bin: 'need' },
      { label: 'Candy', emoji: '🍭', bin: 'want' },
      { label: 'A home', emoji: '🏠', bin: 'need' },
      { label: 'A toy robot', emoji: '🤖', bin: 'want' },
      { label: 'Warm clothes', emoji: '🧥', bin: 'need' },
    ],
  },
}

export function sortSetup(props = {}) {
  const preset = KINDS[props.kind] || KINDS['good-service']
  return { bins: props.bins || preset.bins, items: props.items || preset.items }
}

// ---------- shop ----------

export const money = (n, unit = 'dollar') => (unit === 'cent' ? `${n}¢` : `$${n}`)

export const initShop = (budget = 5, jar = 0) => ({ left: budget, basket: [], jar, deposits: 0, withdrawals: 0, last: null })

export function buy(state, id, items = []) {
  const item = items.find(it => it.id === id)
  if (!item) return state
  if (state.basket.includes(id)) return { ...state, left: state.left + item.price, basket: state.basket.filter(x => x !== id), last: { id, action: 'return' } }
  if (item.price > state.left) return { ...state, last: { id, action: 'too-much' } }
  return { ...state, left: state.left - item.price, basket: [...state.basket, id], last: { id, action: 'buy' } }
}

export function deposit(state) {
  if (state.left <= 0) return state
  return { ...state, left: state.left - 1, jar: state.jar + 1, deposits: state.deposits + 1, last: { action: 'deposit' } }
}

export function withdraw(state) {
  if (state.jar <= 0) return state
  return { ...state, left: state.left + 1, jar: state.jar - 1, withdrawals: state.withdrawals + 1, last: { action: 'withdraw' } }
}

export const goalTypes = ['sorted', 'bought', 'saved', 'withdrew']
export function goalMet(goal, state) {
  if (!goal || !state) return false
  if (goal.type === 'sorted') return sortGoalMet(goal, state)
  if (!Array.isArray(state.basket)) return false
  if (goal.type === 'bought') {
    if (goal.item) return state.basket.includes(goal.item)
    return state.basket.length >= (goal.count ?? 1)
  }
  if (goal.type === 'saved') return state.jar >= (goal.value ?? 1)
  if (goal.type === 'withdrew') return state.withdrawals >= (goal.value ?? 1)
  return false
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['sort', 'shop'])
  if (props.mode === 'shop') {
    checkInt(errors, props, 'budget', 1, 100)
    checkInt(errors, props, 'jarStart', 0, 100, { optional: true })
    if (props.jar !== undefined && typeof props.jar !== 'boolean') errors.push('jar must be true or false')
    checkOneOf(errors, props, 'unit', ['dollar', 'cent'])
    const items = props.items
    if (!Array.isArray(items) || items.length < 1 || items.length > 6) errors.push('shop items must be 1 to 6')
    else items.forEach((it, i) => {
      if (!isNonEmptyString(it?.id) || !isNonEmptyString(it?.label)) errors.push(`items[${i}] needs id and label`)
      if (!Number.isInteger(it?.price) || it.price < 1 || it.price > 100) errors.push(`items[${i}] price must be 1 to 100`)
    })
    if (Array.isArray(items) && items.length && Number.isInteger(props.budget) && !items.some(it => it.price <= props.budget)) errors.push('at least one item must fit the budget')
  } else {
    checkOneOf(errors, props, 'kind', Object.keys(KINDS))
    errors.push(...validateSort(sortSetup(props)))
  }
  return errors
}
