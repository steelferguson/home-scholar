// A shape cut into 2, 4 or 8 equal parts with some shaded. `shaded` may run
// past one whole when `wholes` is 2: the first shape fills, then the second.
const FILL = '#f97316', EMPTY = '#fff', LINE = '#134e4a'

function Shape({ shape, parts, shaded, size }) {
  if (shape === 'circle') {
    const r = 46, c = 50
    if (parts === 1) return <svg viewBox="0 0 100 100" className={size}><circle cx={c} cy={c} r={r} fill={shaded ? FILL : EMPTY} stroke={LINE} strokeWidth="3" /></svg>
    return <svg viewBox="0 0 100 100" className={size}>
      {Array.from({ length: parts }, (_, i) => {
        const a0 = (i / parts) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / parts) * 2 * Math.PI - Math.PI / 2
        const large = parts === 1 ? 1 : 0
        const d = `M${c} ${c} L${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} Z`
        return <path key={i} d={d} fill={i < shaded ? FILL : EMPTY} stroke={LINE} strokeWidth="3" strokeLinejoin="round" />
      })}
    </svg>
  }
  // Rectangles: halves and fourths in strips; a square in fourths is 2 by 2; eighths are 4 by 2.
  const square = shape === 'square'
  const [w, h] = square ? [92, 92] : [140, 70]
  const [cols, rows] = parts === 8 ? [4, 2] : parts === 4 && square ? [2, 2] : parts === 6 ? [3, 2] : [parts, 1]
  return <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} className={size}>
    {Array.from({ length: rows * cols }, (_, i) => {
      const r = Math.floor(i / cols), col = i % cols
      return <rect key={i} x={(col * w) / cols} y={(r * h) / rows} width={w / cols} height={h / rows} fill={i < shaded ? FILL : EMPTY} stroke={LINE} strokeWidth="3" />
    })}
  </svg>
}

export default function Fraction({ shape, parts, shaded, wholes = 1, also, small = false }) {
  const size = small ? (shape === 'rect' ? 'w-32 h-16' : 'w-24 h-24') : shape === 'rect' ? 'w-56 h-28 sm:w-72 sm:h-36' : 'w-36 h-36 sm:w-44 sm:h-44'
  if (also) {
    // Two same-size bars for "which part is bigger".
    return <div className="flex flex-col items-center gap-3" data-testid="fraction">
      <Shape shape="rect" parts={parts} shaded={shaded} size="w-64 h-32 sm:w-80 sm:h-40" />
      <Shape shape="rect" parts={also.parts} shaded={also.shaded} size="w-64 h-32 sm:w-80 sm:h-40" />
    </div>
  }
  if (wholes > 1) {
    return <div className="flex flex-wrap items-center justify-center gap-4" data-testid="fraction">
      {Array.from({ length: wholes }, (_, i) => <Shape key={i} shape={shape} parts={parts} shaded={Math.max(0, Math.min(parts, shaded - i * parts))} size={shape === 'rect' ? 'w-40 h-20 sm:w-56 sm:h-28' : 'w-32 h-32 sm:w-40 sm:h-40'} />)}
    </div>
  }
  return <div className="flex justify-center" data-testid="fraction"><Shape shape={shape} parts={parts} shaded={shaded} size={size} /></div>
}
