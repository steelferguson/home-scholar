// Small science pictures for things with no emoji (a tadpole, a chrysalis).
// Each is drawn on a 64 x 64 grid. <Pic> can sit in HTML or inside an SVG
// (pass x, y, size). Names are listed in pics.js for validation.

function art(name) {
  switch (name) {
    case 'frog-eggs':
      return <g>
        {[[20, 22], [34, 18], [46, 26], [16, 38], [30, 34], [44, 42], [26, 50], [40, 54]].map(([x, y], i) => <g key={i}>
          <circle cx={x} cy={y} r={8} fill="#E0F2FE" stroke="#38BDF8" strokeWidth={2} opacity={0.9} />
          <circle cx={x} cy={y} r={3} fill="#1E293B" />
        </g>)}
      </g>
    case 'tadpole':
      return <g>
        <path d="M34 32 C42 24 48 40 56 30 C60 26 62 30 62 30" stroke="#334155" strokeWidth={5} fill="none" strokeLinecap="round" />
        <ellipse cx={24} cy={32} rx={14} ry={11} fill="#475569" stroke="#1E293B" strokeWidth={2} />
        <circle cx={18} cy={29} r={3} fill="#FFFFFF" />
        <circle cx={18} cy={29} r={1.5} fill="#0F172A" />
      </g>
    case 'froglet':
      return <g>
        <path d="M44 40 C52 40 54 48 60 46" stroke="#15803D" strokeWidth={4} fill="none" strokeLinecap="round" />
        <path d="M22 44 L12 54 M40 44 L50 54" stroke="#15803D" strokeWidth={4} strokeLinecap="round" />
        <ellipse cx={31} cy={38} rx={15} ry={11} fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
        <circle cx={24} cy={27} r={5} fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
        <circle cx={38} cy={27} r={5} fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
        <circle cx={24} cy={27} r={2} fill="#0F172A" />
        <circle cx={38} cy={27} r={2} fill="#0F172A" />
      </g>
    case 'chrysalis':
      return <g>
        <line x1={10} y1={8} x2={54} y2={8} stroke="#92400E" strokeWidth={5} strokeLinecap="round" />
        <line x1={32} y1={8} x2={32} y2={14} stroke="#65A30D" strokeWidth={3} />
        <path d="M32 14 C46 18 46 42 32 58 C18 42 18 18 32 14 Z" fill="#84CC16" stroke="#3F6212" strokeWidth={2.5} />
        <path d="M26 30 Q32 34 38 30 M26 40 Q32 44 38 40" stroke="#3F6212" strokeWidth={1.5} fill="none" />
        <circle cx={28} cy={22} r={1.8} fill="#FACC15" />
        <circle cx={36} cy={22} r={1.8} fill="#FACC15" />
      </g>
    case 'butterfly-egg':
      return <g>
        <path d="M6 44 Q32 8 58 30 Q36 58 6 44 Z" fill="#4ADE80" stroke="#15803D" strokeWidth={2.5} />
        <path d="M6 44 Q34 34 58 30" stroke="#15803D" strokeWidth={2} fill="none" />
        <ellipse cx={30} cy={32} rx={4} ry={5.5} fill="#FEF9C3" stroke="#CA8A04" strokeWidth={1.5} />
        <ellipse cx={40} cy={36} rx={4} ry={5.5} fill="#FEF9C3" stroke="#CA8A04" strokeWidth={1.5} />
      </g>
    case 'seed':
      return <g>
        <path d="M32 10 C50 22 50 46 32 56 C14 46 14 22 32 10 Z" fill="#A16207" stroke="#713F12" strokeWidth={2.5} />
        <path d="M32 16 C38 28 38 40 32 50" stroke="#FDE68A" strokeWidth={2} fill="none" />
      </g>
    case 'seedling':
      return <g>
        <rect x={6} y={46} width={52} height={12} rx={4} fill="#92400E" />
        <path d="M32 46 L32 26" stroke="#16A34A" strokeWidth={4} strokeLinecap="round" />
        <path d="M32 30 C22 30 16 22 16 16 C26 16 32 22 32 30 Z" fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
        <path d="M32 26 C42 26 48 18 48 12 C38 12 32 18 32 26 Z" fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
      </g>
    case 'magnet':
      return <g>
        <path d="M14 10 L14 34 A18 18 0 0 0 50 34 L50 10 L38 10 L38 34 A6 6 0 0 1 26 34 L26 10 Z" fill="#EF4444" stroke="#991B1B" strokeWidth={2.5} strokeLinejoin="round" />
        <rect x={14} y={6} width={12} height={10} fill="#CBD5E1" stroke="#475569" strokeWidth={2} />
        <rect x={38} y={6} width={12} height={10} fill="#CBD5E1" stroke="#475569" strokeWidth={2} />
      </g>
    case 'rock-rough':
      return <g>
        <polygon points="8,46 14,24 28,12 44,16 56,30 54,50 36,56 18,54" fill="#78716C" stroke="#292524" strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M14 24 L26 32 L28 12 M26 32 L44 30 L56 30 M44 30 L36 56 M26 32 L18 54" stroke="#44403C" strokeWidth={2} fill="none" />
      </g>
    case 'rock-smooth':
      return <g>
        <ellipse cx={32} cy={36} rx={26} ry={17} fill="#A8A29E" stroke="#44403C" strokeWidth={2.5} />
        <ellipse cx={24} cy={30} rx={8} ry={4} fill="#FFFFFF" opacity={0.5} />
      </g>
    case 'pebble':
      return <g>
        <ellipse cx={32} cy={40} rx={10} ry={7} fill="#A8A29E" stroke="#44403C" strokeWidth={2} />
        <ellipse cx={18} cy={44} rx={6} ry={4} fill="#D6D3D1" stroke="#44403C" strokeWidth={2} />
        <ellipse cx={46} cy={45} rx={7} ry={5} fill="#78716C" stroke="#44403C" strokeWidth={2} />
      </g>
    case 'boulder':
      return <g>
        <path d="M4 58 C2 30 18 8 36 8 C54 8 62 30 60 58 Z" fill="#78716C" stroke="#292524" strokeWidth={2.5} />
        <path d="M18 30 Q26 24 32 30 M38 42 Q46 36 52 42" stroke="#44403C" strokeWidth={2} fill="none" />
        <circle cx={10} cy={48} r={3} fill="#FDE68A" />
        <line x1={10} y1={51} x2={10} y2={58} stroke="#1E293B" strokeWidth={2} />
      </g>
    case 'sand':
      return <g>
        <path d="M6 54 Q32 22 58 54 Z" fill="#FDE68A" stroke="#CA8A04" strokeWidth={2} />
        {[[24, 46], [32, 40], [40, 48], [30, 50], [20, 52], [44, 52], [36, 34]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.6} fill="#A16207" />)}
      </g>
    case 'thermometer':
      return <g>
        <rect x={26} y={6} width={12} height={40} rx={6} fill="#FFFFFF" stroke="#475569" strokeWidth={2.5} />
        <rect x={29} y={22} width={6} height={28} fill="#EF4444" />
        <circle cx={32} cy={52} r={9} fill="#EF4444" stroke="#991B1B" strokeWidth={2.5} />
        <path d="M38 14 h5 M38 22 h5 M38 30 h5 M38 38 h5" stroke="#475569" strokeWidth={2} />
      </g>
    case 'rain-gauge':
      return <g>
        <path d="M18 6 L46 6 L40 16 L24 16 Z" fill="#E0F2FE" stroke="#475569" strokeWidth={2} strokeLinejoin="round" />
        <rect x={22} y={16} width={20} height={42} rx={3} fill="#F8FAFC" stroke="#475569" strokeWidth={2.5} />
        <rect x={24} y={40} width={16} height={16} fill="#38BDF8" />
        <path d="M42 24 h-6 M42 32 h-6 M42 40 h-6 M42 48 h-6" stroke="#475569" strokeWidth={2} />
      </g>
    case 'wind-vane':
      return <g>
        <line x1={32} y1={20} x2={32} y2={60} stroke="#475569" strokeWidth={3} />
        <path d="M8 20 L48 20 M48 20 L42 14 M48 20 L42 26" stroke="#0F172A" strokeWidth={3} strokeLinecap="round" fill="none" />
        <polygon points="8,20 16,12 16,28" fill="#EF4444" />
        <text x={32} y={10} textAnchor="middle" fontSize={10} fontWeight={900} fill="#0F172A">N</text>
        <circle cx={32} cy={20} r={3} fill="#0F172A" />
      </g>
    case 'drum':
      return <g>
        <ellipse cx={30} cy={26} rx={22} ry={8} fill="#FEF3C7" stroke="#92400E" strokeWidth={2.5} />
        <path d="M8 26 L8 50 A22 8 0 0 0 52 50 L52 26" fill="#EF4444" stroke="#92400E" strokeWidth={2.5} />
        <path d="M8 30 L20 48 L30 30 L40 48 L52 30" stroke="#FDE68A" strokeWidth={2} fill="none" />
        <line x1={44} y1={8} x2={60} y2={2} stroke="#92400E" strokeWidth={4} strokeLinecap="round" />
        <circle cx={44} cy={9} r={4} fill="#FDE68A" stroke="#92400E" strokeWidth={2} />
      </g>
    case 'rubber-band':
      return <g>
        <rect x={6} y={18} width={52} height={34} rx={4} fill="#FDBA74" stroke="#9A3412" strokeWidth={2.5} />
        <ellipse cx={32} cy={35} rx={10} ry={8} fill="#7C2D12" />
        {[24, 30, 36, 42].map(y => <line key={y} x1={4} y1={y} x2={60} y2={y} stroke="#DB2777" strokeWidth={2} />)}
      </g>
    default:
      return null
  }
}

export function Pic({ name, size = 56, x, y }) {
  const body = art(name)
  if (!body) return null
  return <svg viewBox="0 0 64 64" width={size} height={size} x={x} y={y} aria-hidden="true" style={{ overflow: 'visible' }}>{body}</svg>
}

// The picture for a card: a drawn pic, else an emoji, else nothing.
export function CardPicture({ card, size = 48 }) {
  if (card?.pic) return <Pic name={card.pic} size={size} />
  if (card?.emoji) return <span aria-hidden="true" style={{ fontSize: size * 0.85, lineHeight: 1 }}>{card.emoji}</span>
  return null
}

// The same picture placed inside an SVG, centered on (cx, cy).
export function SvgPicture({ card, cx, cy, size = 48 }) {
  if (card?.pic) return <Pic name={card.pic} size={size} x={cx - size / 2} y={cy - size / 2} />
  if (card?.emoji) return <text x={cx} y={cy + size * 0.3} textAnchor="middle" fontSize={size * 0.8} aria-hidden="true">{card.emoji}</text>
  return null
}
