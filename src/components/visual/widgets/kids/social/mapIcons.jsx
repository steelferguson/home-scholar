// Map symbols for the map explorer, drawn centered on (x, y), about 44 units
// across. Simple shapes with dark outlines so they read on a small phone.

import { LINE_STYLE } from './maps'

const ink = '#1E293B'


export function LineSample({ kind, x = 22, y = 22 }) {
  const st = LINE_STYLE[kind] || LINE_STYLE.road
  return <g>
    <path d={`M${x - 18} ${y + 6} Q ${x} ${y - 10} ${x + 18} ${y + 4}`} fill="none" stroke={st.stroke} strokeWidth={Math.min(st.width, 10)} strokeDasharray={st.dash} strokeLinecap="round" />
    {st.center && <path d={`M${x - 18} ${y + 6} Q ${x} ${y - 10} ${x + 18} ${y + 4}`} fill="none" stroke={st.center} strokeWidth={1.5} strokeDasharray="4 4" />}
  </g>
}

function House({ x, y, wall, roof, door = '#7C2D12', w = 30, h = 20, children }) {
  return <g>
    <rect x={x - w / 2} y={y - h / 2 + 4} width={w} height={h} fill={wall} stroke={ink} strokeWidth={2} />
    <polygon points={`${x - w / 2 - 4},${y - h / 2 + 5} ${x},${y - h / 2 - 12} ${x + w / 2 + 4},${y - h / 2 + 5}`} fill={roof} stroke={ink} strokeWidth={2} strokeLinejoin="round" />
    <rect x={x - 4} y={y + h / 2 - 6} width={8} height={10} fill={door} stroke={ink} strokeWidth={1.5} />
    {children}
  </g>
}

