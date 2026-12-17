// Base-ten blocks logic. Blocks are a flat list so every block keeps its id
// while it moves (the component animates position changes by id).
// kind: one | ten | hundred. color: the group it came from, or "new" for a
// block made by a trade. taken: crossed out by a take-away.
import { int, checkInt, checkOneOf } from './util.js'

export const KINDS = ['hundred', 'ten', 'one']
export const PLACE_VALUE = { hundred: 100, ten: 10, one: 1 }
const UP = { one: 'ten', ten: 'hundred' }
const DOWN = { ten: 'one', hundred: 'ten' }

export function initBaseTen({ start, groups } = {}) {
  const list = Array.isArray(groups) && groups.length ? groups.slice(0, 2) : [start || {}]
  const blocks = []
  let next = 0
  list.forEach((g, group) => {
    for (const [kind, key] of [['hundred', 'hundreds'], ['ten', 'tens'], ['one', 'ones']]) {
      for (let k = 0; k < Math.max(0, int(g[key])); k++) blocks.push({ id: `b${next++}`, kind, group, color: group, taken: false })
    }
  })
  const addends = list.map(g => int(g.hundreds) * 100 + int(g.tens) * 10 + int(g.ones))
  return { blocks, merged: list.length < 2, groups: list.length, addends, next, trades: 0, breaks: 0 }
}

const live = state => state.blocks.filter(b => !b.taken)
export const countOf = (state, kind) => live(state).filter(b => b.kind === kind).length
export const value = state => live(state).reduce((sum, b) => sum + PLACE_VALUE[b.kind], 0)
export const takenValue = state => state.blocks.filter(b => b.taken).reduce((sum, b) => sum + PLACE_VALUE[b.kind], 0)
export const groupValue = (state, group) => state.blocks.filter(b => b.group === group && !b.taken && b.color !== 'new').reduce((s, b) => s + PLACE_VALUE[b.kind], 0)

export const merge = state => (state.merged ? state : { ...state, merged: true })

// Ten loose blocks of a kind can be traded for one of the next kind up.
export const canBundle = (state, kind, { allowHundreds = false } = {}) =>
  state.merged && UP[kind] !== undefined && (kind !== 'ten' || allowHundreds) && countOf(state, kind) >= 10

// The ten blocks that a bundle of `kind` would use (the first ten live ones).
export const bundleIds = (state, kind) => live(state).filter(b => b.kind === kind).slice(0, 10).map(b => b.id)

export function bundle(state, kind, opts) {
  if (!canBundle(state, kind, opts)) return state
  const used = new Set(bundleIds(state, kind))
  const blocks = state.blocks.filter(b => !used.has(b.id))
  blocks.push({ id: `b${state.next}`, kind: UP[kind], group: -1, color: 'new', taken: false })
  return { ...state, blocks, next: state.next + 1, trades: state.trades + 1 }
}

// Break one ten into ten ones (or a hundred into ten tens).
export function breakBlock(state, id) {
  const target = state.blocks.find(b => b.id === id)
  if (!target || target.taken || !DOWN[target.kind]) return state
  const blocks = state.blocks.filter(b => b.id !== id)
  let next = state.next
  for (let k = 0; k < 10; k++) blocks.push({ id: `b${next++}`, kind: DOWN[target.kind], group: -1, color: 'new', taken: false })
  return { ...state, blocks, next, breaks: state.breaks + 1 }
}

// Take a block away, or put it back if it was already taken.
export function toggleTake(state, id) {
  if (!state.blocks.some(b => b.id === id)) return state
  return { ...state, blocks: state.blocks.map(b => (b.id === id ? { ...b, taken: !b.taken } : b)) }
}

export function addBlock(state, kind) {
  if (!PLACE_VALUE[kind]) return state
  return { ...state, blocks: [...state.blocks, { id: `b${state.next}`, kind, group: 0, color: 0, taken: false }], next: state.next + 1 }
}

export function removeBlock(state, id) {
  return { ...state, blocks: state.blocks.filter(b => b.id !== id) }
}

// Layout in SVG units. Rods are U wide and 10U tall, ones sit in rows of 5.
export const U = 18
const GAP = 6
export const ROD_W = U + GAP
export const ONES_COLS = 5

