import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pages } from '../../print/Page'
import { chunk } from '../../../lib/printables/pages'
import { chicagoDate } from '../../../lib/skills'
import { shortDate } from '../../../lib/report'
import { loadWordTaps, summarizeTaps, practiceList, weekRange, SCRIPT } from '../../../lib/wordTaps'
import '../../print/print.css'
import './words.css'

// Parent page: the underlined words a child tapped to hear, this week and most
// often overall, each with its meaning and lesson, and a practice list to
// print. `client` is the Supabase client, `profiles` the child profiles.
const SHOWN = 8
const WORDS_PER_PAGE = 10

export default function WordsHeard({ client, profiles }) {
  const [childId, setChildId] = useState(profiles[0]?.id || '')
  const child = profiles.find(p => p.id === childId) || profiles[0]
  const shownId = child?.id
  const [data, setData] = useState({ for: null })
  const [printing, setPrinting] = useState(false)

  const load = useCallback(async () => {
    if (!shownId) return
    const { from, to } = weekRange()
    const [week, all] = await Promise.all([loadWordTaps(client, shownId, from, to), loadWordTaps(client, shownId)])
    const status = [week.status, all.status].find(s => s !== 'ready') || 'ready'
    setData({ for: shownId, status, from, week: summarizeTaps(week.rows), all: summarizeTaps(all.rows) })
  }, [client, shownId])
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  if (!child) return null
  const status = data.for === shownId ? data.status : 'loading'
  return <section className="grid gap-3 text-left" aria-labelledby="words-heading" data-testid="words-heard">
    <h2 id="words-heading" className="text-[22px] font-semibold">Words {child.name} asked to hear</h2>
    <p>{child.name} reads every lesson without help. Harder words are underlined, and a tap says that one word. These are the words tapped, so you know which ones to practice.</p>
    {profiles.length > 1 && <label className="grid gap-1 text-sm">Child
      <select value={shownId} onChange={e => setChildId(e.target.value)} className="w-full p-2.5 border border-[#aaa] rounded-lg bg-white">
        {profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>}
    {status === 'loading' && <p role="status">Loading…</p>}
    {status === 'missing' && <p className="text-sm text-stone-600" data-testid="words-missing">This list needs the database update (<code>{SCRIPT}</code>). Until then, tapping a word still says it, but the words are not saved.</p>}
    {status === 'error' && <p role="alert">Could not load the words. <button type="button" onClick={load} className="underline">Try again</button></p>}
    {status === 'ready' && (data.all.length === 0
      ? <p className="rounded-xl bg-stone-100 p-4">No words yet. When {child.name} taps an underlined word in a lesson, it shows up here.</p>
      : <>
        <WordList title="This week" sub={`since ${shortDate(data.from)}`} words={data.week} empty="No words tapped this week." testId="words-week" />
        <WordList title="Most often" sub="all lessons so far" words={data.all} testId="words-all" />
        <button type="button" onClick={() => setPrinting(true)} className="min-h-[44px] rounded-lg bg-stone-900 px-4 font-semibold text-white">Print a practice list</button>
      </>)}
    {printing && <PracticeSheet name={child.name} words={practiceList(data.week, data.all)} onClose={() => setPrinting(false)} />}
  </section>
}

function WordList({ title, sub, words, empty, testId }) {
  const [all, setAll] = useState(false)
  const shown = all ? words : words.slice(0, SHOWN)
  return <div className="rounded-xl border border-stone-200 bg-white p-4" data-testid={testId}>
    <h3 className="font-semibold">{title} <span className="text-sm font-normal text-stone-500">{sub}</span></h3>
    {words.length === 0 && <p className="mt-1 text-sm text-stone-600">{empty}</p>}
    <ul className="mt-1 divide-y divide-stone-200">
      {shown.map(w => <li key={w.word} className="flex items-start gap-3 py-2">
        <div className="min-w-0 flex-1">
          <p><strong className="text-lg">{w.word}</strong>{w.meaning && <span className="text-stone-700">: {w.meaning}</span>}</p>
          <p className="text-sm text-stone-500">{lessonLine(w.lessons)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-violet-100 px-2.5 py-1 text-sm font-semibold text-violet-900">{w.taps} {w.taps === 1 ? 'time' : 'times'}</span>
      </li>)}
    </ul>
    {words.length > SHOWN && <button type="button" onClick={() => setAll(a => !a)} className="mt-1 min-h-[44px] text-sm font-semibold underline">{all ? 'Show fewer' : `Show all ${words.length} words`}</button>}
  </div>
}

function lessonLine(lessons) {
  const [first, ...more] = lessons
  if (!first) return ''
  const where = [first.course, first.title].filter(Boolean).join(': ')
  return more.length ? `${where}, and ${more.length} more ${more.length === 1 ? 'lesson' : 'lessons'}` : where
}

// The practice list as US Letter pages over the parent page (the same sheets
// as Printables). Only the pages print.
function PracticeSheet({ name, words, onClose }) {
  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', key) }
  }, [onClose])
  const pages = chunk(words, WORDS_PER_PAGE).map(list => ({
    instructions: 'Read the word. Say what it means. Tick a box each day you can read it with no help.',
    body: <table className="ps-table words-sheet">
      <colgroup><col style={{ width: '2.1in' }} /><col /><col style={{ width: '1.5in' }} /></colgroup>
      <thead><tr><th>Word</th><th>What it means</th><th>I can read it</th></tr></thead>
      <tbody>{list.map(w => <tr key={w.word}><td className="words-sheet-word">{w.word}</td><td>{w.meaning}</td>
        <td className="words-sheet-boxes"><i /><i /><i /></td></tr>)}</tbody>
    </table>,
  }))
  return createPortal(<div className="print-root words-print" role="dialog" aria-modal="true" aria-label="Practice list" data-testid="practice-sheet">
    <div className="print-controls">
      <h1>Words to practice</h1>
      <p className="pc-note">This week&apos;s words first, then the ones {name} asks for most. Print at 100%.</p>
      <div className="pc-row">
        <button type="button" className="pc-primary" onClick={() => window.print()}>Print</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
    <div className="words-pages"><Pages title={`${name}'s words to practice`} footer={shortDate(chicagoDate())} pages={pages} /></div>
  </div>, document.body)
}
