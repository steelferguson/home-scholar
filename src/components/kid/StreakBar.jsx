import { streakMessage } from '../../lib/engagement'

const LETTERS = ['M', 'T', 'W', 'T', 'F']
const DOT_LABEL = {
  done: 'plan done', rest: 'rest day', today: 'today', missed: 'no plan done', upcoming: 'coming up', none: 'before you started',
}

// A flame with the school-day streak and this week's five weekday dots.
// `streak` is child_engagement().streak. Renders nothing without it.
// compact: one small pill for page headers (the path page).
export default function StreakBar({ streak, compact = false }) {
  if (!streak?.week) return null
  const lit = streak.current > 0 || streak.today_done
  const days = streak.current === 1 ? 'day' : 'days'
  if (compact) {
    return <span data-testid="streak-chip" className="inline-flex items-center gap-2 rounded-full bg-orange-50 border-2 border-orange-200 px-3 py-1.5 text-lg font-extrabold text-orange-800"
      aria-label={`Streak: ${streak.current} school ${days}`}>
      <Flame lit={lit} size={26} /> {streak.current}
      <span className="flex gap-1" aria-hidden="true">{streak.week.map(d => <Dot key={d.day} status={d.status} small />)}</span>
    </span>
  }
  return <section data-testid="streak-bar" aria-label="My streak"
    className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl bg-gradient-to-r from-orange-50 to-amber-50 border-2 border-orange-200 px-4 py-2">
    <span className="flex-none" aria-hidden="true"><Flame lit={lit} size={34} /></span>
    <p className="flex-1 min-w-[120px] text-[20px] leading-tight font-extrabold text-orange-900">
      <span data-testid="streak-count">{streak.current}</span>-day streak
    </p>
    <ol className="flex flex-none gap-1" aria-label="This week (school days)">
      {streak.week.map((d, i) => <li key={d.day} className="grid justify-items-center gap-0.5">
        <Dot status={d.status} />
        <span className="text-[11px] leading-none font-bold text-stone-500" aria-hidden="true">{LETTERS[i]}</span>
        <span className="sr-only">{LETTERS[i]}: {DOT_LABEL[d.status] || d.status}</span>
      </li>)}
    </ol>
    <p className="basis-full text-[14px] leading-snug font-semibold text-stone-600" data-testid="streak-message">{streakMessage(streak)}</p>
  </section>
}

function Dot({ status, small = false }) {
  const size = small ? 'w-3 h-3' : 'w-6 h-6'
  const look = status === 'done' ? 'bg-orange-500 border-orange-500 text-white'
    : status === 'rest' ? 'bg-sky-200 border-sky-300 text-sky-700'
      : status === 'today' ? 'bg-white border-orange-400 border-dashed'
        : 'bg-white border-stone-300'
  return <span aria-hidden="true" className={`${size} grid place-items-center rounded-full border-2 text-[12px] font-black ${look}`}>
    {!small && (status === 'done' ? '✓' : status === 'rest' ? 'z' : '')}
  </span>
}

// Original flame drawing; grey when there is no streak yet.
export function Flame({ lit = true, size = 48 }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-hidden="true">
    <path d="M24 3c2 8 11 12 11 24a11 11 0 0 1-22 0c0-6 3-9 5-12 1 4 3 6 5 6-2-6-1-12 1-18z"
      fill={lit ? '#f97316' : '#d6d3d1'} />
    <path d="M24 22c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3-1-3 0-6 0-8z"
      fill={lit ? '#fde047' : '#f5f5f4'} />
  </svg>
}
