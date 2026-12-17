// Before and after pictures for the change-matter widget, each on a
// 120 x 100 grid. Names come from OBJECTS in changeMatter.js.

const CHOC = { fill: '#7C2D12', stroke: '#431407' }

function body(name) {
  switch (name) {
    case 'ice':
      return <g>
        <rect x={34} y={26} width={52} height={52} rx={8} fill="#BAE6FD" stroke="#0284C7" strokeWidth={3} />
        <path d="M34 34 L48 22 L98 22 L86 34" fill="#E0F2FE" stroke="#0284C7" strokeWidth={3} strokeLinejoin="round" />
        <path d="M86 34 L98 22 L98 68 L86 78" fill="#7DD3FC" stroke="#0284C7" strokeWidth={3} strokeLinejoin="round" />
        <path d="M42 40 L54 40 M42 48 L48 48" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" />
      </g>
    case 'puddle':
      return <g>
        <path d="M14 78 Q20 62 44 66 Q60 56 80 64 Q106 62 106 78 Q100 92 64 90 Q20 94 14 78 Z" fill="#7DD3FC" stroke="#0284C7" strokeWidth={3} />
        <path d="M34 76 Q48 70 62 74" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
      </g>
    case 'water-cup':
    case 'ice-cup':
      return <g>
        <path d="M32 18 L40 90 L80 90 L88 18 Z" fill="#F8FAFC" stroke="#475569" strokeWidth={3} strokeLinejoin="round" />
        {name === 'water-cup'
          ? <path d="M35 40 L39.5 87 L80.5 87 L85 40 Z" fill="#7DD3FC" />
          : <g>
            <path d="M35 40 L39.5 87 L80.5 87 L85 40 Z" fill="#E0F2FE" />
            <path d="M44 50 L58 48 M64 62 L74 58 M48 72 L56 76" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" />
            <path d="M35 40 L85 40" stroke="#0284C7" strokeWidth={3} />
          </g>}
      </g>
    case 'chocolate':
      return <g>
        <rect x={24} y={24} width={72} height={52} rx={6} fill={CHOC.fill} stroke={CHOC.stroke} strokeWidth={3} />
        {[0, 1, 2].map(c => [0, 1].map(r => <rect key={`${c}${r}`} x={30 + c * 22} y={30 + r * 22} width={16} height={16} rx={3} fill="#9A3412" stroke={CHOC.stroke} strokeWidth={1.5} />))}
      </g>
    case 'chocolate-melted':
      return <g>
        <ellipse cx={60} cy={82} rx={46} ry={10} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={3} />
        <path d="M22 80 Q24 66 40 68 Q50 56 66 62 Q86 58 96 72 Q100 82 84 84 L36 84 Q22 84 22 80 Z" fill={CHOC.fill} stroke={CHOC.stroke} strokeWidth={3} />
        <path d="M40 70 Q50 66 58 70" stroke="#B45309" strokeWidth={3} fill="none" strokeLinecap="round" />
      </g>
    case 'butter':
      return <g>
        <ellipse cx={60} cy={82} rx={46} ry={10} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={3} />
        <path d="M24 48 L44 34 L100 34 L80 48 Z" fill="#FEF9C3" stroke="#CA8A04" strokeWidth={3} strokeLinejoin="round" />
        <path d="M24 48 L80 48 L80 78 L24 78 Z" fill="#FDE68A" stroke="#CA8A04" strokeWidth={3} strokeLinejoin="round" />
        <path d="M80 48 L100 34 L100 64 L80 78 Z" fill="#FCD34D" stroke="#CA8A04" strokeWidth={3} strokeLinejoin="round" />
      </g>
    case 'butter-melted':
      return <g>
        <ellipse cx={60} cy={82} rx={46} ry={10} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={3} />
        <ellipse cx={60} cy={80} rx={36} ry={7} fill="#FDE047" stroke="#CA8A04" strokeWidth={3} />
        <ellipse cx={50} cy={78} rx={10} ry={2} fill="#FFFFFF" opacity={0.7} />
      </g>
    case 'clay-ball':
      return <g>
        <circle cx={60} cy={56} r={32} fill="#F472B6" stroke="#9D174D" strokeWidth={3} />
        <ellipse cx={48} cy={44} rx={9} ry={6} fill="#FBCFE8" />
      </g>
    case 'clay-folded':
      return <g>
        <path d="M18 80 Q18 50 60 46 Q102 50 102 80 Z" fill="#F472B6" stroke="#9D174D" strokeWidth={3} strokeLinejoin="round" />
        <path d="M24 78 Q60 66 96 78" stroke="#9D174D" strokeWidth={3} fill="none" />
      </g>
    case 'clay-pieces':
      return <g>
        <path d="M14 76 A26 26 0 0 1 66 76 Z" fill="#F472B6" stroke="#9D174D" strokeWidth={3} />
        <path d="M58 46 A26 26 0 0 0 110 46 Z" fill="#F472B6" stroke="#9D174D" strokeWidth={3} transform="rotate(180 84 54)" />
      </g>
    case 'paper':
      return <g>
        <rect x={30} y={14} width={60} height={76} rx={3} fill="#FFFFFF" stroke="#64748B" strokeWidth={3} />
        <path d="M40 32 H80 M40 44 H80 M40 56 H80 M40 68 H70" stroke="#93C5FD" strokeWidth={2.5} />
      </g>
    case 'paper-cut':
      return <g>
        <path d="M14 30 L50 22 L56 54 L18 62 Z" fill="#FFFFFF" stroke="#64748B" strokeWidth={3} strokeLinejoin="round" />
        <path d="M62 18 L100 24 L94 58 L58 50 Z" fill="#FFFFFF" stroke="#64748B" strokeWidth={3} strokeLinejoin="round" />
        <path d="M30 64 L64 60 L68 92 L34 94 Z" fill="#FFFFFF" stroke="#64748B" strokeWidth={3} strokeLinejoin="round" />
        <path d="M72 62 L104 66 L100 90 L74 88 Z" fill="#FFFFFF" stroke="#64748B" strokeWidth={3} strokeLinejoin="round" />
      </g>
    case 'paper-folded':
      return <g>
        <polygon points="30,14 90,90 30,90" fill="#FFFFFF" stroke="#64748B" strokeWidth={3} strokeLinejoin="round" />
        <polygon points="30,14 90,14 90,90" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth={2} strokeDasharray="4 4" />
        <path d="M38 58 H58 M38 70 H68 M38 82 H80" stroke="#93C5FD" strokeWidth={2.5} />
        <path d="M30 14 L90 90" stroke="#475569" strokeWidth={3} />
        <path d="M74 30 q10 4 8 16" stroke="#F59E0B" strokeWidth={3} fill="none" strokeLinecap="round" />
        <polygon points="78,44 82,50 86,43" fill="#F59E0B" />
      </g>
    case 'wood-rough':
    case 'wood-smooth':
    case 'wood-cut': {
      const rough = name === 'wood-rough'
      const block = (x, w) => <g key={x}>
        <rect x={x} y={34} width={w} height={44} rx={rough ? 2 : 8} fill="#D97706" stroke="#78350F" strokeWidth={3} />
        <path d={`M${x + 6} 46 Q${x + w / 2} 40 ${x + w - 6} 48 M${x + 6} 60 Q${x + w / 2} 66 ${x + w - 6} 58`} stroke="#92400E" strokeWidth={2} fill="none" />
      </g>
      return <g>
        {name === 'wood-cut' ? [block(12, 44), block(64, 44)] : block(18, 84)}
        {rough && <path d="M18 34 l6 -6 l4 6 l6 -5 l5 5 l7 -6 l4 6 l6 -5 l5 5 l7 -6 l5 6 l6 -5 l5 5 l8 -6 l6 6 M18 78 l5 6 l5 -6 l6 6 l5 -6 l7 6 l5 -6 l6 6 l5 -6 l6 6 l5 -6 l7 6 l6 -6 l6 6 l6 -6" stroke="#78350F" strokeWidth={2.5} fill="none" strokeLinejoin="round" />}
        {name === 'wood-smooth' && <path d="M30 42 L50 42" stroke="#FEF3C7" strokeWidth={4} strokeLinecap="round" />}
      </g>
    }
    case 'apple':
      return <g>
        <path d="M60 28 q2 -10 8 -14" stroke="#78350F" strokeWidth={4} fill="none" strokeLinecap="round" />
        <ellipse cx={72} cy={18} rx={9} ry={5} fill="#22C55E" transform="rotate(-25 72 18)" />
        <circle cx={60} cy={58} r={30} fill="#EF4444" stroke="#B91C1C" strokeWidth={3} />
        <ellipse cx={48} cy={46} rx={7} ry={5} fill="#FECACA" />
      </g>
    case 'apple-slices':
      return <g>
        {[[30, 64, -20], [60, 70, 0], [90, 64, 20]].map(([x, y, r]) => <g key={x} transform={`rotate(${r} ${x} ${y})`}>
          <path d={`M${x - 16} ${y - 8} A18 18 0 0 0 ${x + 16} ${y - 8} Z`} fill="#FEF9C3" stroke="#B91C1C" strokeWidth={4} strokeLinejoin="round" />
          <circle cx={x - 3} cy={y - 2} r={2} fill="#78350F" />
          <circle cx={x + 3} cy={y - 2} r={2} fill="#78350F" />
        </g>)}
      </g>
    case 'beads-apart':
    case 'beads-mixed': {
      const mixed = name === 'beads-mixed'
      const beads = [[22, 50], [34, 64], [24, 76], [40, 46], [44, 78]]
      const buttons = [[80, 50], [94, 64], [82, 78], [100, 46], [100, 82]]
      // Mixed: the same ten things, scattered together in one pile.
      const MIX_B = [[30, 52], [58, 48], [44, 70], [76, 66], [64, 84]]
      const MIX_U = [[46, 40], [72, 44], [30, 74], [58, 64], [88, 80]]
      const at = (pts, mix) => (mixed ? mix : pts)
      return <g>
        {at(beads, MIX_B).map(([x, y], i) => <circle key={`b${i}`} cx={x} cy={y} r={7} fill="#A855F7" stroke="#6B21A8" strokeWidth={2.5} />)}
        {at(buttons, MIX_U).map(([x, y], i) => <g key={`u${i}`}>
          <circle cx={x} cy={y} r={8} fill="#FBBF24" stroke="#B45309" strokeWidth={2.5} />
          <circle cx={x - 2.5} cy={y} r={1.5} fill="#B45309" />
          <circle cx={x + 2.5} cy={y} r={1.5} fill="#B45309" />
        </g>)}
      </g>
    }
    default:
      return <text x={60} y={60} textAnchor="middle" fontSize={40}>?</text>
  }
}

export default function MatterArt({ name, label }) {
  return <svg viewBox="0 0 120 100" className="h-28 w-32 sm:h-36 sm:w-40" role="img" aria-label={label} data-art={name}>{body(name)}</svg>
}
