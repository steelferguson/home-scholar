// Symbols of the United States and Texas, as flip cards: the picture and
// name on the front, what it stands for on the back. Pure, no DOM.
import { isNonEmptyString } from './shared.js'

export const SYMBOLS = {
  'us-flag': {
    name: 'The United States flag',
    meaning: 'It has 13 stripes for the first 13 colonies and 50 stars for the 50 states.',
  },
  'texas-flag': {
    name: 'The Texas flag',
    meaning: 'It is called the Lone Star Flag. Blue stands for loyalty, white for purity, and red for bravery.',
  },
  'liberty-bell': {
    name: 'The Liberty Bell',
    meaning: 'An old bell in Philadelphia with a big crack. It stands for freedom.',
  },
  'statue-of-liberty': {
    name: 'The Statue of Liberty',
    emoji: '🗽',
    meaning: 'A gift from France that stands in New York Harbor. She holds up a torch. She stands for freedom and welcomes people.',
  },
  alamo: {
    name: 'The Alamo',
    meaning: 'An old mission in San Antonio. In 1836, brave Texans fought a battle there. It stands for courage.',
  },
  'bald-eagle': {
    name: 'The bald eagle',
    emoji: '🦅',
    meaning: 'The national bird of the United States. It stands for strength and freedom.',
  },
  bluebonnet: {
    name: 'The bluebonnet',
    meaning: 'The state flower of Texas. Fields of them bloom blue in the spring.',
  },
  'lone-star': {
    name: 'The Lone Star',
    meaning: 'Texas is called the Lone Star State. The one star reminds us that Texas was once its own country.',
  },
  mockingbird: {
    name: 'The mockingbird',
    emoji: '🐦',
    meaning: 'The state bird of Texas. It can copy the songs of other birds.',
  },
}

// A card is a symbol id, or your own { name, meaning, emoji }.
export function cardInfo(card) {
  if (typeof card === 'string') return SYMBOLS[card] ? { id: card, ...SYMBOLS[card] } : null
  if (card && isNonEmptyString(card.name) && isNonEmptyString(card.meaning)) return { id: card.id || card.name, ...card }
  return null
}

export const initCards = (count = 0) => ({ count, flipped: [], open: [], last: null })

// Tap a card: it turns over (and back again). Every card that has been
// turned at least once counts toward the goal.
export function flip(state, i) {
  if (i < 0 || i >= state.count) return state
  const open = state.open.includes(i) ? state.open.filter(x => x !== i) : [...state.open, i]
  const flipped = state.flipped.includes(i) ? state.flipped : [...state.flipped, i]
  return { ...state, open, flipped, last: i }
}

export const goalTypes = ['all-flipped', 'flipped']
export function goalMet(goal, state) {
  if (!goal || !state) return false
  if (goal.type === 'all-flipped') return state.count > 0 && state.flipped.length >= state.count
  if (goal.type === 'flipped') return state.flipped.length >= (goal.value ?? 1)
  return false
}

export function validate(props = {}) {
  const errors = []
  if (!Array.isArray(props.cards) || props.cards.length < 1 || props.cards.length > 8) errors.push('cards must be 1 to 8')
  else props.cards.forEach((c, i) => { if (!cardInfo(c)) errors.push(`cards[${i}] is not a known symbol or a { name, meaning } card`) })
  return errors
}

// United States flag layout in a 190 x 100 box: 13 stripes (red first and
// last), a blue canton over the top 7 stripes, 50 stars in 9 rows of 6 and 5.
export function usFlagLayout() {
  const W = 190, H = 100, stripe = H / 13, cw = 76, ch = stripe * 7
  const stripes = Array.from({ length: 13 }, (_, i) => ({ y: i * stripe, h: stripe, color: i % 2 ? 'white' : 'red' }))
  const stars = []
  for (let r = 0; r < 9; r++) {
    const n = r % 2 ? 5 : 6
    for (let k = 0; k < n; k++) stars.push([((r % 2 ? 2 * k + 2 : 2 * k + 1) * cw) / 12, ((r + 1) * ch) / 10])
  }
  return { W, H, stripes, canton: { w: cw, h: ch }, stars }
}
