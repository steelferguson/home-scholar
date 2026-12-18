// Polygons (3 to 12 sides) and simple 3D solids.
const LINE = '#134e4a'

function polygonPoints(sides, variant, rotate) {
  const cx = 100, cy = 100
  if (sides === 4 && variant === 'square') return [[40, 40], [160, 40], [160, 160], [40, 160]]
  if (sides === 4 && variant === 'rect') return [[20, 55], [180, 55], [180, 145], [20, 145]]
  if (sides === 4 && variant === 'quad') return [[55, 45], [150, 50], [180, 150], [25, 140]]
  const pts = []
  for (let i = 0; i < sides; i++) {
    // Irregular shapes: a fixed wobble in the radius (never random at render time).
    const r = variant === 'irregular' ? 82 * (0.72 + 0.28 * (((i * 7 + sides) % 5) / 4)) : 82
    const a = ((i / sides) * 360 + rotate - 90) * Math.PI / 180
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return pts
}

export function Polygon({ sides, variant = 'regular', rotate = 0, small = false }) {
  const pts = polygonPoints(sides, variant, rotate)
  return <svg viewBox="0 0 200 200" className={small ? 'w-20 h-20' : 'w-52 h-52 sm:w-64 sm:h-64'} role="img" aria-label="A shape" data-testid="polygon">
    <polygon points={pts.map((p) => p.join(',')).join(' ')} fill="#a5f3fc" stroke={LINE} strokeWidth="5" strokeLinejoin="round" />
    {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill={LINE} />)}
  </svg>
}

const FRONT = '#93c5fd', TOP = '#dbeafe', SIDE = '#60a5fa'
const prism = (x, y, w, h, dx, dy) => <g stroke={LINE} strokeWidth="3" strokeLinejoin="round">
  <path d={`M${x} ${y} l${dx} ${-dy} h${w} l${-dx} ${dy} z`} fill={TOP} />
  <path d={`M${x + w} ${y} l${dx} ${-dy} v${h} l${-dx} ${dy} z`} fill={SIDE} />
  <rect x={x} y={y} width={w} height={h} fill={FRONT} />
</g>

const SOLID_ART = {
  cube: () => prism(45, 75, 90, 90, 35, 30),
  rect_prism: () => prism(20, 95, 130, 70, 32, 28),
  tri_prism: () => <g stroke={LINE} strokeWidth="3" strokeLinejoin="round">
    <path d="M60 60 L140 45 L180 140 L100 155 Z" fill={SIDE} />
    <path d="M140 45 L180 140" fill="none" />
    <path d="M20 155 L60 60 L100 155 Z" fill={FRONT} />
  </g>,
  cylinder: () => <g stroke={LINE} strokeWidth="3">
    <path d="M50 50 V150 A50 16 0 0 0 150 150 V50" fill={FRONT} />
    <ellipse cx="100" cy="50" rx="50" ry="16" fill={TOP} />
  </g>,
  cone: () => <g stroke={LINE} strokeWidth="3" strokeLinejoin="round">
    <path d="M100 25 L45 150 A55 17 0 0 0 155 150 Z" fill={FRONT} />
    <path d="M45 150 A55 17 0 0 1 155 150" fill="none" strokeDasharray="6 5" />
  </g>,
  sphere: () => <g>
    <defs><radialGradient id="ball" cx="38%" cy="35%" r="70%"><stop offset="0%" stopColor="#eff6ff" /><stop offset="100%" stopColor="#3b82f6" /></radialGradient></defs>
    <circle cx="100" cy="100" r="70" fill="url(#ball)" stroke={LINE} strokeWidth="3" />
    <path d="M30 100 A70 20 0 0 0 170 100" fill="none" stroke={LINE} strokeWidth="2" />
    <path d="M30 100 A70 20 0 0 1 170 100" fill="none" stroke={LINE} strokeWidth="2" strokeDasharray="6 5" />
  </g>,
}

export function Solid({ solid, small = false }) {
  const art = SOLID_ART[solid]
  if (!art) return null
  return <svg viewBox="0 0 200 190" className={small ? 'w-24 h-24' : 'w-52 h-48 sm:w-64 sm:h-60'} role="img" aria-label="A solid shape" data-testid="solid">{art()}</svg>
}
