// Rectangles covered with square units (meas.area). `fill: 'edges'` draws only
// the top row and the left column of squares; the rest is left to imagine.
const TILE = '#86efac', LINE = '#14532d'

function Rect({ rows, cols, fill, label, x0, y0, s }) {
  const cells = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (fill === 'edges' && r > 0 && c > 0) continue
    cells.push(<rect key={`${r}-${c}`} x={x0 + c * s} y={y0 + r * s} width={s} height={s} fill={TILE} stroke={LINE} strokeWidth="2" />)
  }
  return <g>
    {label && <text x={x0 + (cols * s) / 2} y={y0 - 10} textAnchor="middle" fontSize="22" fontWeight="900" fill="#134e4a" fontFamily="system-ui, sans-serif">{label}</text>}
    <rect x={x0} y={y0} width={cols * s} height={rows * s} fill="#fff" />
    {cells}
    <rect x={x0} y={y0} width={cols * s} height={rows * s} fill="none" stroke={LINE} strokeWidth="4" />
  </g>
}

export default function Area({ shapes = [] }) {
  if (!shapes.length) return null
  const two = shapes.length > 1
  const s = two ? 22 : 40
  const gap = 30
  const top = two ? 34 : 6
  const widths = shapes.map((sh) => sh.cols * s)
  const placed = shapes.map((sh, i) => ({ ...sh, x0: 6 + widths.slice(0, i).reduce((a, w) => a + w + gap, 0) }))
  const W = 12 + widths.reduce((a, w) => a + w, 0) + gap * (shapes.length - 1)
  const H = top + Math.max(...shapes.map((sh) => sh.rows)) * s + 6
  return <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-sm" style={{ maxHeight: '16rem' }} role="img" aria-label="Rectangles made of squares" data-testid="area">
    {placed.map((sh, i) => <Rect key={i} {...sh} y0={top} s={s} />)}
  </svg>
}