export function MapIcon({ kind, x, y }) {
  switch (kind) {
    case 'school':
      return <House x={x} y={y} wall="#FCA5A5" roof="#B91C1C">
        <line x1={x} y1={y - 18} x2={x} y2={y - 30} stroke={ink} strokeWidth={2} />
        <rect x={x} y={y - 30} width={11} height={7} fill="#2563EB" stroke={ink} strokeWidth={1} />
        <rect x={x - 12} y={y} width={6} height={6} fill="#E0F2FE" stroke={ink} strokeWidth={1} />
        <rect x={x + 6} y={y} width={6} height={6} fill="#E0F2FE" stroke={ink} strokeWidth={1} />
      </House>
    case 'library':
      return <g>
        <rect x={x - 18} y={y - 14} width={36} height={28} rx={4} fill="#FDE68A" stroke={ink} strokeWidth={2} />
        <path d={`M${x} ${y - 8} Q ${x - 7} ${y - 12} ${x - 13} ${y - 8} L ${x - 13} ${y + 9} Q ${x - 7} ${y + 5} ${x} ${y + 9} Q ${x + 7} ${y + 5} ${x + 13} ${y + 9} L ${x + 13} ${y - 8} Q ${x + 7} ${y - 12} ${x} ${y - 8} Z`} fill="#FFFFFF" stroke={ink} strokeWidth={1.8} />
        <line x1={x} y1={y - 8} x2={x} y2={y + 9} stroke={ink} strokeWidth={1.5} />
      </g>
    case 'fire':
      return <House x={x} y={y} wall="#EF4444" roof="#7F1D1D" door="#FDE68A" w={32}>
        <path d={`M${x + 9} ${y + 2} q -5 -6 0 -12 q 1 5 4 6 q 2 4 -4 6 z`} fill="#FACC15" stroke="#9A3412" strokeWidth={1.2} />
      </House>
    case 'hospital':
      return <g>
        <rect x={x - 17} y={y - 15} width={34} height={30} rx={4} fill="#FFFFFF" stroke={ink} strokeWidth={2} />
        <rect x={x - 4} y={y - 11} width={8} height={22} fill="#DC2626" />
        <rect x={x - 11} y={y - 4} width={22} height={8} fill="#DC2626" />
      </g>
    case 'house':
      return <House x={x} y={y} wall="#FDE68A" roof="#2563EB" />
    case 'park':
      return <g>
        <rect x={x - 3} y={y + 2} width={6} height={14} fill="#92400E" />
        <circle cx={x} cy={y - 6} r={15} fill="#22C55E" stroke="#14532D" strokeWidth={2} />
        <circle cx={x - 17} cy={y + 8} r={8} fill="#4ADE80" stroke="#14532D" strokeWidth={1.5} />
        <circle cx={x + 17} cy={y + 8} r={8} fill="#4ADE80" stroke="#14532D" strokeWidth={1.5} />
      </g>
    case 'pond':
      return <g>
        <ellipse cx={x} cy={y} rx={30} ry={19} fill="#60A5FA" stroke="#1D4ED8" strokeWidth={2.5} />
        <path d={`M${x - 14} ${y - 2} q 5 -4 10 0 M${x + 2} ${y + 6} q 5 -4 10 0`} stroke="#DBEAFE" strokeWidth={2} fill="none" strokeLinecap="round" />
      </g>
    case 'bridge':
      return <g>
        <rect x={x - 22} y={y - 9} width={44} height={18} fill="#B45309" stroke={ink} strokeWidth={2} />
        {[-14, -5, 4, 13].map(d => <line key={d} x1={x + d} y1={y - 9} x2={x + d} y2={y + 9} stroke="#78350F" strokeWidth={1.5} />)}
        <line x1={x - 24} y1={y - 12} x2={x + 24} y2={y - 12} stroke={ink} strokeWidth={3} strokeLinecap="round" />
        <line x1={x - 24} y1={y + 12} x2={x + 24} y2={y + 12} stroke={ink} strokeWidth={3} strokeLinecap="round" />
      </g>
    case 'playground':
      return <g>
        <rect x={x - 18} y={y - 16} width={36} height={32} rx={5} fill="#FEF3C7" stroke={ink} strokeWidth={1.5} />
        <line x1={x - 12} y1={y + 12} x2={x - 12} y2={y - 10} stroke={ink} strokeWidth={2.5} />
        <line x1={x - 12} y1={y - 10} x2={x - 4} y2={y - 10} stroke={ink} strokeWidth={2.5} />
        <path d={`M${x - 4} ${y - 10} Q ${x + 6} ${y - 6} ${x + 14} ${y + 12}`} stroke="#EF4444" strokeWidth={4} fill="none" strokeLinecap="round" />
      </g>
    case 'picnic':
      return <g>
        <rect x={x - 18} y={y - 6} width={36} height={6} rx={2} fill="#B45309" stroke={ink} strokeWidth={1.5} />
        <line x1={x - 12} y1={y} x2={x - 16} y2={y + 14} stroke={ink} strokeWidth={3} />
        <line x1={x + 12} y1={y} x2={x + 16} y2={y + 14} stroke={ink} strokeWidth={3} />
        <rect x={x - 20} y={y + 6} width={40} height={4} fill="#D97706" stroke={ink} strokeWidth={1} />
      </g>
    case 'restroom':
      return <g>
        <rect x={x - 17} y={y - 15} width={34} height={30} rx={4} fill="#DBEAFE" stroke={ink} strokeWidth={2} />
        <circle cx={x - 7} cy={y - 7} r={3.5} fill={ink} />
        <rect x={x - 10} y={y - 2} width={6} height={12} rx={2} fill={ink} />
        <circle cx={x + 7} cy={y - 7} r={3.5} fill={ink} />
        <polygon points={`${x + 7},${y - 2} ${x + 12},${y + 10} ${x + 2},${y + 10}`} fill={ink} />
      </g>
    case 'parking':
      return <g>
        <rect x={x - 16} y={y - 16} width={32} height={32} rx={5} fill="#2563EB" stroke={ink} strokeWidth={2} />
        <text x={x} y={y + 9} textAnchor="middle" fontSize={26} fontWeight={900} fill="#FFFFFF">P</text>
      </g>
    case 'garden':
      return <g>
        {[-12, 0, 12].map((d, i) => <g key={d}>
          <line x1={x + d} y1={y + 14} x2={x + d} y2={y - 2} stroke="#15803D" strokeWidth={2.5} />
          <circle cx={x + d} cy={y - 6} r={6} fill={['#F472B6', '#FACC15', '#A78BFA'][i]} stroke={ink} strokeWidth={1.2} />
        </g>)}
        <rect x={x - 20} y={y + 12} width={40} height={6} rx={2} fill="#92400E" />
      </g>
    case 'barn':
      return <g>
        <rect x={x - 17} y={y - 6} width={34} height={22} fill="#DC2626" stroke={ink} strokeWidth={2} />
        <polygon points={`${x - 21},${y - 5} ${x - 12},${y - 19} ${x + 12},${y - 19} ${x + 21},${y - 5}`} fill="#991B1B" stroke={ink} strokeWidth={2} strokeLinejoin="round" />
        <rect x={x - 7} y={y + 2} width={14} height={14} fill="#FFFFFF" stroke={ink} strokeWidth={1.5} />
        <line x1={x - 7} y1={y + 2} x2={x + 7} y2={y + 16} stroke="#DC2626" strokeWidth={2} />
        <line x1={x + 7} y1={y + 2} x2={x - 7} y2={y + 16} stroke="#DC2626" strokeWidth={2} />
      </g>
    case 'windmill':
      return <g>
        <polygon points={`${x - 8},${y + 18} ${x - 2},${y - 6} ${x + 2},${y - 6} ${x + 8},${y + 18}`} fill="none" stroke={ink} strokeWidth={2.5} />
        <line x1={x - 5} y1={y + 6} x2={x + 5} y2={y + 6} stroke={ink} strokeWidth={2} />
        {[0, 45, 90, 135, 180, 225, 270, 315].map(a => <line key={a} x1={x} y1={y - 8} x2={x + 15 * Math.cos((a * Math.PI) / 180)} y2={y - 8 + 15 * Math.sin((a * Math.PI) / 180)} stroke="#475569" strokeWidth={3} strokeLinecap="round" />)}
        <circle cx={x} cy={y - 8} r={3} fill={ink} />
      </g>
    case 'pasture':
      return <g>
        <rect x={x - 20} y={y - 16} width={40} height={32} rx={4} fill="#BBF7D0" stroke="#15803D" strokeWidth={2} strokeDasharray="5 3" />
        <ellipse cx={x} cy={y + 2} rx={11} ry={7} fill="#FFFFFF" stroke={ink} strokeWidth={1.5} />
        <circle cx={x - 3} cy={y + 1} r={3} fill={ink} />
        <ellipse cx={x + 12} cy={y - 2} rx={5} ry={4} fill="#FFFFFF" stroke={ink} strokeWidth={1.5} />
        <line x1={x - 7} y1={y + 8} x2={x - 7} y2={y + 13} stroke={ink} strokeWidth={2} />
        <line x1={x + 6} y1={y + 8} x2={x + 6} y2={y + 13} stroke={ink} strokeWidth={2} />
      </g>
    case 'hill':
      return <g>
        <path d={`M${x - 26} ${y + 14} Q ${x - 8} ${y - 24} ${x + 8} ${y - 6} Q ${x + 16} ${y - 16} ${x + 26} ${y + 14} Z`} fill="#A3E635" stroke="#3F6212" strokeWidth={2.5} strokeLinejoin="round" />
      </g>
    default:
      return <circle cx={x} cy={y} r={14} fill="#E2E8F0" stroke={ink} strokeWidth={2} />
  }
}

