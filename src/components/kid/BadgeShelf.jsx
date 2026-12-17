// Weekly quest badges: one medal per week the quest was finished.
// `badges` is child_engagement().badges ([{ week_start }], newest first).
const COLORS = [
  ['#f59e0b', '#fde68a'], ['#10b981', '#a7f3d0'], ['#6366f1', '#c7d2fe'], ['#ec4899', '#fbcfe8'], ['#0ea5e9', '#bae6fd'],
]
const weekLabel = day => {
  const d = new Date(`${day}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
const colorFor = day => COLORS[Math.abs([...String(day)].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)) % COLORS.length]

export default function BadgeShelf({ badges, title = 'My badges' }) {
  if (!Array.isArray(badges)) return null
  return <section data-testid="badge-shelf" aria-labelledby="badge-shelf-heading" className="grid gap-2">
    <h3 id="badge-shelf-heading" className="text-lg font-extrabold text-stone-800">🏅 {title} <span className="text-stone-500 font-bold">({badges.length})</span></h3>
    {badges.length === 0
      ? <p className="text-[15px] font-semibold text-stone-600">Finish a weekly quest to put your first medal here.</p>
      : <ul className="flex flex-wrap gap-3">
        {badges.map(b => <li key={b.week_start} className="grid justify-items-center gap-1 w-[76px]">
          <Medal colors={colorFor(b.week_start)} />
          <span className="text-[13px] font-bold text-stone-600 text-center leading-tight">Week of {weekLabel(b.week_start)}</span>
        </li>)}
      </ul>}
  </section>
}

export function Medal({ colors = COLORS[0], size = 64 }) {
  const [main, light] = colors
  return <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Medal">
    <path d="M20 2h10l6 20h-10z" fill="#ef4444" />
    <path d="M44 2H34l-6 20h10z" fill="#3b82f6" />
    <circle cx="32" cy="40" r="20" fill={main} />
    <circle cx="32" cy="40" r="15" fill={light} />
    <path d="M32 29l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L32 45.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill={main} />
  </svg>
}
