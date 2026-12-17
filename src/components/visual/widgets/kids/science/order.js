// Shared logic for "put these in order" science widgets (food chain, life
// cycle). Pure, no DOM. The child taps a card; it goes in the next empty
// slot only when it is the right one, so a wrong tap never has to be undone.

// A fixed mixed-up order for the pool of cards, the same every time a
// lesson is opened, and never already in the right order.
export function mixedOrder(n, given = 0) {
  const rest = Array.from({ length: n - given }, (_, i) => given + i)
  if (rest.length < 2) return rest
  // Deal from both ends: 0, last, 1, last-1 ... then rotate by one.
  const dealt = []
  let lo = 0, hi = rest.length - 1
  while (lo <= hi) {
    dealt.push(rest[hi--])
    if (lo <= hi) dealt.push(rest[lo++])
  }
  const sorted = dealt.every((v, i) => i === 0 || v > dealt[i - 1])
  return sorted ? [...dealt.slice(1), dealt[0]] : dealt
}

export function initOrder(given = 0) {
  return { placed: Array.from({ length: given }, (_, i) => i), tries: 0, wrong: null }
}

// Tap card i. It is placed only if it is the next one in the order.
export function place(state, i, n) {
  if (state.placed.includes(i) || state.placed.length >= n) return state
  if (i === state.placed.length) return { ...state, placed: [...state.placed, i], wrong: null }
  return { ...state, tries: state.tries + 1, wrong: i }
}

export const isOrdered = (state, n) => state.placed.length === n
