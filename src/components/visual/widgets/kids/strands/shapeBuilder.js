// Shape builder logic. Three modes:
//   build:    tap dots on a grid to make corners; tap the first dot to close.
//   polygons: a gallery of named polygons (3 to 12 sides) to tap and count.
//   solids:   six solid shapes; tap one to see its faces, edges and vertices.
//   compose:  fill an outline with smaller shapes, then take it apart.
import { int, clamp, checkInt, checkOneOf } from '../util.js'

export const POLYGON_NAMES = {
  3: 'triangle', 4: 'quadrilateral', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon',
  9: 'nonagon', 10: 'decagon', 11: 'hendecagon', 12: 'dodecagon',
}

// ---- build mode ----

export function initBuild() {
  return { points: [], closed: false, problem: null }
}

const same = (p, q) => p[0] === q[0] && p[1] === q[1]
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

function segmentsCross(p1, p2, p3, p4) {
  const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
  const on = (p, q, r) => Math.min(p[0], q[0]) <= r[0] && r[0] <= Math.max(p[0], q[0]) && Math.min(p[1], q[1]) <= r[1] && r[1] <= Math.max(p[1], q[1])
  return (d1 === 0 && on(p3, p4, p1)) || (d2 === 0 && on(p3, p4, p2)) || (d3 === 0 && on(p1, p2, p3)) || (d4 === 0 && on(p1, p2, p4))
}

// Corners that really are corners: a dot in the middle of a straight side
// is dropped (three dots in a line make one side, not two).
export function corners(points) {
  if (points.length < 3) return points
  const out = points.filter((p, i) => {
    const prev = points[(i - 1 + points.length) % points.length], next = points[(i + 1) % points.length]
    return cross(prev, p, next) !== 0
  })
  return out.length === points.length ? out : corners(out)
}

// Do any two sides of the closed shape cross (or touch where they should not)?
export function selfCrosses(points) {
  const n = points.length
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue // neighbors share a corner
    if (segmentsCross(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return true
  }
  return false
}

// Tap a dot. The first dot again closes the shape (3 or more corners).
export function tapDot(state, dot) {
  if (state.closed) return state
  const pts = state.points
  if (pts.length && same(pts[pts.length - 1], dot)) return state
  if (pts.length >= 3 && same(pts[0], dot)) {
    const c = corners(pts)
    if (c.length < 3) return { ...state, problem: 'flat' }
    if (selfCrosses(pts)) return { ...state, problem: 'crossed' }
    return { ...state, closed: true, problem: null }
  }
  if (pts.some(p => same(p, dot))) return { ...state, problem: 'used' }
  return { ...state, points: [...pts, dot], problem: null }
}

export const undoDot = state => (state.closed ? { ...state, closed: false, problem: null } : { ...state, points: state.points.slice(0, -1), problem: null })

export function sidesOf(state) {
  return state.closed ? corners(state.points).length : 0
}

// "square", "rectangle" or the polygon name.
export function nameOf(points) {
  const c = corners(points)
  const n = c.length
  if (n === 4) {
    const v = c.map((p, i) => { const q = c[(i + 1) % 4]; return [q[0] - p[0], q[1] - p[1]] })
    const right = v.every((a, i) => { const b = v[(i + 1) % 4]; return a[0] * b[0] + a[1] * b[1] === 0 })
    if (right) {
      const len = v.map(a => a[0] * a[0] + a[1] * a[1])
      return len.every(l => l === len[0]) ? 'square' : 'rectangle'
    }
  }
  return POLYGON_NAMES[n] || null
}

// ---- polygons gallery ----

export const GALLERY = [3, 4, 5, 6, 8, 10, 12]

// ---- solids ----

export const SOLIDS = {
  sphere: { name: 'sphere', faces: 0, edges: 0, vertices: 0, rolls: true, curved: true },
  cone: { name: 'cone', faces: 1, edges: 0, vertices: 1, rolls: true, curved: true },
  cylinder: { name: 'cylinder', faces: 2, edges: 0, vertices: 0, rolls: true, curved: true },
  cube: { name: 'cube', faces: 6, edges: 12, vertices: 8, rolls: false, curved: false },
  rect_prism: { name: 'rectangular prism', faces: 6, edges: 12, vertices: 8, rolls: false, curved: false },
  tri_prism: { name: 'triangular prism', faces: 5, edges: 9, vertices: 6, rolls: false, curved: false },
}
export const SOLID_IDS = Object.keys(SOLIDS)

// ---- compose ----

const HEX = Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 * Math.PI) / 180
  return [Math.round(100 + 80 * Math.cos(a)), Math.round(100 + 80 * Math.sin(a))]
})
const C = [100, 100]

