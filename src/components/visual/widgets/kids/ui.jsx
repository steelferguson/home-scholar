// Shared pieces for the kid math widgets: shapes, big buttons, steppers.

// One countable thing, centered on (x, y) with radius r.
export function Item({ shape = 'circle', x = 0, y = 0, r = 20, color, crossed = false }) {
  const fill = color?.fill ?? '#FB923C'
  const stroke = color?.stroke ?? '#C2410C'
  let body
  switch (shape) {
    case 'star': {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 ? r * 0.45 : r
        return `${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`
      }).join(' ')
      body = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={r * 0.12} strokeLinejoin="round" />
      break
    }
    case 'square':
      body = <rect x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} rx={r * 0.25} fill={fill} stroke={stroke} strokeWidth={r * 0.12} />
      break
    case 'apple':
      body = <g>
        <path d={`M${x} ${y - r * 0.6} q ${r * 0.1} ${-r * 0.4} ${r * 0.35} ${-r * 0.5}`} stroke="#78350F" strokeWidth={r * 0.14} fill="none" strokeLinecap="round" />
        <ellipse cx={x + r * 0.35} cy={y - r * 0.85} rx={r * 0.28} ry={r * 0.14} fill="#22C55E" transform={`rotate(-25 ${x + r * 0.35} ${y - r * 0.85})`} />
        <circle cx={x} cy={y + r * 0.1} r={r * 0.85} fill="#EF4444" stroke="#B91C1C" strokeWidth={r * 0.12} />
        <circle cx={x - r * 0.3} cy={y - r * 0.15} r={r * 0.18} fill="#FECACA" />
      </g>
      break
    case 'fish':
      body = <g>
        <polygon points={`${x + r * 0.55},${y} ${x + r},${y - r * 0.55} ${x + r},${y + r * 0.55}`} fill={fill} stroke={stroke} strokeWidth={r * 0.1} strokeLinejoin="round" />
        <ellipse cx={x - r * 0.1} cy={y} rx={r * 0.75} ry={r * 0.5} fill={fill} stroke={stroke} strokeWidth={r * 0.12} />
        <circle cx={x - r * 0.45} cy={y - r * 0.1} r={r * 0.1} fill="#1E293B" />
      </g>
      break
    default:
      body = <g>
        <circle cx={x} cy={y} r={r * 0.9} fill={fill} stroke={stroke} strokeWidth={r * 0.12} />
        <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.22} fill="#ffffff" opacity="0.45" />
      </g>
  }
  return <g opacity={crossed ? 0.35 : 1}>
    {body}
    {crossed && <g stroke="#DC2626" strokeWidth={r * 0.22} strokeLinecap="round">
      <line x1={x - r * 0.8} y1={y - r * 0.8} x2={x + r * 0.8} y2={y + r * 0.8} />
      <line x1={x + r * 0.8} y1={y - r * 0.8} x2={x - r * 0.8} y2={y + r * 0.8} />
    </g>}
  </g>
}

const tones = {
  go: 'bg-amber-400 text-amber-950 shadow-[0_4px_0_#B45309]',
  calm: 'bg-white text-slate-800 border-2 border-slate-200 shadow-[0_4px_0_#CBD5E1]',
  blue: 'bg-sky-500 text-white shadow-[0_4px_0_#0369A1]',
  green: 'bg-emerald-500 text-white shadow-[0_4px_0_#047857]',
  picked: 'bg-sky-100 text-sky-900 border-2 border-sky-500 shadow-[0_4px_0_#0369A1]',
}

// A chunky button: at least 56px tall, presses down on tap.
export function KidButton({ tone = 'calm', className = '', children, ...rest }) {
  return <button type="button" style={{ touchAction: 'manipulation' }}
    className={`min-h-14 min-w-14 rounded-2xl px-5 text-xl font-extrabold transition active:translate-y-1 active:shadow-none disabled:opacity-40 disabled:active:translate-y-0 ${tones[tone]} ${className}`}
    {...rest}>{children}</button>
}

// Big minus / value / plus, used instead of sliders.
export function Stepper({ label, value, onChange, min = 0, max = 10 }) {
  return <div className="flex flex-col items-center gap-1">
    <span className="text-base font-bold text-slate-500">{label}</span>
    <div className="flex items-center gap-3">
      <KidButton aria-label={`fewer ${label}`} disabled={value <= min} onClick={() => onChange(-1)} className="w-14 px-0"><span className="text-4xl leading-none">−</span></KidButton>
      <span className="w-12 text-center text-4xl font-black tabular-nums text-slate-800">{value}</span>
      <KidButton aria-label={`more ${label}`} disabled={value >= max} onClick={() => onChange(1)} className="w-14 px-0"><span className="text-4xl leading-none">+</span></KidButton>
    </div>
  </div>
}

// The number sentence a widget builds, big and centered.
export function Sentence({ children, tone = 'plain', testId }) {
  if (!children) return null
  const look = tone === 'win' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-50 text-slate-800 border-slate-200'
  return <p data-testid={testId} aria-live="polite" className={`mx-auto mt-3 w-fit rounded-2xl border-2 px-5 py-2 text-center text-3xl font-black tabular-nums tracking-wide ${look}`}>{children}</p>
}

export function WidgetBox({ children, className = '' }) {
  return <div className={`kid-widget mx-auto flex w-full max-w-xl flex-col items-center gap-3 select-none ${className}`} style={{ WebkitTouchCallout: 'none' }}>{children}</div>
}
