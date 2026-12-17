import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CHECK_SECONDS, BENCHMARK, passageWords, scoreTaps, toggleMiss, describeScore, trend } from '../../lib/fluency'

// Parent page: a one-minute oral reading fluency check (SECOND_GRADE_PLAN.md
// 7.4). Pick a child and a Reading passage; the child reads aloud from this
// screen while the parent taps each missed word (tap again to undo), then the
// last word read. Saves words correct per minute and accuracy through
// save_fluency_check() (scripts/setup_engagement.sql) and shows past checks.
// The app never reads the passage aloud. `client` is the Supabase client.
const defaultFetchJson = url => fetch(url).then(res => (res.ok ? res.json() : null))
const when = day => {
  const d = new Date(`${day}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

async function loadPassages(client) {
  try {
    const { data: course } = await client.from('courses').select('id,slug').eq('slug', 'reading-2').maybeSingle()
    if (!course?.id) return []
    const { data } = await client.from('lessons').select('id,lesson_number,title,content_url').eq('course_id', course.id).order('lesson_number')
    return (data || []).filter(l => l.content_url).sort((a, b) => a.lesson_number - b.lesson_number)
  } catch { return [] }
}

export default function FluencyCheck({ client, profiles, fetchJson = defaultFetchJson }) {
  const [childId, setChildId] = useState(profiles[0]?.id || '')
  const [passages, setPassages] = useState(null)
  const [lessonId, setLessonId] = useState('')
  const [history, setHistory] = useState({ for: null, rows: [], missing: false })
  const [running, setRunning] = useState(null) // { lesson, content }
  const [error, setError] = useState(null)
  const child = profiles.find(p => p.id === childId) || profiles[0]

  useEffect(() => {
    let stale = false
    loadPassages(client).then(list => { if (!stale) { setPassages(list); setLessonId(id => id || list[0]?.id || '') } })
    return () => { stale = true }
  }, [client])

  const shownId = child?.id
  const loadHistory = useCallback(async () => {
    if (!shownId) return
    try {
      const { data, error } = await client.rpc('fluency_checks_for', { p_profile_id: shownId })
      setHistory({ for: shownId, rows: error ? [] : Array.isArray(data) ? data : [], missing: Boolean(error) })
    } catch { setHistory({ for: shownId, rows: [], missing: true }) }
  }, [client, shownId])
  useEffect(() => { void Promise.resolve().then(loadHistory) }, [loadHistory])

  const start = async () => {
    setError(null)
    const lesson = passages.find(p => p.id === lessonId)
    const content = lesson && await fetchJson(lesson.content_url).catch(() => null)
    if (!content?.passage?.length) { setError('Could not open that passage.'); return }
    setRunning({ lesson, content })
  }

  if (!profiles.length) return null
  const rows = history.for === child?.id ? history.rows : []
  return <section className="grid gap-3" aria-labelledby="fluency-heading" data-testid="fluency-check">
    <h2 id="fluency-heading" className="text-[22px] font-semibold">Reading fluency check</h2>
    <p>Once every week or two: your child reads a Reading passage aloud for one minute while you tap the words they miss. A common end-of-second-grade benchmark is about {BENCHMARK.low} to {BENCHMARK.high} words correct per minute.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Child
        <select value={child?.id} onChange={e => setChildId(e.target.value)} className="w-full p-2.5 border border-[#aaa] rounded-lg bg-white">
          {profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Passage
        <select value={lessonId} onChange={e => setLessonId(e.target.value)} disabled={!passages?.length} className="w-full p-2.5 border border-[#aaa] rounded-lg bg-white">
          {passages == null ? <option>Loading…</option> : passages.length === 0 ? <option>No Reading passages yet</option>
            : passages.map(p => <option key={p.id} value={p.id}>{p.lesson_number}. {p.title}</option>)}
        </select>
      </label>
    </div>
    <p className="text-sm text-stone-600">Tip: pick a passage {child?.name || 'your child'} has not read yet, so the check measures reading, not memory.</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={!passages?.length || !lessonId} onClick={start} className="bg-stone-900 text-white font-semibold">Start a fluency check</button>
    {history.missing && <p className="text-sm text-stone-600">Checks can be saved once <code>scripts/setup_engagement.sql</code> has been run.</p>}
    {rows.length > 0 && <History rows={rows} name={child?.name} />}
    {running && <RunScreen lesson={running.lesson} content={running.content} child={child} client={client} canSave={!history.missing}
      onClose={saved => { setRunning(null); if (saved) void loadHistory() }} />}
  </section>
}

function History({ rows, name }) {
  const points = trend(rows)
  return <div className="grid gap-2" data-testid="fluency-history">
    <h3 className="font-semibold">{name}’s checks</h3>
    {points.length > 1 && <TrendChart points={points} />}
    <table className="w-full text-sm">
      <thead><tr className="text-left text-stone-500"><th className="py-1 font-semibold">Day</th><th className="font-semibold">Passage</th><th className="text-right font-semibold">WCPM</th><th className="text-right font-semibold pl-2">Accuracy</th></tr></thead>
      <tbody>{rows.slice(0, 10).map(r => <tr key={r.id} className="border-t border-stone-200">
        <td className="py-1.5 pr-2 whitespace-nowrap">{when(r.school_day)}</td><td className="pr-2">{r.passage_title || 'Passage'}</td>
        <td className="text-right font-semibold">{r.wcpm}</td><td className="text-right">{r.accuracy}%</td>
      </tr>)}</tbody>
    </table>
  </div>
}

// One series: words correct per minute over time, with the benchmark band.
function TrendChart({ points }) {
  const W = 320, H = 120, L = 30, R = 8, T = 8, B = 20
  const max = Math.max(BENCHMARK.high + 20, ...points.map(p => p.wcpm))
  const x = i => L + (points.length === 1 ? 0 : i * (W - L - R) / (points.length - 1))
  const y = v => T + (H - T - B) * (1 - v / max)
  const ticks = [0, 50, 100, 150, 200].filter(t => t <= max)
  return <figure className="m-0">
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Words correct per minute: ${points.map(p => p.wcpm).join(', ')}`}>
      <rect x={L} y={y(BENCHMARK.high)} width={W - L - R} height={y(BENCHMARK.low) - y(BENCHMARK.high)} fill="#e7f5ec" />
      <text x={L + 4} y={y(BENCHMARK.high) - 3} fontSize="9" fill="#57595f">end-of-year benchmark</text>
      {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#ececee" /><text x={L - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#57595f">{t}</text></g>)}
      <polyline fill="none" stroke="#3b6fd4" strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => `${x(i)},${y(p.wcpm)}`).join(' ')} />
      {points.map((p, i) => <g key={p.id || i}>
        <circle cx={x(i)} cy={y(p.wcpm)} r="4.5" fill="#3b6fd4" stroke="#ffffff" strokeWidth="2" />
        <circle cx={x(i)} cy={y(p.wcpm)} r="12" fill="transparent"><title>{`${when(p.school_day)}: ${p.wcpm} words correct per minute, ${p.accuracy}% accurate`}</title></circle>
      </g>)}
      <text x={x(points.length - 1)} y={y(points.at(-1).wcpm) - 9} textAnchor="end" fontSize="10" fontWeight="700" fill="#222326">{points.at(-1).wcpm}</text>
      <text x={L} y={H - 5} fontSize="9" fill="#57595f">{when(points[0].school_day)}</text>
      <text x={W - R} y={H - 5} textAnchor="end" fontSize="9" fill="#57595f">{when(points.at(-1).school_day)}</text>
    </svg>
    <figcaption className="text-xs text-stone-500">Words correct per minute; the green band is {BENCHMARK.low} to {BENCHMARK.high}.</figcaption>
  </figure>
}

