// Timeline logic: put events in order, earliest first. Pure, no DOM.
import { seededShuffle, seedFrom, isNonEmptyString } from './shared.js'
import { checkOneOf } from '../util.js'

export const TIMES = ['past', 'present', 'future']

// The order the cards sit in the tray: fixed for a given set of events, and
// never already in the right order.
export function trayOrder(events = []) {
  return seededShuffle(events.map((_, i) => i), seedFrom(events.map(e => e?.label).join('|')))
}

export const initTimeline = (count, mode = 'order') => ({ placed: mode === 'show' ? count : 0, count, heard: [], last: null })

// The child taps a card in the tray. Right when it is the next event.
export function place(state, index) {
  if (state.placed >= state.count) return state
  const right = index === state.placed
  return { ...state, placed: state.placed + (right ? 1 : 0), last: { index, right } }
}

// Show mode: tapping an event on the line reads it.
export function hear(state, index) {
  if (state.heard.includes(index)) return { ...state, last: { index, right: true } }
  return { ...state, heard: [...state.heard, index], last: { index, right: true } }
}

export const goalTypes = ['ordered', 'heard']
export function goalMet(goal, state) {
  if (!goal || !state) return false
  if (goal.type === 'ordered') return state.count > 0 && state.placed >= state.count
  if (goal.type === 'heard') return state.heard.length >= (goal.value ?? state.count)
  return false
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['order', 'show'])
  const events = props.events
  if (!Array.isArray(events) || events.length < 3 || events.length > 6) errors.push('events must be a list of 3 to 6')
  else {
    events.forEach((e, i) => { if (!isNonEmptyString(e?.label)) errors.push(`events[${i}] needs a label`) })
    if (new Set(events.map(e => e?.label)).size !== events.length) errors.push('event labels must be different')
    if (props.zones) {
      const t = events.map(e => TIMES.indexOf(e?.time))
      if (t.some(x => x < 0)) errors.push('with zones, every event needs time: past, present or future')
      else if (t.some((x, i) => i > 0 && x < t[i - 1])) errors.push('with zones, events must go past, then present, then future')
    }
  }
  return errors
}
