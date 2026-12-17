// Who does it: match each person or job on the left to a place, level of
// government or task on the right. Pure, no DOM.
import { seededShuffle, seedFrom, isNonEmptyString } from './shared.js'

export const SETS = {
  leaders: {
    leftTitle: 'Leader',
    rightTitle: 'Leads a...',
    pairs: [
      { left: { label: 'Mayor', emoji: '🏢' }, right: { label: 'City or town', emoji: '🏘️' } },
      { left: { label: 'Governor', emoji: '🏛️' }, right: { label: 'State, like Texas', emoji: '⭐' } },
      { left: { label: 'President', emoji: '🦅' }, right: { label: 'Country, the United States', emoji: '🇺🇸' } },
    ],
  },
  helpers: {
    leftTitle: 'Helper',
    rightTitle: 'What they do',
    pairs: [
      { left: { label: 'Firefighter', emoji: '🚒' }, right: { label: 'Puts out fires', emoji: '🔥' } },
      { left: { label: 'Police officer', emoji: '👮' }, right: { label: 'Keeps people safe', emoji: '🚓' } },
      { left: { label: 'Mail carrier', emoji: '📬' }, right: { label: 'Brings letters', emoji: '✉️' } },
      { left: { label: 'Doctor', emoji: '🩺' }, right: { label: 'Helps sick people', emoji: '🤒' } },
      { left: { label: 'Librarian', emoji: '📚' }, right: { label: 'Helps you find books', emoji: '📖' } },
    ],
  },
}

export function resolve(props = {}) {
  const base = SETS[props.set] || {}
  const pairs = Array.isArray(props.pairs) ? props.pairs : base.pairs || []
  return { pairs, leftTitle: props.leftTitle ?? base.leftTitle ?? '', rightTitle: props.rightTitle ?? base.rightTitle ?? '' }
}

// Right column order: fixed per set, never lined up with the left.
export const rightOrder = pairs => seededShuffle(pairs.map((_, i) => i), seedFrom(pairs.map(p => p?.right?.label).join('|')))

export const initMatch = (count = 0) => ({ count, matched: [], left: null, right: null, last: null })

function check(state) {
  if (state.left === null || state.right === null) return state
  const right = state.left === state.right
  return {
    ...state,
    matched: right ? [...state.matched, state.left] : state.matched,
    left: null,
    right: null,
    last: { left: state.left, right: state.right, ok: right },
  }
}

export function pickLeft(state, i) {
  if (state.matched.includes(i)) return state
  return check({ ...state, left: i, last: null })
}
export function pickRight(state, j) {
  if (state.matched.includes(j)) return state
  return check({ ...state, right: j, last: null })
}

export const goalTypes = ['matched']
export const goalMet = (goal, state) => goal?.type === 'matched' && Boolean(state) && state.count > 0 && state.matched.length >= state.count

export function validate(props = {}) {
  const errors = []
  if (props.set !== undefined && !SETS[props.set]) errors.push(`set must be one of ${Object.keys(SETS).join(', ')}`)
  if (props.set === undefined && props.pairs === undefined) errors.push('give a set or pairs')
  const { pairs } = resolve(props)
  if (pairs.length < 2 || pairs.length > 6) errors.push('pairs must be 2 to 6')
  pairs.forEach((p, i) => {
    if (!isNonEmptyString(p?.left?.label) || !isNonEmptyString(p?.right?.label)) errors.push(`pairs[${i}] needs left.label and right.label`)
  })
  return errors
}
