// Food chain logic: put living things in order so each arrow points from
// food to the one that eats it, then say which are producers and consumers.
import { initOrder, place, isOrdered, mixedOrder } from './order.js'
import { checkCard } from './sortBins.js'

export const ROLES = ['sun', 'producer', 'consumer']
export { mixedOrder }

export function needsLabel(chain = []) {
  return chain.map((c, i) => (c?.role === 'producer' || c?.role === 'consumer' ? i : -1)).filter(i => i >= 0)
}

export function initChain(props = {}) {
  return { ...initOrder(props.given ?? 0), labels: {}, asking: null }
}

export function placeLink(state, i, chain) {
  return place(state, i, chain.length)
}

// The next thing to label once the chain is in order (null when all done).
export function nextToLabel(state, chain, labelRoles = true) {
  if (!labelRoles || !isOrdered(state, chain.length)) return null
  return needsLabel(chain).find(i => !state.labels[i]) ?? null
}

export function labelRole(state, i, role, chain) {
  if (state.labels[i] || !chain[i]) return state
  if (chain[i].role === role) return { ...state, labels: { ...state.labels, [i]: role }, wrong: null }
  return { ...state, tries: state.tries + 1, wrong: `role-${i}` }
}

export const goalTypes = ['ordered', 'labeled']
export function goalMet(goal, state) {
  if (!state?.placed || !state.n) return false
  const ordered = state.placed.length === state.n
  if (goal?.type === 'ordered') return ordered
  if (goal?.type === 'labeled') return ordered && (state.toLabel || []).every(i => state.labels[i])
  return false
}

export function validate(props = {}) {
  const errors = []
  const chain = props.chain
  if (!Array.isArray(chain) || chain.length < 3 || chain.length > 5) errors.push('chain must be 3 to 5 links')
  else chain.forEach((c, i) => {
    checkCard(errors, c, `link ${i + 1}`)
    if (c?.role !== undefined && !ROLES.includes(c.role)) errors.push(`link ${i + 1} role must be ${ROLES.join(', ')}`)
    if (c?.role === 'sun' && i !== 0) errors.push('the sun can only be first')
  })
  if (props.given !== undefined && (!Number.isInteger(props.given) || props.given < 0 || props.given > 1)) errors.push('given must be 0 or 1')
  return errors
}
