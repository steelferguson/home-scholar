import { useState } from 'react'
import { saveWorkItem } from '../../lib/workItems'
import { MINUTE_STEP, MAX_MINUTES, MAX_TITLE, MAX_SENTENCE, readingLogProblem, readingLogRow } from '../../lib/engagement'

// Kid form for a real book read off screen: title, minutes (big stepper in
// fives), 1 to 5 stars and an optional sentence. Saved as a work_items row
// (kind 'reading_log', planner {minutes, stars}) so it lands in the parent
// review queue. Nothing is read aloud.
//   onSaved()       after a successful save
//   onSaveFailed    optional: offered when saving fails (the plan uses it to
//                   tick the step anyway)
//   recentTitles    book names logged before, as one-tap choices
export default function ReadingLog({ client, profile, onSaved, onSaveFailed, recentTitles = [] }) {
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState(20)
  const [stars, setStars] = useState(0)
  const [sentence, setSentence] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [failed, setFailed] = useState(false)
  const save = async event => {
    event.preventDefault()
    const issue = readingLogProblem({ title, minutes, stars })
    setProblem(issue)
    if (issue) return
    setBusy(true); setFailed(false)
    const ok = await saveWorkItem(client, readingLogRow(profile.id, { title, minutes, stars, sentence }))
    setBusy(false)
    if (ok) onSaved?.()
    else { setFailed(true); setProblem('Couldn’t save your book. Try again.') }
  }
  const step = by => setMinutes(m => Math.min(MAX_MINUTES, Math.max(MINUTE_STEP, m + by)))
  const choices = recentTitles.filter(t => t.trim().toLowerCase() !== title.trim().toLowerCase()).slice(0, 4)
  return <form onSubmit={save} className="grid gap-5" data-testid="reading-log">
    <div className="grid gap-2">
      <label htmlFor="log-title" className="text-xl font-extrabold text-stone-800">📖 What book did you read?</label>
      <input id="log-title" value={title} maxLength={MAX_TITLE} onChange={e => setTitle(e.target.value)} autoComplete="off"
        placeholder="Book name" className="w-full rounded-2xl border-2 border-stone-300 px-4 py-3 text-[22px] font-semibold focus:border-violet-500" />
      {choices.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Books you read before">
        {choices.map(t => <button key={t} type="button" onClick={() => setTitle(t)}
          className="min-h-[48px] rounded-full bg-violet-100 px-4 text-[17px] font-bold text-violet-900">{t}</button>)}
      </div>}
    </div>

    <div className="grid gap-2">
      <span className="text-xl font-extrabold text-stone-800" id="log-minutes-label">⏱️ How many minutes?</span>
      <div className="flex items-center gap-3" role="group" aria-labelledby="log-minutes-label">
        <button type="button" onClick={() => step(-MINUTE_STEP)} aria-label="5 minutes less" disabled={minutes <= MINUTE_STEP}
          className="w-[72px] h-[72px] flex-none rounded-2xl bg-stone-200 text-4xl font-black text-stone-800">−</button>
        <output className="flex-1 text-center text-[44px] font-black text-stone-900 leading-none" data-testid="log-minutes" aria-live="polite">
          {minutes}<span className="block text-[17px] font-bold text-stone-500">minutes</span>
        </output>
        <button type="button" onClick={() => step(MINUTE_STEP)} aria-label="5 minutes more" disabled={minutes >= MAX_MINUTES}
          className="w-[72px] h-[72px] flex-none rounded-2xl bg-violet-600 text-4xl font-black text-white">+</button>
      </div>
    </div>

    <div className="grid gap-2">
      <span className="text-xl font-extrabold text-stone-800" id="log-stars-label">⭐ How much did you like it?</span>
      <div className="flex justify-between gap-1" role="radiogroup" aria-labelledby="log-stars-label">
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => setStars(n)}
          className={`w-[60px] h-[60px] rounded-2xl text-[38px] leading-none transition-transform ${n <= stars ? 'bg-amber-100 scale-105' : 'bg-stone-100 grayscale opacity-50'}`}>⭐</button>)}
      </div>
    </div>

    <div className="grid gap-2">
      <label htmlFor="log-sentence" className="text-xl font-extrabold text-stone-800">✏️ One sentence about it <span className="font-bold text-stone-500">(if you want)</span></label>
      <textarea id="log-sentence" rows={2} value={sentence} maxLength={MAX_SENTENCE} onChange={e => setSentence(e.target.value)}
        placeholder="My favorite part was…" className="w-full rounded-2xl border-2 border-stone-300 px-4 py-3 text-[20px] focus:border-violet-500" />
    </div>

    {problem && <p role="alert" className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-4 py-2 text-[18px] font-bold text-amber-900">{problem}</p>}
    <button type="submit" disabled={busy} className="min-h-[68px] rounded-2xl bg-emerald-600 text-[24px] font-extrabold text-white shadow-[0_5px_0_#047857]">
      {busy ? 'Saving…' : 'Save my book'}
    </button>
    {failed && onSaveFailed && <button type="button" onClick={onSaveFailed} className="min-h-[52px] rounded-2xl border-2 border-stone-300 text-[18px] font-bold text-stone-700">
      Just tick my reading done
    </button>}
  </form>
}
