import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { currentWeekStart, shiftWeek, weekLabel, canGoForward, centsText } from '../../../lib/report'
import { summaryText, itemsText, minutesText, readingLines, possessive } from '../../../lib/weeklySummary'
import { useLoad } from '../report/reportApi'
import { LoadState } from '../report/Common'
import PhotoImage from '../photos/PhotoImage'
import PracticeIdeas from '../PracticeIdeas'
import { loadSummary } from './summaryApi'
import './summary.css'

const MARKS = { done: ['✓', 'plan done'], partial: ['•', 'part done'], open: ['…', 'still going'], missed: ['○', 'nothing done'], off: ['–', 'day off'], none: ['', 'no plan yet'] }
// Where "Waiting on you" links go: the headings of the parent page sections.
const LINKS = { review: '#review-heading', checkups: '#checkups-heading', fluency: '#fluency-heading' }
// Print page: how much of each list fits on one page.
const PRINT_LIMITS = { items: 5, help: 3, work: 3 }

// Parent page section: one page about a child's week. `client` is the Supabase
// client; `profiles` are the children on a daily plan. Mount only while
// parent controls are unlocked. `links` (optional) overrides where the
// waiting list goes: { review, checkups, fluency } hrefs.
export default function WeeklySummary({ client, profiles, links }) {
  const [childId, setChildId] = useState(null)
  const [start, setStart] = useState(() => currentWeekStart())
  const child = profiles?.find(p => p.id === childId) || profiles?.[0]
  const load = useLoad(async () => (child ? loadSummary(client, child, start) : { data: null }), `${child?.id}:${start}`)
  const print = usePrintPage()
  if (!child) return null
  return <section className="weekly-summary" aria-labelledby="summary-heading" data-testid="weekly-summary">
    <div className="ws-top">
      <h2 id="summary-heading">{possessive(child.name)} week</h2>
      {profiles.length > 1 && <div className="ws-children" role="group" aria-label="Whose summary">
        {profiles.map(p => <button key={p.id} type="button" className="ws-pill" aria-pressed={p.id === child.id} onClick={() => setChildId(p.id)}>{p.name}</button>)}
      </div>}
    </div>
    <div className="ws-weeknav">
      <button type="button" className="ws-btn" onClick={() => setStart(shiftWeek(start, -1))} aria-label="Previous week">‹ Prev</button>
      <h3 className="ws-weektitle">{weekLabel(start)}</h3>
      <button type="button" className="ws-btn" disabled={!canGoForward(start)} onClick={() => setStart(shiftWeek(start, 1))} aria-label="Next week">Next ›</button>
    </div>
    <LoadState load={load}>{summary => <>
      <p className="ws-headline" data-testid="summary-headline">{summary.headline}</p>
      <ShareBar key={`${child.id}:${start}`} summary={summary} onPrint={print.run} />
      <PracticeIdeas items={summary.practice} />
      <div className="ws-grid"><SummarySections client={client} summary={summary} links={{ ...LINKS, ...links }} /></div>
      {print.on && createPortal(<PrintPage client={client} summary={summary} />, document.body)}
    </>}</LoadState>
  </section>
}

// Copy as text, share sheet where the device has one, print.
function ShareBar({ summary, onPrint }) {
  const [note, setNote] = useState(null)
  const [text, setText] = useState(null) // shown to copy by hand when the clipboard is blocked
  const title = `${possessive(summary.name)} week, ${summary.week}`
  const copy = async () => {
    const plain = summaryText(summary)
    try { await navigator.clipboard.writeText(plain); setText(null); setNote('Copied. Paste it into a message.') } catch { setText(plain); setNote('Select the text below and copy it.') }
  }
  const share = async () => {
    try { await navigator.share({ title, text: summaryText(summary) }) } catch (error) { if (error?.name !== 'AbortError') await copy() }
  }
  return <div className="ws-share">
    <div className="ws-actions">
      {typeof navigator.share === 'function' && <button type="button" className="ws-btn is-primary" onClick={share}>Share</button>}
      <button type="button" className="ws-btn" onClick={copy}>Copy as text</button>
      <button type="button" className="ws-btn" onClick={onPrint}>Print</button>
    </div>
    <p role="status" className="ws-muted">{note}</p>
    {text && <textarea readOnly rows={8} aria-label="Summary as text" value={text} onFocus={e => e.target.select()} />}
  </div>
}

