import { useEffect, useState } from 'react'
import { STICKERS, MAX_NOTE, loadReviewQueue, groupByChild, reviewItem } from '../../lib/workItems'

const KIND_LABEL = { writing: 'Writing', short_response: 'Reading answer', reading_log: 'Reading log', investigation: 'Science log' }
const when = iso => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

// Parent page section: writing pieces and typed reading answers waiting for a
// sticker or a note, newest first per child, with a collapsed history.
// Mount it only while parent controls are unlocked (the parent lock is the
// gate; see scripts/setup_review.sql). `client` is the Supabase client, passed
// in so /preview.html can render this with mock data.
export default function ReviewQueue({ client, profiles, fetchJson }) {
  const ids = profiles.map(p => p.id).join(',')
  const [state, setState] = useState({ loading: true, items: [], missing: false, error: null })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let stale = false
    loadReviewQueue(client, ids ? ids.split(',') : [], fetchJson)
      .then(result => { if (!stale) setState({ loading: false, error: null, ...result }) })
      .catch(() => { if (!stale) setState({ loading: false, items: [], missing: false, error: 'Could not load the review queue.' }) })
    return () => { stale = true }
  }, [client, ids, fetchJson, reload])

  const update = done => setState(s => ({ ...s, items: s.items.map(i => (i.key === done.key ? done : i)) }))
  const groups = groupByChild(state.items, profiles.map(p => p.id))
  const waitingTotal = Object.values(groups).reduce((n, g) => n + g.waiting.length, 0)

  if (!profiles.length) return null
  return <section className="grid gap-3.5" aria-labelledby="review-heading" data-testid="review-queue">
    <h2 id="review-heading" className="text-[22px] font-semibold">To review {waitingTotal > 0 && <span className="ml-1 inline-block rounded-full bg-amber-300 px-2.5 text-base align-middle">{waitingTotal}</span>}</h2>
    <p>Writing, typed reading answers and science logs land here. Leave a sticker or a short note; your child sees the latest ones.</p>
    {state.loading && <p role="status">Loading the review queue…</p>}
    {state.error && <p role="alert">{state.error} <button onClick={() => { setState(s => ({ ...s, loading: true })); setReload(n => n + 1) }}>Try again</button></p>}
    {state.missing && <p className="text-sm text-stone-600">Writing pieces will appear here once <code>scripts/setup_review.sql</code> has been run.</p>}
    {!state.loading && profiles.map(child => {
      const group = groups[child.id]
      return <fieldset key={child.id} className="grid gap-3 p-3 border border-[#d1d2d4] rounded-xl">
        <legend className="px-1.5 font-semibold">{child.name}</legend>
        {group.waiting.length === 0 && <p className="text-stone-600 px-1.5">Nothing waiting. 🎉</p>}
        {group.waiting.map(item => <ReviewCard key={item.key} item={item} client={client} onDone={update} />)}
        {group.reviewed.length > 0 && <details className="px-1.5">
          <summary className="cursor-pointer font-semibold py-2">Reviewed ({group.reviewed.length})</summary>
          <ul className="grid gap-2 pt-1">
            {group.reviewed.map(item => <li key={item.key} className="rounded-lg bg-stone-50 px-3 py-2">
              <div className="flex gap-2 items-baseline"><span className="text-2xl">{item.sticker || '✓'}</span><b className="flex-1">{item.title}</b><small className="text-stone-500">{when(item.createdAt)}</small></div>
              {item.note && <p className="text-sm text-stone-700">“{item.note}”</p>}
              <p className="text-sm text-stone-500 line-clamp-2">{item.mode === 'paper' ? 'Written on paper' : item.body}</p>
            </li>)}
          </ul>
        </details>}
      </fieldset>
    })}
  </section>
}

function ReviewCard({ item, client, onDone }) {
  const [sticker, setSticker] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const save = async () => {
    setBusy(true); setError(null)
    try { onDone(await reviewItem(client, item, { sticker, note })) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const ticked = item.checklist.filter(c => c.checked).length
  return <article className="grid gap-2 rounded-xl bg-white p-3 shadow-sm border border-stone-200" data-testid="review-item">
    <div className="flex items-baseline gap-2 flex-wrap">
      <span className="text-xs font-bold uppercase tracking-wide text-stone-500">{KIND_LABEL[item.kind] || 'Work'}{item.mode === 'paper' ? ' · on paper' : ''}</span>
      <small className="ml-auto text-stone-500">{when(item.createdAt)}</small>
    </div>
    <h3 className="text-lg font-semibold leading-snug">{item.title}</h3>
    {item.prompt && <p className="text-sm text-stone-600 whitespace-pre-line">{item.prompt}</p>}
    {item.kind === 'reading_log' && <p className="text-[17px]" data-testid="log-details">📖 {Number(item.details?.minutes) || '?'} minutes · <span className="text-amber-600" aria-label={`${Number(item.details?.stars) || 0} of 5 stars`}>{'★'.repeat(Math.min(5, Number(item.details?.stars) || 0))}</span>{!item.body && <span className="text-stone-500"> · no sentence</span>}</p>}
    {item.kind === 'reading_log' && !item.body ? null : item.mode === 'paper'
      ? <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
          <p className="font-semibold">📝 Written on paper. Ask to see it.</p>
          {item.planner.length > 0 && <ul className="mt-1 text-sm list-disc pl-5">{item.planner.map((b, i) => <li key={i}><b>{b.label}:</b> {b.text}</li>)}</ul>}
        </div>
      : <blockquote className="rounded-lg bg-stone-50 border-l-4 border-stone-300 px-3 py-2 text-[17px] leading-relaxed whitespace-pre-wrap break-words">{item.body}</blockquote>}
    {item.mode !== 'paper' && item.planner.length > 0 && <details className="text-sm"><summary className="cursor-pointer">Plan</summary><ul className="list-disc pl-5">{item.planner.map((b, i) => <li key={i}><b>{b.label}:</b> {b.text}</li>)}</ul></details>}
    {item.checklist.length > 0 && (item.kind === 'investigation'
      ? <p className="text-sm text-stone-600">{ticked ? '✏️ Drew it on paper. Ask to see it.' : 'No drawing.'}</p>
      : <p className="text-sm text-stone-600">Self-check: {ticked} of {item.checklist.length} ticked</p>)}
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sticker">
      {STICKERS.map(s => <button key={s} type="button" aria-pressed={sticker === s} onClick={() => setSticker(sticker === s ? null : s)}
        className={`text-2xl w-12 ${sticker === s ? 'bg-amber-200' : 'bg-white'}`}
        style={sticker === s ? { borderColor: '#b45309', borderWidth: 2 } : undefined}>{s}</button>)}
    </div>
    <label className="text-sm text-stone-700" htmlFor={`note-${item.key}`}>Note (optional)</label>
    <textarea id={`note-${item.key}`} rows={2} maxLength={MAX_NOTE} value={note} onChange={e => setNote(e.target.value)}
      placeholder="I love the part where…" className="w-full rounded-lg border border-[#aaa] p-2.5" />
    {error && <p role="alert" className="text-sm">{error}</p>}
    <button type="button" disabled={busy} onClick={save} className="bg-stone-900 text-white font-semibold">{busy ? 'Saving…' : 'Mark reviewed'}</button>
  </article>
}