// Width of the mat: room for `maxTens` rods, five ones across and,
// when `hundreds` is on, a column of stacked flats.
export function matSize({ maxTens = 9, hundreds = false } = {}) {
  const hundredsW = hundreds ? 10 * U + 30 : 0
  const tensW = Math.max(3, maxTens) * ROD_W
  const onesW = ONES_COLS * (U + 4)
  const pad = 14
  return {
    hundredsX: pad,
    tensX: pad + hundredsW + (hundreds ? 18 : 0),
    onesX: pad + hundredsW + (hundreds ? 18 : 0) + tensW + 22,
    width: pad * 2 + hundredsW + (hundreds ? 18 : 0) + tensW + 22 + onesW,
    rowH: 10 * U + 26,
  }
}

// Top-left corner of mat row r. "stack" puts the two groups of an addition
// one above the other (phones); "side" puts them side by side (wider
// screens), and the merged mat is then centered so nothing changes scale.
export function rowOrigin(state, size, r, { y0 = 30, arrange = 'stack' } = {}) {
  if (arrange === 'side' && state.groups > 1) {
    return state.merged ? { x: (size.width + SIDE_GAP) / 2, y: y0 } : { x: r * (size.width + SIDE_GAP), y: y0 }
  }
  return { x: 0, y: y0 + r * (size.rowH + 34) }
}
export const SIDE_GAP = 30

// The whole drawing's size for an arrangement.
export function viewSize(state, size, { y0 = 30, arrange = 'stack' } = {}) {
  const rows = state.merged ? 1 : state.groups
  const matH = 10 * U + 12 // panel bottom edge below a row's top
  if (arrange === 'side' && state.groups > 1) return { width: 2 * size.width + SIDE_GAP, height: y0 + matH }
  return { width: size.width, height: y0 + (rows - 1) * (size.rowH + 34) + matH }
}

// Position of every block: { id: { x, y } }.
export function layout(state, size, y0 = 30, arrange = 'stack') {
  const pos = {}
  const rows = state.merged ? [state.blocks] : Array.from({ length: state.groups }, (_, g) => state.blocks.filter(b => b.group === g))
  rows.forEach((row, r) => {
    const { x: left, y: top } = rowOrigin(state, size, r, { y0, arrange })
    let h = 0, t = 0, o = 0
    for (const b of row) {
      if (b.kind === 'hundred') { pos[b.id] = { x: left + size.hundredsX + h * 10, y: top + h * 8 }; h++ }
      else if (b.kind === 'ten') { pos[b.id] = { x: left + size.tensX + t * ROD_W, y: top }; t++ }
      else { pos[b.id] = { x: left + size.onesX + (o % ONES_COLS) * (U + 4), y: top + 10 * U - U - Math.floor(o / ONES_COLS) * (U + 4) }; o++ }
    }
  })
  return { pos, ...viewSize(state, size, { y0, arrange }), rows: rows.length }
}

// Where the ten ones stand while they turn into a rod: a column in the
// place the new rod will be drawn.
export function bundleTarget(state, size, y0 = 30, arrange = 'stack') {
  const tens = countOf(state, 'ten') + state.blocks.filter(b => b.kind === 'ten' && b.taken).length
  const o = rowOrigin(state, size, 0, { y0, arrange })
  const x = o.x + size.tensX + tens * ROD_W
  return Array.from({ length: 10 }, (_, k) => ({ x, y: o.y + (9 - k) * U }))
}

export function sentence(state) {
  if (state.groups === 2) {
    const [a, b] = state.addends ?? [groupValue(state, 0), groupValue(state, 1)]
    return state.merged ? `${a} + ${b} = ${value(state)}` : `${a} + ${b}`
  }
  const taken = takenValue(state)
  const now = value(state)
  return taken ? `${now + taken} - ${taken} = ${now}` : `${now}`
}

export const goalTypes = ['value', 'trades', 'breaks', 'taken', 'merged', 'regrouped']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'value': return value(state) === goal.value
    case 'trades': return state.trades >= int(goal.value, 1)
    case 'breaks': return state.breaks >= int(goal.value, 1)
    case 'taken': return takenValue(state) === goal.value
    case 'merged': return state.merged
    case 'regrouped': return state.merged && countOf(state, 'one') < 10
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'mode', ['show', 'build', 'add', 'subtract'])
  const list = props.groups ?? [props.start ?? {}]
  if (!Array.isArray(list) || list.length < 1 || list.length > 2) errors.push('groups must hold one or two groups')
  else for (const g of list) {
    for (const key of ['hundreds', 'tens', 'ones']) checkInt(errors, g, key, 0, 19, { optional: true })
  }
  return errors
}
