// Shapes put together or cut apart (geo.compose). Every point comes from the
// item, so the picture is exactly the shape the answer was worked out from.
const LINE = '#134e4a'

const centroid = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
const path = (pts) => pts.map((p) => p.join(',')).join(' ')

export default function Compose({ mode = 'pieces', pieces = [], outline = [], small = false }) {
  let shown = pieces
  if (mode === 'apart') {
    // Pull each piece away from the middle of the whole shape.
    const [cx, cy] = centroid(outline.length ? outline : pieces.flatMap((p) => p.points))
    shown = pieces.map((p) => {
      const [px, py] = centroid(p.points)
      const len = Math.hypot(px - cx, py - cy) || 1
      const dx = ((px - cx) / len) * 18, dy = ((py - cy) / len) * 18
      return { ...p, points: p.points.map(([x, y]) => [x + dx, y + dy]) }
    })
  }
  const all = shown.flatMap((p) => p.points)
  if (!all.length) return null
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1])
  const pad = 8
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad]
  return <svg viewBox={box.join(' ')} className={small ? 'w-24 h-24' : 'w-60 h-52 sm:w-72 sm:h-64'} role="img" aria-label="Shapes" data-testid="compose">
    {shown.map((p, i) => <polygon key={i} points={path(p.points)} fill={p.fill} stroke={LINE}
      strokeWidth={mode === 'cut' ? 2.5 : 3} strokeDasharray={mode === 'cut' ? '8 6' : undefined} strokeLinejoin="round" />)}
    {mode !== 'apart' && outline.length > 0 && <polygon points={path(outline)} fill="none" stroke={LINE} strokeWidth="5" strokeLinejoin="round" />}
  </svg>
}
