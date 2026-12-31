// All distances are in the copybook's 300 x 340 coordinate system.
// A fingertip can stray a little beyond the painted lane.
const MARGIN = 21
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export function measureStroke(path) {
  const length = path.getTotalLength()
  const count = Math.max(1, Math.ceil(length / 3))
  const points = Array.from({ length: count + 1 }, (_, i) => path.getPointAtLength(i * length / count))
  return { length, points }
}

export function startTrace(track, point) {
  if (distance(track.points[0], point) > MARGIN) return null
  return { track, point, progress: 0 }
}

// Only look a short distance ahead along the stroke. In particular the far
// side of a loop or the second pass through a crossing can't earn credit.
// Keep the last touch only, and discard a broken stroke until the next press.
export function moveTrace(state, point) {
  if (!state) return null
  const { track, progress } = state
  const { length, points } = track
  const travel = distance(state.point, point)
  if (travel > 52) return null
  const count = points.length - 1
  const index = Math.round(progress * count)
  // Round the tip of a V under the finger, but never hop across a gap
  // between two nearby arms of a loop.
  const end = Math.min(count, index + Math.ceil((travel + 2 * MARGIN) * count / length))
  let nearest = index
  for (let i = index + 1; i <= end; i++) {
    const gap = distance(point, points[i])
    if (gap > MARGIN && distance(point, points[nearest]) <= MARGIN) break
    if (gap < distance(point, points[nearest])) nearest = i
  }
  if (distance(point, points[nearest]) > MARGIN) return null
  return { track, point, progress: nearest / count }
}

export function reachedEnd(state) {
  if (!state) return false
  const { track, progress } = state
  if (track.length <= 2) return true // the dot of i or j
  return progress >= .85 && (1 - progress) * track.length <= 16
}
