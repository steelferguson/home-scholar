// A ruler (inches or centimeters) with one or two objects lying on it.
// Dotted lines drop from each object's ends to the ruler so the ends are easy to read.
const W = 360, L = 22, R = 338

function Thing({ o, x0, x1, y, h }) {
  const w = x1 - x0
  const mid = y + h / 2
  if (o.shape === 'pencil' || o.shape === 'crayon') {
    const tip = Math.min(18, w * 0.3)
    const back = o.shape === 'pencil' ? Math.min(10, w * 0.15) : 0
    return <g>
      {back > 0 && <rect x={x0} y={y} width={back} height={h} fill="#f9a8d4" stroke="#831843" strokeWidth="1.2" rx="2" />}
      <rect x={x0 + back} y={y} width={w - back - tip} height={h} fill={o.color} stroke="#78350f" strokeWidth="1.2" />
      <path d={`M${x1 - tip} ${y} L${x1} ${mid} L${x1 - tip} ${y + h} Z`} fill={o.shape === 'pencil' ? '#fde68a' : o.color} stroke="#78350f" strokeWidth="1.2" />
      {o.shape === 'pencil' && <path d={`M${x1 - tip * 0.35} ${mid - h * 0.17} L${x1} ${mid} L${x1 - tip * 0.35} ${mid + h * 0.17} Z`} fill="#374151" />}
    </g>
  }
  if (o.shape === 'worm') {
    return <g>
      <rect x={x0} y={y + 2} width={w} height={h - 4} rx={(h - 4) / 2} fill={o.color} stroke="#9d174d" strokeWidth="1.5" />
      <circle cx={x1 - (h - 4) / 2} cy={mid - 2} r="2.5" fill="#111827" />
    </g>
  }
  return <rect x={x0} y={y + 2} width={w} height={h - 4} rx="5" fill={o.color} stroke="#374151" strokeWidth="1.5" />
}

export default function Ruler({ unit, max, objects }) {
  const x = (v) => L + (v / max) * (R - L)
  const objH = 22, gap = 14
  const top = 8
  const rulerY = top + objects.length * (objH + gap) + 4
  const H = rulerY + 52
  const halves = unit === 'in'
  return <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-lg" role="img" aria-label={`A ruler in ${unit === 'in' ? 'inches' : 'centimeters'}`} data-testid="ruler">
    {objects.map((o, i) => {
      const y = top + i * (objH + gap)
      return <g key={i}>
        <line x1={x(o.start)} y1={y} x2={x(o.start)} y2={rulerY} stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1={x(o.start + o.length)} y1={y} x2={x(o.start + o.length)} y2={rulerY} stroke="#64748b" strokeWidth="1.2" strokeDasharray="3 3" />
        <Thing o={o} x0={x(o.start)} x1={x(o.start + o.length)} y={y} h={objH} />
        {objects.length > 1 && <text x={x(o.start + o.length) + 6} y={y + objH / 2} dominantBaseline="central" fontSize="14" fontWeight="700" fill="#134e4a" fontFamily="system-ui, sans-serif">{o.name}</text>}
      </g>
    })}
    <rect x={L - 14} y={rulerY} width={R - L + 28} height="44" rx="4" fill="#fde68a" stroke="#92400e" strokeWidth="2" />
    {Array.from({ length: max * (halves ? 2 : 1) + 1 }, (_, i) => {
      const v = halves ? i / 2 : i
      const whole = Number.isInteger(v)
      return <g key={i}>
        <line x1={x(v)} y1={rulerY} x2={x(v)} y2={rulerY + (whole ? 16 : 9)} stroke="#78350f" strokeWidth={whole ? 2 : 1.2} />
        {whole && <text x={x(v)} y={rulerY + 30} textAnchor="middle" fontSize={max > 10 ? 12 : 15} fontWeight="800" fill="#78350f" fontFamily="system-ui, sans-serif">{v}</text>}
      </g>
    })}
    <text x={R + 10} y={rulerY + 40} textAnchor="end" fontSize="10" fontWeight="700" fill="#92400e" fontFamily="system-ui, sans-serif">{unit === 'in' ? 'inches' : 'cm'}</text>
  </svg>
}
