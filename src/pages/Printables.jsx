// Parent-only printables (SECOND_GRADE_PLAN.md 3 and 7.6): worksheets, fact
// sheets, spelling, handwriting, reading and the weekly plan, as clean US
// Letter pages. Settings live in the URL and every generated sheet carries a
// sheet number (its seed), so the same sheet can be printed again.
// A lazy section of the parent page (family/shell/ParentShell.jsx), which
// holds the parent lock and the page around it.
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { useFamily } from '../hooks/useFamily'
import { useQuery } from '../hooks/useQuery'
import { loadSkillMap } from '../lib/skillMap'
import { chicagoDate } from '../lib/skills'
import { currentWeekStart, weekStart } from '../lib/report'
import { isPlanned } from '../lib/courseAccess'
import { DEFAULT_PLAN, fromTemplateRows } from '../lib/dailyPlan'
import { SKILLS, IMPLEMENTED, skillLabel } from '../lib/mathgen/index.js'
import { MIN_LEVEL, MAX_LEVEL } from '../lib/mathgen/item.js'
import { MIN_PROBLEMS, MAX_PROBLEMS } from '../lib/printables/math.js'
import { FACT_SETS, TABLES, usesTables } from '../lib/printables/facts.js'
import { spellingWeek, spellingLessons, lessonFile, SPELLING_WEEKS, READING_PASSAGES } from '../lib/printables/literacy.js'
import { personalEntries, COURSE_NAMES, planWeek } from '../lib/printables/plan.js'
import { newSeed, parseSeed } from '../lib/printables/pages.js'
import { MathSheet, FactSheet, FactGridSheet } from '../components/print/MathSheets'
import { SpellingSheet, HandwritingSheet } from '../components/print/WordSheets'
import { ReadingLogSheet, BookReportSheet, PassageSheet, PlanSheet } from '../components/print/ReadingSheets'
import '../components/print/print.css'

const SHEETS = [
  { id: 'math', label: 'Math worksheet' },
  { id: 'personal', label: 'Personalized math' },
  { id: 'facts', label: 'Fact sheet' },
  { id: 'grid', label: 'Fact grid' },
  { id: 'spelling', label: 'Spelling' },
  { id: 'handwriting', label: 'Handwriting' },
  { id: 'passage', label: 'Reading passage' },
  { id: 'log', label: 'Reading log' },
  { id: 'report', label: 'Book report' },
  { id: 'plan', label: 'Weekly plan' },
]

const int = (value, min, max, fallback) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) && value !== null && value !== '' ? Math.min(max, Math.max(min, n)) : fallback
}

async function fetchJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('not found')
  return response.json()
}

function useSpellingWeek(week, enabled) {
  const load = useCallback(async () => {
    if (!enabled) return null
    for (const number of spellingLessons(week)) {
      const list = spellingWeek(await fetchJson(lessonFile('word-work-2', number)).catch(() => null))
      if (list) return list
    }
    throw new Error('no words')
  }, [week, enabled])
  return useQuery(`print-spelling/${week}/${enabled}`, load)
}

function usePassage(number, enabled) {
  const load = useCallback(() => (enabled ? fetchJson(lessonFile('reading-2', number)) : null), [number, enabled])
  return useQuery(`print-passage/${number}/${enabled}`, load)
}

// The server includes the assigned default when the family uses it.
// A missing response must never create work in a child's name.
function usePlan(childId, enabled) {
  const load = useCallback(async () => {
    if (!enabled || !childId) return null
    const [template, courses] = await Promise.all([
      supabase.rpc('plan_template', { p_profile_id: childId }),
      supabase.from('courses').select('slug,title').then(r => r.data || [], () => []),
    ])
    if (template.error || !Array.isArray(template.data)) throw new Error('Plan unavailable')
    const names = { ...COURSE_NAMES }
    for (const c of courses) if (c?.slug && c.title && !COURSE_NAMES[c.slug]) names[c.slug] = c.title
    return planWeek(fromTemplateRows(template.data), names)
  }, [childId, enabled])
  return useQuery(`print-plan/${childId}/${enabled}`, load)
}

// Personalized: math skills being learned, practiced or due for review.
// Fails soft: unreadable progress says so instead of guessing.
function usePersonal(childId, enabled) {
  const load = useCallback(async () => {
    if (!enabled || !childId) return null
    const map = await loadSkillMap()
    const { data, error } = await supabase.rpc('skill_progress_for', { p_profile_id: childId }).then(r => r, () => ({ error: true }))
    if (error || !Array.isArray(data)) return { entries: [], unread: true }
    const progress = {}
    for (const row of data) progress[row.skill_id] = { ...row, next_review: row.next_review ? String(row.next_review).slice(0, 10) : null }
    return { entries: personalEntries(map, progress, chicagoDate()), unread: false }
  }, [childId, enabled])
  return useQuery(`print-personal/${childId}/${enabled}`, load)
}