function Block({ title, id, wide, children }) {
  return <section className={`ws-block${wide ? ' is-wide' : ''}`} data-testid={id}><h4>{title}</h4>{children}</section>
}

// The sections, shared by the screen and the printed page. `limits` caps the
// long lists on paper; links are left out there.
function SummarySections({ client, summary: s, links = null, limits = null }) {
  const g = s.glance
  const cut = (items, n) => (limits ? items.slice(0, n) : items)
  const rest = (items, n) => (limits && items.length > n ? <li className="ws-muted">and {items.length - n} more in the app</li> : null)
  const tiles = [
    ['Days done', `${s.days.done} of ${s.days.school}`, s.days.off ? `${s.days.off} off` : null],
    ['Steps done', `${g.completed} of ${g.planned}`, [g.extra && `${g.extra} extra`, g.skipped && `${g.skipped} skipped`].filter(Boolean).join(', ') || null],
    ...(g.minutes ? [['App time', minutesText(g.minutes), 'estimate']] : []),
    ['Streak', `${g.streak} ${g.streak === 1 ? 'day' : 'days'}`, null],
    ['Earned', centsText(g.cents), null],
  ]
  const reading = readingLines(s.reading)
  const tid = id => (limits ? undefined : id)
  return <>
    {(g.planned > 0 || g.extra > 0) && <Block title="The week at a glance" id={tid('summary-glance')} wide>
      <dl className="ws-tiles">{tiles.map(([label, value, sub]) => <div key={label}><dt>{label}</dt><dd>{value}{sub && <small> {sub}</small>}</dd></div>)}</dl>
      <ul className="ws-days" aria-label="Days">{s.dayMarks.map(d => <li key={d.label} className={`is-${d.status}`}><b>{d.label}</b> <span aria-hidden="true">{MARKS[d.status][0]}</span> <small>{MARKS[d.status][1]}</small></li>)}</ul>
    </Block>}

    {s.subjects.length > 0 && <Block title="By subject" id={tid('summary-subjects')} wide>
      <table className="ws-table"><thead><tr><th scope="col">Subject</th><th scope="col">What was done</th><th scope="col">Right first try</th></tr></thead>
        <tbody>{s.subjects.map(l => <tr key={l.subject}><th scope="row">{l.name}</th><td>{itemsText(l.items, limits?.items)}</td><td className="ws-num">{l.accuracy == null ? '' : `${l.accuracy}%`}</td></tr>)}</tbody>
      </table>
    </Block>}

    {(reading.length > 0 || !s.empty) && <Block title="Reading" id={tid('summary-reading')}>
      {reading.length ? <ul className="ws-list">{reading.map(line => <li key={line}>{line}</li>)}</ul> : <p className="ws-muted">No passages, books or fluency checks this week.</p>}
    </Block>}

    {s.skillsKnown && !s.empty && <Block title="Newly mastered" id={tid('summary-mastered')}>
      {s.mastered.length ? <ul className="ws-chips">{s.mastered.map(n => <li key={n}>{n}</li>)}</ul> : <p className="ws-muted">Nothing new this week. A skill needs good results on three school days.</p>}
      {s.slipped.length > 0 && <p className="ws-slipped"><b>Slipped back:</b> {s.slipped.join(', ')}. The plan brings {s.slipped.length === 1 ? 'it' : 'them'} back for practice.</p>}
    </Block>}

    {s.skillsKnown && !s.empty && <Block title="Where to help" id={tid('summary-help')} wide>
      {s.help.length ? <ul className="ws-list">{cut(s.help, limits?.help).map(h => <li key={h.id}><b>{h.name}</b> <span className="ws-muted">{h.correct} of {h.attempts} first try in two weeks</span><br />Five minutes, no screen: {h.activity}</li>)}{rest(s.help, limits?.help)}</ul>
        : <p className="ws-muted">Nothing is stuck right now.</p>}
    </Block>}

    {s.work.length > 0 && <Block title={`${possessive(s.name)} work`} id={tid('summary-work')}>
      <ul className="ws-list">{cut(s.work, limits?.work).map(w => <li key={w.key} className={w.photos.length ? 'has-photo' : undefined}>
        {w.photos.length > 0 && <span className="ws-thumb"><PhotoImage client={client} photo={w.photos[0]} thumb tight alt={`Picture of ${w.title}`} maxHeight={limits ? '46px' : '84px'} /></span>}
        <b>{w.title || w.kind}</b> <span className="ws-muted">{w.kind}{w.paper && !w.photos.length ? ', on paper' : ''}</span>
        {w.excerpt && <><br /><q>{w.excerpt}</q></>}
        {w.reviewed ? (w.sticker || w.note) && <><br />{w.sticker} {w.note && <>Your note: {w.note}</>}</> : links && <><br /><Go to={links.review}>Look at it and leave a sticker</Go></>}
      </li>)}{rest(s.work, limits?.work)}</ul>
    </Block>}

    {s.waiting.length > 0 && <Block title="Waiting on you" id={tid('summary-waiting')}>
      <ul className="ws-list">{s.waiting.map(w => <li key={w.id}>{links ? <Go to={links[w.id]}>{w.text}</Go> : w.text}</li>)}</ul>
    </Block>}

    {s.ask.length > 0 && <Block title={`A question to ask ${s.name}`} id={tid('summary-ask')}>
      <ul className="ws-list">{s.ask.map(q => <li key={q.text}>{q.text}{q.answer && <span className="ws-muted"> (Answer: {q.answer})</span>}</li>)}</ul>
    </Block>}

    {s.next && <Block title={s.next.partial ? 'Still to come this week' : 'Next week'} id={tid('summary-next')} wide>
      <p className="ws-muted">A preview, if every step gets done. It can change.</p>
      <div className="ws-next">{s.next.days.map(d => <div key={d.day}><b>{d.label} <small>{d.date}</small></b>
        <ul>{d.steps.map((p, i) => <li key={i}><span>{p.courseTitle}</span> {p.title}</li>)}</ul></div>)}</div>
      {s.next.everyDay.length > 0 && <p className="ws-everyday"><b>Every day:</b> {s.next.everyDay.join(', ')}</p>}
    </Block>}
  </>
}

