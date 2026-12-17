// Label diagram logic. mode "label": tap a numbered spot, then tap its name.
// mode "find": the widget names a part, the child taps where it is.
import { DIAGRAMS } from './diagrams.js'
import { checkOneOf } from '../util.js'

export function spotsInPlay(props = {}) {
  const d = DIAGRAMS[props.diagram]
  if (!d) return []
  if (!Array.isArray(props.parts)) return d.spots
  return props.parts.map(id => d.spots.find(s => s.id === id)).filter(Boolean)
}

// Names to choose from: every part in play plus any distractors, in ABC
// order so the order never gives the answer away.
export function labelChoices(props = {}) {
  const names = [...spotsInPlay(props).map(s => s.label), ...(props.distractors || [])]
  return [...new Set(names)].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
}

export const initLabels = () => ({ done: [], active: null, misses: 0, wrong: null })

export function target(state, props) {
  const spots = spotsInPlay(props)
  return spots[state.done.length]?.id ?? null
}

export function tapSpot(state, id, props = {}) {
  if (state.done.includes(id)) return state.active === null ? state : { ...state, active: null, wrong: null }
  if ((props.mode ?? 'label') === 'find') {
    const want = target(state, props)
    if (!want) return state
    if (id === want) return { ...state, done: [...state.done, id], wrong: null }
    return { ...state, misses: state.misses + 1, wrong: id }
  }
  return { ...state, active: id, wrong: null }
}

export function chooseLabel(state, label, props = {}) {
  if (state.active === null) return state
  const spot = spotsInPlay(props).find(s => s.id === state.active)
  if (spot && spot.label === label) return { ...state, done: [...state.done, spot.id], active: null, wrong: null }
  return { ...state, misses: state.misses + 1, wrong: label }
}

export const goalTypes = ['done', 'count']
export function goalMet(goal, state) {
  if (!state?.done || !state.n) return false
  if (goal?.type === 'done') return state.done.length >= state.n
  if (goal?.type === 'count') return state.done.length >= goal.value
  return false
}

export function validate(props = {}) {
  const errors = []
  const d = DIAGRAMS[props.diagram]
  if (!d) errors.push(`diagram must be one of ${Object.keys(DIAGRAMS).join(', ')}`)
  checkOneOf(errors, props, 'mode', ['label', 'find'])
  if (props.parts !== undefined) {
    if (!Array.isArray(props.parts) || props.parts.length < 2) errors.push('parts must list at least 2 spot ids')
    else {
      if (new Set(props.parts).size !== props.parts.length) errors.push('parts repeat')
      if (d) props.parts.forEach(id => { if (!d.spots.some(s => s.id === id)) errors.push(`part ${id} is not on the ${props.diagram} diagram`) })
    }
  }
  if (props.distractors !== undefined) {
    if (!Array.isArray(props.distractors) || props.distractors.some(x => typeof x !== 'string' || !x)) errors.push('distractors must be words')
    else if (d && props.distractors.some(x => d.spots.some(s => s.label === x))) errors.push('a distractor cannot be a real label on this diagram')
  }
  return errors
}