export default function Printables() {
  const { profiles, isFamily } = useFamily()
  const children = profiles.filter(p => p.role === 'child')
  const [params, setParams] = useSearchParams()
  const [fallbackSeed] = useState(() => newSeed())
  const sheet = SHEETS.some(s => s.id === params.get('sheet')) ? params.get('sheet') : 'math'
  const get = key => params.get(key)
  const set = changes => setParams(prev => {
    const next = new URLSearchParams(prev)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === '') next.delete(key)
      else next.set(key, String(value))
    }
    return next
  }, { replace: true })
  const seed = parseSeed(get('seed')) ?? fallbackSeed
  const level = int(get('level'), MIN_LEVEL, MAX_LEVEL, 2)
  const count = int(get('n'), MIN_PROBLEMS, MAX_PROBLEMS, 12)
  const skills = (get('skills') || 'add2.regroup').split(',').filter(id => SKILLS[id])
  const week = int(get('week'), 1, SPELLING_WEEKS, 1)
  const passage = int(get('passage'), 1, READING_PASSAGES, 1)
  const weekly = sheet === 'plan'
  const sample = weekly && get('sample') === '1'
  const requested = children.find(c => c.id === get('child'))
  const child = weekly && get('child') ? requested
    : requested || (weekly && children.find(c => isPlanned(c, isFamily))) || children[0]
  const childId = child?.id || null
  const hwSource = ['letters', 'words', 'sentence', 'blank'].includes(get('source')) ? get('source') : 'letters'
  const factSet = FACT_SETS[get('set')] ? get('set') : 'add20'
  const tables = (get('tables') || '2,5,10').split(',').map(Number).filter(t => TABLES.includes(t))
  const start = /^\d{4}-\d{2}-\d{2}$/.test(get('start') || '') ? weekStart(get('start')) : currentWeekStart()

  const spelling = useSpellingWeek(week, sheet === 'spelling' || (sheet === 'handwriting' && hwSource === 'words'))
  const reading = usePassage(passage, sheet === 'passage')
  const plan = usePlan(childId, weekly && !sample && isPlanned(child, isFamily))
  const personal = usePersonal(childId, sheet === 'personal')

  const seedControls = <div className="pc-row">
    <label>Sheet number <input type="number" min="1" max="999999" value={seed} onChange={e => set({ seed: e.target.value })} /></label>
    <button type="button" onClick={() => set({ seed: newSeed() })}>New problems</button>
    <span className="pc-note">Write down the sheet number to print the same sheet again.</span>
  </div>
  const childPicker = (children.length > 1 || (!child && children.length > 0)) && <label>Child <select value={childId || ''} onChange={e => set({ child: e.target.value })}>
    {!child && <option value="" disabled>Select a child</option>}
    {children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
  </select></label>

  let controls = null, body = null
  if (sheet === 'math') {
    const toggle = id => set({ skills: (skills.includes(id) ? skills.filter(s => s !== id) : [...skills, id]).join(',') || null })
    controls = <>
      <fieldset><legend>Skills (pick one or more)</legend><div className="pc-skills">
        {IMPLEMENTED.map(id => <label key={id}><input type="checkbox" checked={skills.includes(id)} onChange={() => toggle(id)} />{skillLabel(id)}</label>)}
      </div></fieldset>
      <div className="pc-row">
        <label>Level <select value={level} onChange={e => set({ level: e.target.value })}>{[1, 2, 3, 4].map(l => <option key={l} value={l}>{l}{l === 1 ? ' (easiest)' : l === 4 ? ' (hardest)' : ''}</option>)}</select></label>
        <label>Problems <input type="number" min={MIN_PROBLEMS} max={MAX_PROBLEMS} value={count} onChange={e => set({ n: e.target.value })} /></label>
      </div>
      {seedControls}
    </>
    body = <MathSheet entries={skills.map(skill => ({ skill, level }))} count={count} seed={seed} />
  } else if (sheet === 'personal') {
    controls = <>
      <p className="pc-note">Math skills the app says {child?.name || 'your child'} is learning, practicing or due to review, at a matching level.</p>
      <div className="pc-row">{childPicker}<label>Problems <input type="number" min={MIN_PROBLEMS} max={MAX_PROBLEMS} value={count} onChange={e => set({ n: e.target.value })} /></label></div>
      {seedControls}
    </>
    if (!child) body = <p className="pc-note">Add a child on the parent page first.</p>
    else if (personal.loading) body = <p role="status">Reading {child.name}’s skills…</p>
    else if (personal.error || personal.data?.unread) body = <p role="alert">{child.name}’s skill progress could not be read, so there is nothing to personalize. Use the Math worksheet instead.</p>
    else if (!personal.data?.entries.length) body = <p role="status">No math skills are being practiced or due for review yet. Use the Math worksheet instead.</p>
    else {
      const entries = personal.data.entries
      controls = <>{controls}<p className="pc-note">This sheet: {entries.map(e => `${skillLabel(e.skill)} (level ${e.level}, ${e.reason})`).join('; ')}.</p></>
      body = <MathSheet entries={entries} count={count} seed={seed} title={`${child.name}’s practice`} />
    }
  } else if (sheet === 'facts') {
    const layout = get('layout') === 'mad' ? 'mad' : 'vertical'
    controls = <>
      <div className="pc-row">
        <label>Facts <select value={factSet} onChange={e => set({ set: e.target.value })}>{Object.entries(FACT_SETS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}</select></label>
        <label>Layout <select value={layout} onChange={e => set({ layout: e.target.value })}><option value="vertical">Up and down (30 a page)</option><option value="mad">Mad minute (60 on one page)</option></select></label>
        {layout !== 'mad' && <label>How many <input type="number" min="10" max="90" value={int(get('n'), 10, 90, 30)} onChange={e => set({ n: e.target.value })} /></label>}
      </div>
      {usesTables(factSet) && <fieldset><legend>Tables</legend>{TABLES.map(t => <label key={t}><input type="checkbox" checked={tables.includes(t)}
        onChange={() => set({ tables: (tables.includes(t) ? tables.filter(x => x !== t) : [...tables, t].sort((a, b) => a - b)).join(',') || null })} />{t}</label>)}</fieldset>}
      {seedControls}
    </>
    body = <FactSheet set={factSet} tables={tables} count={int(get('n'), 10, 90, 30)} layout={layout} seed={seed} />
  } else if (sheet === 'grid') {
    const kind = get('kind') === 'multiplication' ? 'multiplication' : 'addition'
    const fill = ['blank', 'some', 'full'].includes(get('fill')) ? get('fill') : 'blank'
    controls = <>
      <div className="pc-row">
        <label>Grid <select value={kind} onChange={e => set({ kind: e.target.value })}><option value="addition">Addition (0 to 10)</option><option value="multiplication">Times (0 to 10)</option></select></label>
        <label>Fill <select value={fill} onChange={e => set({ fill: e.target.value })}><option value="blank">Blank</option><option value="some">Some squares filled in</option><option value="full">Filled in (a chart)</option></select></label>
      </div>
      {fill === 'some' && seedControls}
    </>
    body = <FactGridSheet kind={kind} fill={fill} seed={seed} />
  } else if (sheet === 'spelling' || sheet === 'handwriting') {
    const weekPicker = <label>Week <select value={week} onChange={e => set({ week: e.target.value })}>{Array.from({ length: SPELLING_WEEKS }, (_, i) => <option key={i + 1} value={i + 1}>Week {i + 1}</option>)}</select></label>
    if (sheet === 'spelling') {
      const layout = ['list', 'lcwc', 'test'].includes(get('layout')) ? get('layout') : 'list'
      controls = <div className="pc-row">{weekPicker}
        <label>Layout <select value={layout} onChange={e => set({ layout: e.target.value })}><option value="list">Word list</option><option value="lcwc">Look, cover, write, check</option><option value="test">Test (with dictation page)</option></select></label>
      </div>
      body = spelling.loading ? <p role="status">Loading the words…</p> : spelling.error || !spelling.data
        ? <p role="alert">Could not load week {week}’s words. <button type="button" onClick={spelling.retry}>Try again</button></p>
        : <SpellingSheet list={spelling.data} layout={layout} />
    } else {
      const text = get('text') ?? (hwSource === 'letters' ? 'Aa Bb Cc Dd Ee Ff' : 'I like to read books about animals.')
      controls = <>
        <div className="pc-row">
          <label>Trace <select value={hwSource} onChange={e => set({ source: e.target.value, text: null })}>
            <option value="letters">Letters</option><option value="words">This week’s spelling words</option><option value="sentence">A sentence I type</option><option value="blank">Blank lined paper</option>
          </select></label>
          {hwSource === 'words' && weekPicker}
          {hwSource === 'blank' && <label>Pages <input type="number" min="1" max="5" value={int(get('pages'), 1, 5, 1)} onChange={e => set({ pages: e.target.value })} /></label>}
        </div>
        {(hwSource === 'letters' || hwSource === 'sentence') && <label style={{ display: 'grid' }}>{hwSource === 'letters' ? 'Letters (one group per row, separated by spaces)' : 'Sentence'}
          <textarea rows="2" maxLength="300" value={text} onChange={e => set({ text: e.target.value })} /></label>}
        <p className="pc-note">Print (manuscript) letters in a plain system font, grey to trace. For cursive, print blank lined paper and copy from a cursive chart: a real school cursive needs a font the app does not ship.</p>
      </>
      body = hwSource === 'words' && (spelling.loading || !spelling.data)
        ? <p role={spelling.loading ? 'status' : 'alert'}>{spelling.loading ? 'Loading the words…' : 'Could not load the words.'}</p>
        : <HandwritingSheet source={hwSource} text={text} words={spelling.data?.words.map(w => w.word) || []} blankPages={int(get('pages'), 1, 5, 1)}
          title={hwSource === 'words' ? `Handwriting: week ${week} spelling words` : hwSource === 'blank' ? 'Handwriting paper' : 'Handwriting practice'} />
    }
  } else if (sheet === 'passage') {
    controls = <div className="pc-row">
      <label>Passage number <input type="number" min="1" max={READING_PASSAGES} value={passage} onChange={e => set({ passage: e.target.value })} /></label>
      <button type="button" disabled={passage <= 1} onClick={() => set({ passage: passage - 1 })}>Previous</button>
      <button type="button" disabled={passage >= READING_PASSAGES} onClick={() => set({ passage: passage + 1 })}>Next</button>
      {reading.data && <span className="pc-note">“{reading.data.title}”</span>}
    </div>
    body = reading.loading ? <p role="status">Loading the passage…</p> : reading.error || !reading.data
      ? <p role="alert">Could not load passage {passage}. <button type="button" onClick={reading.retry}>Try again</button></p>
      : <PassageSheet content={reading.data} number={passage} />
  } else if (sheet === 'log') {
    controls = <label>Week of <input type="date" value={start} onChange={e => set({ start: e.target.value })} /></label>
    body = <ReadingLogSheet start={start} />
  } else if (sheet === 'report') {
    body = <BookReportSheet />
  } else if (weekly) {
    let status
    if (sample) {
      body = <PlanSheet sample rows={planWeek(DEFAULT_PLAN)} />
    } else if (!child) {
      status = <p role="status">{children.length ? 'Choose a child to see their weekly plan.' : 'Add a child to print a weekly plan.'}</p>
    } else if (!isPlanned(child, isFamily)) {
      status = <p role="status">{child.name} chooses lessons freely and has no weekly plan.</p>
    } else if (plan.loading) {
      status = <p role="status">Loading {child.name}’s plan…</p>
    } else if (plan.error || !plan.data?.length) {
      status = <div className="pc-row">
        {plan.error ? <p role="alert">Couldn’t load {child.name}’s weekly plan.</p>
          : <p role="status">There are no weekly activities to print for {child.name}.</p>}
        <button type="button" onClick={plan.retry}>Try again</button>
      </div>
    } else {
      status = <p className="pc-note">From {child.name}’s plan template. Changes to individual days are separate.</p>
      body = <PlanSheet name={child.name} rows={plan.data} />
    }
    controls = <>
      <div className="pc-row">
        {!sample && childPicker}
        <button type="button" onClick={() => set({ sample: sample ? null : 1 })}>
          {sample ? 'Back to weekly plan' : 'Show sample week'}
        </button>
      </div>
      {status}
    </>
  }

  return <div className="print-root">
    <div className="print-controls">
      <div className="pc-row" style={{ justifyContent: 'space-between' }}>
        <h1>Printables</h1>
        <div className="pc-row"><button type="button" className="pc-primary" disabled={weekly && !body} onClick={() => window.print()}>Print</button></div>
      </div>
      <div className="pc-tabs" role="group" aria-label="Kind of sheet">
        {SHEETS.map(s => <button key={s.id} type="button" aria-pressed={sheet === s.id} onClick={() => setParams({ ...(s.id === 'math' ? {} : { sheet: s.id }), ...(get('child') ? { child: get('child') } : {}) }, { replace: true })}>{s.label}</button>)}
      </div>
      {controls}
      <p className="pc-note">Prints on US Letter in black and white. In the print dialog choose 100% scale (or "Actual size"). Answer keys and the grown-up's pages come last.</p>
    </div>
    <div className="print-sheets" data-sheet={sheet}>{body}</div>
  </div>
}