// ---- Printing ----
// The printed page is its own copy, put straight under <body> only while
// printing, so it prints alone wherever the summary sits on the parent page.
// Cmd+P (beforeprint) does the same, unless the Reports section, which prints
// itself, is on the page too; then the Print button here still works.
function usePrintPage() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const before = () => { if (!document.querySelector('.parent-report')) flushSync(() => setOn(true)) }
    const after = () => setOn(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after) }
  }, [])
  const run = () => { flushSync(() => setOn(true)); window.print() }
  return { on, run }
}

// CSS px that fit on US Letter with 14 mm margins (a little to spare).
const PAGE_WIDTH = 706, PAGE_HEIGHT = 940
function PrintPage({ client, summary }) {
  const ref = useRef(null)
  // A very full week is scaled down, still full width, to stay on one page.
  // Measured on the parent: browsers differ on the size of a zoomed element.
  useLayoutEffect(() => {
    const el = ref.current
    for (let z = 95; z >= 60 && el.parentElement.getBoundingClientRect().height > PAGE_HEIGHT; z -= 5) Object.assign(el.style, { zoom: `${z}%`, width: `${Math.floor(PAGE_WIDTH * 100 / z)}px` })
  }, [summary])
  return <div className="ws-print" data-testid="summary-print" aria-hidden="true"><div ref={ref} className="ws-print-page">
    <h1>{possessive(summary.name)} week, {summary.week}</h1>
    <p className="ws-headline">{summary.headline}</p>
    <div className="ws-grid"><SummarySections client={client} summary={summary} limits={PRINT_LIMITS} /></div>
    <p className="ws-foot">Printed from Home Scholar</p>
  </div></div>
}

// In-app paths go through the router (a page load would lock parent controls
// again); anything else is a plain link.
function Go({ to, children }) {
  return to?.startsWith('/') ? <Link to={to}>{children}</Link> : <a href={to}>{children}</a>
}
