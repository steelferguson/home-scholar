// Sort bins logic: tap a card, then tap the bin it belongs in. A card only
// goes in the right bin; a wrong bin wiggles and the card stays picked.
import { PIC_NAMES } from './pics.js'

export function initSort(props = {}) {
  const n = Array.isArray(props.cards) ? props.cards.length : 0
  return { placed: Array(n).fill(null), selected: null, misses: 0, last: null }
}

export function select(state, i) {
  if (i < 0 || i >= state.placed.length || state.placed[i] !== null) return state
  if (state.selected === i) return state // tapping the picked card again keeps it picked
  return { ...state, selected: i, last: null }
}

export function drop(state, binId, cards) {
  const i = state.selected
  if (i === null || state.placed[i] !== null) return state
  if (cards[i].bin === binId) {
    const placed = state.placed.slice()
    placed[i] = binId
    return { ...state, placed, selected: null, last: { card: i, bin: binId, ok: true } }
  }
  return { ...state, misses: state.misses + 1, last: { card: i, bin: binId, ok: false } }
}

export const sortedCount = state => state.placed.filter(b => b !== null).length
export const allSorted = state => state.placed.length > 0 && state.placed.every(b => b !== null)
export const inBin = (state, binId) => state.placed.map((b, i) => (b === binId ? i : -1)).filter(i => i >= 0)

export const goalTypes = ['all-sorted', 'sorted']
export function goalMet(goal, state) {
  if (!Array.isArray(state?.placed)) return false
  if (goal?.type === 'all-sorted') return allSorted(state)
  if (goal?.type === 'sorted') return sortedCount(state) >= goal.value
  return false
}

export function checkCard(errors, card, where) {
  if (!card || typeof card.label !== 'string' || !card.label) errors.push(`${where} needs a label`)
  if (card?.pic !== undefined && !PIC_NAMES.includes(card.pic)) errors.push(`${where} pic must be one of ${PIC_NAMES.join(', ')}`)
}

export function validate(props = {}) {
  const errors = []
  const bins = props.bins
  if (!Array.isArray(bins) || bins.length < 2 || bins.length > 4) errors.push('bins must be 2 to 4 bins')
  const ids = Array.isArray(bins) ? bins.map(b => b?.id) : []
  if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string')) errors.push('bin ids must be unique strings')
  if (Array.isArray(bins)) bins.forEach((b, i) => { if (!b?.label) errors.push(`bin ${i + 1} needs a label`) })
  const cards = props.cards
  if (!Array.isArray(cards) || cards.length < 2 || cards.length > 12) errors.push('cards must be 2 to 12 cards')
  else cards.forEach((c, i) => {
    checkCard(errors, c, `card ${i + 1}`)
    if (!ids.includes(c?.bin)) errors.push(`card ${i + 1} bin must be one of the bin ids`)
  })
  return errors
}