export const FIGURES = {
  'square-2-triangles': { whole: 'square', piece: 'triangle', outline: [[40, 40], [160, 40], [160, 160], [40, 160]],
    pieces: [[[40, 40], [160, 40], [40, 160]], [[160, 40], [160, 160], [40, 160]]] },
  'square-4-triangles': { whole: 'square', piece: 'triangle', outline: [[40, 40], [160, 40], [160, 160], [40, 160]],
    pieces: [[[40, 40], [160, 40], C], [[160, 40], [160, 160], C], [[160, 160], [40, 160], C], [[40, 160], [40, 40], C]] },
  'rectangle-2-squares': { whole: 'rectangle', piece: 'square', outline: [[20, 60], [180, 60], [180, 140], [20, 140]],
    pieces: [[[20, 60], [100, 60], [100, 140], [20, 140]], [[100, 60], [180, 60], [180, 140], [100, 140]]] },
  'rectangle-3-squares': { whole: 'rectangle', piece: 'square', outline: [[10, 70], [190, 70], [190, 130], [10, 130]],
    pieces: [[[10, 70], [70, 70], [70, 130], [10, 130]], [[70, 70], [130, 70], [130, 130], [70, 130]], [[130, 70], [190, 70], [190, 130], [130, 130]]] },
  'hexagon-6-triangles': { whole: 'hexagon', piece: 'triangle', outline: HEX,
    pieces: HEX.map((p, i) => [C, p, HEX[(i + 1) % 6]]) },
  'hexagon-3-rhombuses': { whole: 'hexagon', piece: 'rhombus', outline: HEX,
    pieces: [0, 2, 4].map(i => [C, HEX[i], HEX[(i + 1) % 6], HEX[(i + 2) % 6]]) },
  'hexagon-2-trapezoids': { whole: 'hexagon', piece: 'trapezoid', outline: HEX,
    pieces: [[HEX[0], HEX[1], HEX[2], HEX[3]], [HEX[3], HEX[4], HEX[5], HEX[0]]] },
  'trapezoid-3-triangles': { whole: 'trapezoid', piece: 'triangle', outline: [HEX[3], HEX[4], HEX[5], HEX[0]],
    pieces: [[C, HEX[3], HEX[4]], [C, HEX[4], HEX[5]], [C, HEX[5], HEX[0]]] },
}

export const initCompose = () => ({ placed: 0, apart: false, apartTimes: 0 })

export function placePiece(state, figure) {
  const f = FIGURES[figure]
  if (!f || state.placed >= f.pieces.length) return state
  return { ...state, placed: state.placed + 1, apart: false }
}

export function toggleApart(state, figure) {
  const f = FIGURES[figure]
  if (!f || state.placed < f.pieces.length) return state
  return { ...state, apart: !state.apart, apartTimes: state.apartTimes + (state.apart ? 0 : 1) }
}

export const plural = (word, n) => (n === 1 ? word : word === 'rhombus' ? 'rhombuses' : `${word}s`)

export function composeSentence(state, figure) {
  const f = FIGURES[figure]
  if (!f || state.placed < f.pieces.length) return null
  const n = f.pieces.length
  return `${n} ${plural(f.piece, n)} make a ${f.whole}`
}

// ---- goals ----

export const goalTypes = ['sides', 'closed', 'seen', 'explored', 'filled', 'apart']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'closed': return Boolean(state.closed)
    case 'sides': return Boolean(state.closed) && corners(state.points).length === goal.value
    case 'seen': return (state.seen?.length || 0) >= goal.value
    case 'explored': return (state.explored?.length || 0) >= goal.value
    case 'filled': return Boolean(state.filled)
    case 'apart': return (state.apartTimes || 0) >= 1
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  const mode = props.mode ?? 'build'
  checkOneOf(errors, props, 'mode', ['build', 'polygons', 'solids', 'compose'])
  if (mode === 'build') {
    checkInt(errors, props, 'cols', 3, 7, { optional: true })
    checkInt(errors, props, 'rows', 3, 7, { optional: true })
  }
  if (mode === 'polygons' && props.sides !== undefined && (!Array.isArray(props.sides) || props.sides.some(s => !POLYGON_NAMES[s]))) errors.push('sides must be a list of 3 to 12')
  if (mode === 'solids' && props.solids !== undefined && (!Array.isArray(props.solids) || props.solids.some(s => !SOLIDS[s]))) errors.push(`solids must be from ${SOLID_IDS.join(', ')}`)
  if (mode === 'compose' && !FIGURES[props.figure]) errors.push(`figure must be one of ${Object.keys(FIGURES).join(', ')}`)
  return errors
}

export const gridSize = props => ({ cols: clamp(int(props.cols, 5), 3, 7), rows: clamp(int(props.rows, 5), 3, 7) })

export function goalReachable(goal, props = {}) {
  const mode = props.mode ?? 'build'
  if (goal.type === 'sides') {
    if (mode !== 'build') return false
    const { cols, rows } = gridSize(props)
    // A convex polygon on a grid needs room; this keeps goals modest.
    return goal.value >= 3 && goal.value <= Math.min(8, 2 * Math.min(cols, rows) - 2)
  }
  if (goal.type === 'closed') return mode === 'build'
  if (goal.type === 'seen') return mode === 'polygons' && goal.value <= (props.sides || GALLERY).length
  if (goal.type === 'explored') return mode === 'solids' && goal.value <= (props.solids || SOLID_IDS).length
  if (goal.type === 'filled' || goal.type === 'apart') return mode === 'compose'
  return false
}
