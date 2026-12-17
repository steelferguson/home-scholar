// Life cycle logic: put the stages around a circle in order. The first
// stage is placed for the child (given: 1) unless the lesson says 0.
import { initOrder, place, mixedOrder } from './order.js'
import { checkCard } from './sortBins.js'

export { mixedOrder }

export const initCycle = (props = {}) => initOrder(props.given ?? 1)
export const placeStage = (state, i, stages) => place(state, i, stages.length)

// Where slot i sits on a circle of n slots (first at the top, clockwise).
export function slotPosition(i, n, cx, cy, r) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

export const goalTypes = ['ordered']
export const goalMet = (goal, state) => goal?.type === 'ordered' && Boolean(state?.n) && state.placed.length === state.n

export function validate(props = {}) {
  const errors = []
  const stages = props.stages
  if (!Array.isArray(stages) || stages.length < 3 || stages.length > 5) errors.push('stages must be 3 to 5 stages')
  else stages.forEach((s, i) => checkCard(errors, s, `stage ${i + 1}`))
  if (props.given !== undefined && (!Number.isInteger(props.given) || props.given < 0 || props.given > 1)) errors.push('given must be 0 or 1')
  return errors
}