// Full screen, outside the parent panel so its big word buttons keep their own look.
function RunScreen({ lesson, content, child, client, canSave, onClose }) {
  const words = useRef(passageWords(content.passage)).current
  const [phase, setPhase] = useState('ready') // ready | reading | last | result
  const [misses, setMisses] = useState(() => new Set())
  const [last, setLast] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [seconds, setSeconds] = useState(CHECK_SECONDS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const startedAt = useRef(0)

  useEffect(() => {
    if (phase !== 'reading') return
    const timer = setInterval(() => {
      const secs = (Date.now() - startedAt.current) / 1000
      if (secs >= CHECK_SECONDS) { setElapsed(CHECK_SECONDS); setSeconds(CHECK_SECONDS); setPhase('last') }
      else setElapsed(secs)
    }, 200)
    return () => clearInterval(timer)
  }, [phase])
  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  const begin = () => { startedAt.current = Date.now(); setElapsed(0); setPhase('reading') }
  const finishedEarly = () => { setSeconds(Math.max(1, Math.round((Date.now() - startedAt.current) / 1000))); setLast(words.length - 1); setPhase('result') }
  const tapWord = i => {
    if (phase === 'reading') setMisses(m => toggleMiss(m, i))
    else if (phase === 'last' || phase === 'result') { setLast(i); setPhase('result') }
  }
  const score = phase === 'result' ? scoreTaps({ words, misses, last, seconds }) : null
  const save = async () => {
    setSaving(true); setError(null)
    try {
      const { error } = await client.rpc('save_fluency_check', {
        p_profile_id: child.id, p_lesson_id: lesson.id, p_passage_ref: lesson.content_url, p_title: content.title || lesson.title,
        p_words_read: score.wordsRead, p_errors: score.errors, p_seconds: score.seconds,
      })
      if (error) throw error
      onClose(true)
    } catch { setError('Could not save this check. Try again.'); setSaving(false) }
  }
  const remaining = Math.max(0, Math.ceil(CHECK_SECONDS - elapsed))
  const byParagraph = content.passage.map((_, p) => words.filter(w => w.paragraph === p))

  return createPortal(<div className="fixed inset-0 z-50 bg-white flex flex-col" role="dialog" aria-modal="true" aria-label="Fluency check" data-testid="fluency-run">
    <header className="flex items-center gap-3 border-b border-stone-200 px-4 py-2.5 bg-stone-50">
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Fluency check · {child.name}</p>
        <p className="font-semibold truncate">{content.title || lesson.title}</p>
      </div>
      <p className={`text-3xl font-black tabular-nums ${phase === 'reading' && remaining <= 10 ? 'text-amber-600' : 'text-stone-900'}`} data-testid="fluency-timer" aria-live="off">
        0:{String(phase === 'ready' ? CHECK_SECONDS : remaining).padStart(2, '0')}
      </p>
      <p className="text-sm font-semibold text-stone-600 w-16 text-right" data-testid="fluency-misses">{misses.size} missed</p>
      <button type="button" onClick={() => onClose(false)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-semibold">Cancel</button>
    </header>
    <div className={`px-4 py-2 text-[15px] font-semibold ${phase === 'last' ? 'bg-amber-100 text-amber-900' : 'bg-sky-50 text-sky-900'}`} role="status">
      {phase === 'ready' && `Ask ${child.name} to read aloud from the top when you start. Tap a word they miss or skip; tap it again to undo.`}
      {phase === 'reading' && 'Listening… tap each missed word. Self-corrections are not misses.'}
      {phase === 'last' && `Time! Tap the last word ${child.name} read.`}
      {phase === 'result' && 'Tap a different word to change the last word read.'}
    </div>
    <div className="flex-1 overflow-y-auto px-4 py-4">
      <div className={`mx-auto max-w-[760px] grid gap-4 ${phase === 'ready' ? 'blur-md select-none pointer-events-none' : ''}`} aria-hidden={phase === 'ready'}>
        {byParagraph.map((list, p) => <p key={p} className="text-[24px] sm:text-[28px] leading-[1.9]">
          {list.map(w => {
            const missed = misses.has(w.i)
            const after = last != null && w.i > last
            return <span key={w.i}><button type="button" onClick={() => tapWord(w.i)} data-word={w.i}
              aria-pressed={phase === 'reading' ? missed : undefined}
              className={`rounded-md px-1 -mx-0.5 ${missed ? 'bg-rose-100 text-rose-800 line-through decoration-2' : ''} ${w.i === last ? 'ring-4 ring-amber-400 bg-amber-50' : ''} ${after ? 'text-stone-300' : ''}`}>{w.text}</button>{' '}</span>
          })}
        </p>)}
      </div>
    </div>
    <footer className="border-t border-stone-200 px-4 py-3 bg-stone-50">
      {phase === 'ready' && <button type="button" onClick={begin} className="w-full min-h-[60px] rounded-xl bg-emerald-600 text-white text-xl font-bold">Start the minute</button>}
      {phase === 'reading' && <button type="button" onClick={finishedEarly} className="w-full min-h-[52px] rounded-xl border-2 border-stone-400 text-lg font-semibold">Finished the whole passage early</button>}
      {phase === 'last' && <p className="text-center font-semibold text-stone-600">Tap the last word read above.</p>}
      {phase === 'result' && score && <div className="mx-auto max-w-[760px] grid gap-2" data-testid="fluency-result">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-1">
          <p><span className="text-4xl font-black" data-testid="fluency-wcpm">{score.wcpm}</span> <span className="font-semibold text-stone-600">words correct per minute</span></p>
          <p><span className="text-2xl font-bold">{score.accuracy}%</span> <span className="text-stone-600">accuracy</span></p>
          <p className="text-stone-600">{score.wordsRead} words read, {score.errors} missed, {score.seconds} seconds</p>
        </div>
        <p className="text-sm text-stone-600">{describeScore(score)} Benchmark: about {BENCHMARK.low} to {BENCHMARK.high} by the end of second grade.</p>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={saving || !canSave} onClick={save} className="flex-1 min-h-[52px] rounded-xl bg-stone-900 text-white text-lg font-bold">{saving ? 'Saving…' : 'Save this check'}</button>
          <button type="button" onClick={() => onClose(false)} className="min-h-[52px] px-4 rounded-xl border-2 border-stone-300 font-semibold">Discard</button>
        </div>
      </div>}
    </footer>
  </div>, document.body)
}