export function CompassRose({ cx, cy, r, picked, hitProps }) {
  const letters = [['N', cx, cy - r - 2], ['E', cx + r + 4, cy + 7], ['S', cx, cy + r + 16], ['W', cx - r - 4, cy + 7]]
  const quads = { N: [[cx, cy], [cx - r, cy - r - 18], [cx + r, cy - r - 18]], S: [[cx, cy], [cx - r, cy + r + 18], [cx + r, cy + r + 18]], E: [[cx, cy], [cx + r + 18, cy - r], [cx + r + 18, cy + r]], W: [[cx, cy], [cx - r - 18, cy - r], [cx - r - 18, cy + r]] }
  return <g data-testid="compass-rose">
    <circle cx={cx} cy={cy} r={r * 0.62} fill="#FFFFFF" stroke="#475569" strokeWidth={1.5} />
    <polygon points={`${cx},${cy - r} ${cx + 6},${cy} ${cx},${cy + r} ${cx - 6},${cy}`} fill="#334155" />
    <polygon points={`${cx - r},${cy} ${cx},${cy - 6} ${cx + r},${cy} ${cx},${cy + 6}`} fill="#94A3B8" />
    <polygon points={`${cx},${cy - r} ${cx + 6},${cy} ${cx - 6},${cy}`} fill="#DC2626" />
    {letters.map(([d, x, y]) => <text key={d} x={x} y={y} textAnchor={d === 'E' ? 'start' : d === 'W' ? 'end' : 'middle'} fontSize={18} fontWeight={900}
      fill={picked === d ? '#047857' : '#0F172A'} pointerEvents="none">{d}</text>)}
    {Object.entries(quads).map(([d, pts]) => <polygon key={d} points={pts.map(p => p.join(',')).join(' ')} fill="transparent" data-hit={`compass:${d}`} {...hitProps(`compass:${d}`)} />)}
  </g>
}
