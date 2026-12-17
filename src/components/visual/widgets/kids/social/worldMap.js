// World map logic: which regions a view has, what a tap means, find mode.
import { VIEWS } from './geo.js'
import { pointInPolygon } from './shared.js'
import { checkOneOf } from '../util.js'

export const MODES = ['learn', 'find']

// The tappable regions of a view: land first, then water.
export function regions(viewId = 'world') {
  const view = VIEWS[viewId] || VIEWS.world
  return [
    ...view.continents.map(r => ({ ...r, kind: 'land' })),
    ...view.oceans.map(r => ({ ...r, kind: 'water' })),
  ]
}

export function regionName(viewId, id) {
  return regions(viewId).find(r => r.id === id)?.name ?? ''
}

// Which regions are shown as choices: `show` is "land", "water" or "all".
export function choices(viewId = 'world', show = 'all') {
  return regions(viewId).filter(r => show === 'all' || r.kind === show)
}

// Which region holds a [lon, lat] point (land wins over water, and a region
// drawn inside another, like Texas inside the United States, wins over it).
// Returns the ids it counts as, most specific first.
export function regionsAt(viewId, point) {
  const list = regions(viewId)
  const hit = r => r.shapes.some(shape => pointInPolygon(point, shape))
  const land = list.filter(r => r.kind === 'land' && hit(r))
  if (land.length) {
    const inner = land.find(r => r.inside) || land[0]
    return inner.inside ? [inner.id, inner.inside] : [inner.id]
  }
  const water = list.filter(r => r.kind === 'water' && hit(r))
  return water.length ? [water[water.length - 1].id] : []
}

// A tap names one region; the ids it counts as are that region and the one
// it sits inside (tapping Texas also counts as tapping the United States).
export function idsFor(viewId, id) {
  const r = regions(viewId).find(x => x.id === id)
  if (!r) return []
  return r.inside ? [r.id, r.inside] : [r.id]
}

export const initWorld = () => ({ tapped: [], found: 0, done: false, last: null })

export function tap(state, id, { view = 'world', mode = 'learn', targets = [] } = {}) {
  const ids = idsFor(view, id)
  if (!ids.length) return state
  const tapped = state.tapped.includes(id) ? state.tapped : [...state.tapped, id]
  if (mode !== 'find') return { ...state, tapped, last: { id, right: true } }
  if (state.found >= targets.length) return state
  const right = ids.includes(targets[state.found])
  const found = state.found + (right ? 1 : 0)
  return { ...state, tapped, found, done: found >= targets.length, last: { id, right, target: targets[state.found] } }
}

export const finished = (state, targets = []) => state.found >= targets.length

export const goalTypes = ['found', 'tapped']
export function goalMet(goal, state) {
  if (!goal || !state) return false
  if (goal.type === 'found') return state.done === true
  if (goal.type === 'tapped') {
    if (Array.isArray(goal.ids)) return goal.ids.every(id => state.tapped.includes(id))
    return state.tapped.length >= (goal.value ?? 1)
  }
  return false
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'view', Object.keys(VIEWS))
  checkOneOf(errors, props, 'mode', MODES)
  checkOneOf(errors, props, 'show', ['land', 'water', 'all'])
  const view = props.view || 'world'
  const ids = new Set(regions(view).map(r => r.id))
  if (props.mode === 'find') {
    if (!Array.isArray(props.targets) || props.targets.length === 0) errors.push('find mode needs targets')
    else props.targets.forEach(t => { if (!ids.has(t)) errors.push(`unknown target ${t} for view ${view}`) })
  }
  if (props.highlight !== undefined && !ids.has(props.highlight)) errors.push(`unknown highlight ${props.highlight}`)
  return errors
}
