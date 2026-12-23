import InvestigationLog from './InvestigationLog'
import { hasLog } from '../../lib/investigation'

// The "Try it at home" card at the end of a kid lesson: a hands-on idea for
// a grown-up and the child to do together, off the screen, then a science log
// to fill in afterwards (InvestigationLog; `log` comes from the player).
export default function ActivityCard({ activity, log }) {
  const a = activity || {}
  return <div className="flex flex-col gap-3" data-testid="activity-card">
    <p className="text-base font-extrabold uppercase tracking-widest text-emerald-700">Try it at home</p>
    <h2 className="text-3xl font-black text-slate-800">{a.title}</h2>
    {a.time && <p className="text-lg font-bold text-slate-500">About {a.time}. Ask a grown-up to help.</p>}
    {Array.isArray(a.materials) && a.materials.length > 0 && <section className="rounded-2xl bg-amber-50 p-3">
      <h3 className="text-lg font-black text-amber-800">You need</h3>
      <ul className="mt-1 flex flex-wrap gap-2">
        {a.materials.map((m, i) => <li key={i} className="rounded-full bg-white px-3 py-1 text-base font-bold text-slate-700 shadow-sm">{m}</li>)}
      </ul>
    </section>}
    <ol className="flex flex-col gap-2">
      {(a.steps || []).map((s, i) => <li key={i} className="flex gap-3 text-lg font-semibold text-slate-700">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-700 text-base font-black text-white">{i + 1}</span>
        <span>{s}</span>
      </li>)}
    </ol>
    {a.talk && <p className="rounded-2xl bg-sky-50 p-3 text-lg font-bold text-sky-900"><span aria-hidden="true">💬 </span>Talk about it: {a.talk}</p>}
    {a.safety && <p className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-3 text-base font-bold text-rose-800"><span aria-hidden="true">⚠️ </span>{a.safety}</p>}
    {hasLog(a) && <InvestigationLog activity={a} log={log} />}
  </div>
}
