import { usFlagLayout } from './symbols'

// Simple, original drawings of United States and Texas symbols.

const starPoints = (cx, cy, r, inner = 0.382) => Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5
  const rr = i % 2 ? r * inner : r
  return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`
}).join(' ')

// The United States flag: 13 stripes, red first and last; a blue canton over
// the top seven stripes with 50 stars in nine rows of 6 and 5.
export function UsFlag({ className }) {
  const { W, H, stripes, canton, stars } = usFlagLayout()
  return <svg viewBox={`0 0 ${W} ${H}`} className={className} data-testid="us-flag" role="img" aria-label="United States flag">
    {stripes.map((s, i) => <rect key={i} x={0} y={s.y} width={W} height={s.h + 0.3} fill={s.color === 'red' ? '#B22234' : '#FFFFFF'} />)}
    <rect x={0} y={0} width={canton.w} height={canton.h} fill="#3C3B6E" />
    {stars.map(([x, y], i) => <polygon key={i} points={starPoints(x, y, 2.6)} fill="#FFFFFF" />)}
    <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" stroke="#94A3B8" strokeWidth={1} />
  </svg>
}

// The Texas flag: a blue stripe at the hoist (one third of the length) with
// one white star, then white over red.
export function TexasFlag({ className }) {
  const W = 150, H = 100
  return <svg viewBox={`0 0 ${W} ${H}`} className={className} data-testid="texas-flag" role="img" aria-label="Texas flag">
    <rect x={50} y={0} width={100} height={50} fill="#FFFFFF" />
    <rect x={50} y={50} width={100} height={50} fill="#BF0D3E" />
    <rect x={0} y={0} width={50} height={100} fill="#002868" />
    <polygon points={starPoints(25, 51.5, 18.75)} fill="#FFFFFF" />
    <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" stroke="#94A3B8" strokeWidth={1} />
  </svg>
}

export function LibertyBell({ className }) {
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Liberty Bell">
    <rect x={18} y={6} width={64} height={10} rx={3} fill="#78350F" />
    <rect x={44} y={14} width={12} height={8} fill="#57534E" />
    <path d="M30 22 Q50 16 70 22 Q74 40 76 62 Q80 74 90 80 L10 80 Q20 74 24 62 Q26 40 30 22 Z" fill="#B45309" stroke="#451A03" strokeWidth={3} strokeLinejoin="round" />
    <rect x={8} y={78} width={84} height={8} rx={3} fill="#92400E" stroke="#451A03" strokeWidth={2} />
    <path d="M52 80 L49 70 L54 62 L50 52 L54 44" fill="none" stroke="#1C1917" strokeWidth={3} strokeLinejoin="round" />
    <ellipse cx={50} cy={92} rx={6} ry={5} fill="#57534E" />
  </svg>
}

export function Alamo({ className }) {
  return <svg viewBox="0 0 120 100" className={className} role="img" aria-label="The Alamo">
    <rect x={0} y={90} width={120} height={10} fill="#A3E635" />
    <path d="M10 90 V40 H38 Q44 40 46 32 Q50 18 60 18 Q70 18 74 32 Q76 40 82 40 H110 V90 Z" fill="#E7D3A8" stroke="#78716C" strokeWidth={3} strokeLinejoin="round" />
    <path d="M48 90 V62 Q60 48 72 62 V90 Z" fill="#57534E" stroke="#44403C" strokeWidth={2} />
    <rect x={22} y={52} width={8} height={14} rx={4} fill="#57534E" />
    <rect x={90} y={52} width={8} height={14} rx={4} fill="#57534E" />
    <rect x={56} y={30} width={8} height={10} rx={4} fill="#57534E" />
    <line x1={10} y1={46} x2={110} y2={46} stroke="#A8A29E" strokeWidth={2} />
  </svg>
}

export function Bluebonnet({ className }) {
  const flowers = []
  for (let i = 0; i < 8; i++) {
    const y = 66 - i * 7
    const r = 7 - i * 0.45
    flowers.push(<ellipse key={`l${i}`} cx={50 - 7 + i * 0.3} cy={y} rx={r} ry={r * 0.8} fill={i > 5 ? '#FFFFFF' : '#2563EB'} stroke="#1E3A8A" strokeWidth={1} />)
    flowers.push(<ellipse key={`r${i}`} cx={50 + 7 - i * 0.3} cy={y - 3} rx={r} ry={r * 0.8} fill={i > 5 ? '#FFFFFF' : '#3B82F6'} stroke="#1E3A8A" strokeWidth={1} />)
  }
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Bluebonnet flower">
    <line x1={50} y1={96} x2={50} y2={14} stroke="#15803D" strokeWidth={4} />
    <path d="M50 92 Q30 86 22 72 Q36 74 50 86 Z" fill="#22C55E" stroke="#15803D" strokeWidth={1.5} />
    <path d="M50 92 Q70 86 78 72 Q64 74 50 86 Z" fill="#22C55E" stroke="#15803D" strokeWidth={1.5} />
    {flowers}
    <circle cx={50} cy={10} r={4} fill="#FFFFFF" stroke="#1E3A8A" strokeWidth={1} />
  </svg>
}

export function LoneStar({ className }) {
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label="The Lone Star">
    <circle cx={50} cy={50} r={46} fill="#002868" />
    <polygon points={starPoints(50, 53, 36)} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={1.5} />
  </svg>
}
