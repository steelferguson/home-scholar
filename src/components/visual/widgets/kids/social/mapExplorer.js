// Map explorer logic: legend, directions and the tap tasks. Pure, no DOM.
//
// A tap is a "hit" string: "place:<id>", "legend:<kind>", "title" or
// "compass:N" (E, S, W). A task's target says which hits count:
//   "<place id>"   that place            "kind:<kind>"   any place of that kind
//   "legend"       any legend entry      "legend:<kind>" that legend entry
//   "compass"      any compass letter    "compass:N"     that letter
//   "title"        the map title
import { MAPS, KINDS } from './maps.js'
import { isNonEmptyString } from './shared.js'
import { checkOneOf } from '../util.js'

export const getMap = id => MAPS[id] || MAPS.town

// Legend entries: every kind on the map, in the order it first appears,
// point places first, then lines.
export function legend(mapId) {
  const places = getMap(mapId).places
  const kinds = [...places.filter(p => !p.line), ...places.filter(p => p.line)].map(p => p.kind)
  return [...new Set(kinds)].map(kind => ({ kind, name: KINDS[kind] || kind }))
}

export const DIRECTIONS = { N: 'north', E: 'east', S: 'south', W: 'west' }

// The nearest place in a direction from another place: within about 35
// degrees of straight north (east, south, west). Lines (roads, rivers) do not count.
export function placeInDirection(mapId, ofId, dir) {
  const places = getMap(mapId).places.filter(p => !p.line)
  const from = places.find(p => p.id === ofId)
  if (!from) return null
  const ok = p => {
    const dx = p.x - from.x, dy = p.y - from.y
    const k = 0.7
    if (dir === 'N') return dy < 0 && Math.abs(dx) <= -dy * k
    if (dir === 'S') return dy > 0 && Math.abs(dx) <= dy * k
    if (dir === 'E') return dx > 0 && Math.abs(dy) <= dx * k
    if (dir === 'W') return dx < 0 && Math.abs(dy) <= -dx * k
    return false
  }
  const found = places.filter(p => p !== from && ok(p)).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
  return found[0]?.id ?? null
}

export function nameOfHit(mapId, hit) {
  const map = getMap(mapId)
  if (hit === 'title') return `the title: ${map.title}`
  if (hit === 'legend') return 'the legend'
  if (hit.startsWith('compass:')) return `${DIRECTIONS[hit.slice(8)]}`
  if (hit.startsWith('legend:')) return KINDS[hit.slice(7)] || hit.slice(7)
  if (hit.startsWith('place:')) return map.places.find(p => `place:${p.id}` === hit)?.name ?? ''
  return ''
}

export function matches(mapId, target, hit) {
  if (!isNonEmptyString(target) || !isNonEmptyString(hit)) return false
  if (target === 'title' || target === 'legend' || target === 'compass') return hit === target || hit.startsWith(`${target}:`)
  if (target.startsWith('legend:') || target.startsWith('compass:')) return hit === target
  if (target.startsWith('kind:')) {
    const place = getMap(mapId).places.find(p => `place:${p.id}` === hit)
    return Boolean(place && place.kind === target.slice(5))
  }
  return hit === `place:${target}`
}

export const initMap = () => ({ task: 0, done: false, tapped: [], last: null })

export function tapHit(state, hit, { map = 'town', tasks = [] } = {}) {
  const tapped = state.tapped.includes(hit) ? state.tapped : [...state.tapped, hit]
  if (!tasks.length) return { ...state, tapped, last: { hit, right: true } }
  if (state.done) return state
  const right = matches(map, tasks[state.task].target, hit)
  const task = state.task + (right ? 1 : 0)
  return { ...state, tapped, task, done: task >= tasks.length, last: { hit, right } }
}

export const goalTypes = ['done', 'tapped']
export function goalMet(goal, state) {
  if (!goal || !state) return false
  if (goal.type === 'done') return state.done === true
  if (goal.type === 'tapped') return state.tapped.length >= (goal.value ?? 1)
  return false
}

// Does some hit on this map satisfy the target? (so every task can be done)
export function reachable(mapId, target) {
  const map = getMap(mapId)
  const hits = ['title', ...Object.keys(DIRECTIONS).map(d => `compass:${d}`), ...legend(mapId).map(l => `legend:${l.kind}`), ...map.places.map(p => `place:${p.id}`)]
  return hits.some(h => matches(mapId, target, h))
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'map', Object.keys(MAPS))
  const mapId = props.map || 'town'
  if (props.tasks !== undefined) {
    if (!Array.isArray(props.tasks) || props.tasks.length === 0) errors.push('tasks must be a non-empty list')
    else props.tasks.forEach((t, i) => {
      if (!isNonEmptyString(t?.prompt)) errors.push(`tasks[${i}] needs a prompt`)
      if (!reachable(mapId, t?.target)) errors.push(`tasks[${i}] target ${t?.target} is not on the map`)
      if (t?.relation) {
        const { dir, of } = t.relation
        if (!DIRECTIONS[dir]) errors.push(`tasks[${i}] relation dir must be N, E, S or W`)
        else if (placeInDirection(mapId, of, dir) !== t.target) errors.push(`tasks[${i}]: ${placeInDirection(mapId, of, dir)} is ${DIRECTIONS[dir]} of ${of}, not ${t.target}`)
      }
    })
  }
  return errors
}
