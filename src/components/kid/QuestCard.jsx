import { useState } from 'react'
import { QUEST } from '../../lib/engagement'
import BadgeShelf, { Medal } from './BadgeShelf'

const ICONS = Object.fromEntries(QUEST.map(q => [q.id, q.icon]))

// This week's quest: four parts with progress bars, the badge when all are
// done, and the badge shelf. Folded to one line by default so the plan's
// Start button stays the most obvious thing on the page.
// `quest` and `badges` come from child_engagement(). Renders nothing without them.
export default function QuestCard({ quest, badges = [], defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!Array.isArray(quest?.parts)) return null
  const doneParts = quest.parts.filter(p => p.done).length
  return <section data-testid="quest-card" aria-labelledby="quest-heading"
    className={`rounded-3xl border-2 ${quest.complete ? 'border-amber-400 bg-amber-50' : 'border-violet-200 bg-violet-50'} px-4 py-1.5`}>
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
      className="flex w-full items-center gap-3 text-left min-h-[48px]">
      <span className="text-3xl flex-none" aria-hidden="true">{quest.complete ? '🏅' : '🧭'}</span>
      <span className="flex-1 min-w-0">
        <span id="quest-heading" className="block text-[19px] font-extrabold text-violet-950 leading-tight">
          {quest.complete ? 'Quest complete! Badge earned!' : 'Weekly quest'}
        </span>
        <span className="flex gap-1.5 mt-1.5" aria-hidden="true">
          {quest.parts.map(p => <span key={p.id} className="h-2.5 flex-1 rounded-full bg-white border border-violet-200 overflow-hidden">
            <span className={`block h-full rounded-full ${p.done ? 'bg-emerald-500' : 'bg-violet-400'}`} style={{ width: `${Math.min(100, p.count / p.target * 100)}%` }} />
          </span>)}
        </span>
      </span>
      <span className="flex-none text-[15px] font-bold text-violet-800" data-testid="quest-summary">{doneParts} of {quest.parts.length}</span>
      <span className="flex-none text-xl text-violet-700" aria-hidden="true">{open ? '▴' : '▾'}</span>
    </button>
    {open && <div className="grid gap-3 pt-2 pb-2">
      {quest.complete && <div className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2">
        <Medal size={56} />
        <p className="text-[17px] font-bold text-amber-900">You did every part this week. This medal is yours to keep!</p>
      </div>}
      <ul className="grid gap-2.5">{quest.parts.map(p => <li key={p.id} data-testid={`quest-${p.id}`} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5">
        <span className="text-2xl flex-none" aria-hidden="true">{p.done ? '✅' : ICONS[p.id] || '⭐'}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[17px] font-bold text-stone-800">{p.label}</span>
          <span className="block h-3 mt-1 rounded-full bg-stone-200 overflow-hidden" role="progressbar" aria-label={p.label}
            aria-valuemin={0} aria-valuemax={p.target} aria-valuenow={Math.min(p.count, p.target)}>
            <span className={`block h-full rounded-full ${p.done ? 'bg-emerald-500' : 'bg-violet-500'}`} style={{ width: `${Math.min(100, p.count / p.target * 100)}%` }} />
          </span>
        </span>
        <span className="flex-none text-[17px] font-extrabold text-stone-700">{Math.min(p.count, p.target)}/{p.target}</span>
      </li>)}</ul>
      <p className="text-[14px] font-semibold text-stone-500">A new quest starts every Monday.</p>
      <BadgeShelf badges={badges} />
    </div>}
  </section>
}
