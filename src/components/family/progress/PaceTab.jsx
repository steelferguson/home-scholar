import { useMemo, useState } from 'react'
import { coursePaces, paceText, bySubject, longDate, semesterProblem, semesterStatus, semesterFrom, PACE_LABELS } from '../../../lib/parentProgress'
import { shortDate } from '../../../lib/report'
import { saveSettings } from '../report/reportApi'
import { Bar, Chip } from './parts'

const LOOK = ['late', 'short', 'over'] // statuses worth a parent's attention

// One card per course: done, next, last activity, and an honest estimate of
// when it ends at the plan's pace (lib/planForecast.js walks the plan).
export default function PaceTab({ view, onDates, onOpenLesson }) {
  const { courses, slots, semester, today, map, readingStart, todaySteps, child, skillName } = view
  const paces = useMemo(() => coursePaces({ courses, slots, semester, today, map, readingStart, todaySteps }), [courses, slots, semester, today, map, readingStart, todaySteps])
  if (!paces.length) return <p className="pg-note" data-testid="pace-empty">No courses yet. Assign some to {child.name}, or add them to the daily plan, and they show up here.</p>
  const look = paces.filter(p => LOOK.includes(p.status))
  const fine = paces.filter(p => ['on_pace', 'enough', 'done'].includes(p.status)).length
  return <div className="pg-stack" data-testid="progress-courses">
    <Semester view={view} onDates={onDates} />
    <p className="pg-lead" data-testid="pace-summary">{fine} {fine === 1 ? 'course is' : 'courses are'} on track for {shortDate(semester.end)}.{' '}
      {look.length ? `Worth a look: ${look.map(p => p.course.title).join(', ')}.` : 'Nothing needs a change.'}</p>
    <p className="pg-muted">Estimates. They count every weekday with the whole plan done, so holidays, sick days and skipped steps push a date later; extra lessons bring it closer.</p>
    {bySubject(paces, p => p.course).map(group => <section key={group.subject} aria-label={group.name}>
      <h3 className="pg-subject">{group.name}</h3>
      <div className="pg-cards">{group.items.map(pace => <CourseCard key={pace.course.slug} pace={pace} text={paceText(pace, { name: child.name, end: semester.end, skillName })} onOpenLesson={onOpenLesson} />)}</div>
    </section>)}
  </div>
}

function CourseCard({ pace, text, onOpenLesson }) {
  const { course, total, done, next, lastDay, status } = pace
  return <article className="pg-card" data-testid={`pace-${course.slug}`} data-status={status}>
    <div className="pg-row"><h4>{course.title}</h4><Chip tone={status}>{PACE_LABELS[status]}</Chip></div>
    <div className="pg-row pg-count"><Bar value={done} total={total} label={`${done} of ${total} lessons done`} /><span>{done} of {total}</span></div>
    <dl className="pg-facts">
      <div><dt>Next lesson</dt><dd>{status === 'daily' ? 'Same sets daily' : next ? <button type="button" className="pg-link" onClick={() => onOpenLesson(next)}>{next.title}</button> : 'None left'}</dd></div>
      <div><dt>Last finished</dt><dd>{lastDay ? longDate(lastDay) : 'Not yet'}</dd></div>
    </dl>
    <p>{text.line}</p>
    {text.fix && <p className={LOOK.includes(status) ? 'pg-fix' : 'pg-muted'}>{text.fix}</p>}
  </article>
}

const NEEDS_SCRIPT = 'These dates work for now but cannot be saved yet. Saving needs the database update (scripts/setup_semester.sql).'

function Semester({ view, onDates }) {
  const { client, child, semester, today } = view
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [note, setNote] = useState(null)
  const save = async event => {
    event.preventDefault()
    const problem = semesterProblem(draft)
    setError(problem); setNote(null)
    if (problem) return
    setBusy(true)
    try {
      const result = await saveSettings(client, child.id, { semester_start: draft.start, semester_end: draft.end })
      setNote(result.missing ? NEEDS_SCRIPT : 'Saved.')
      onDates({ ...draft, isDefault: false }); setDraft(null)
    } catch (err) {
      // setup_reports.sql alone does not know these settings yet.
      if (/Unknown setting/.test(err.message)) { setNote(NEEDS_SCRIPT); onDates({ ...draft, isDefault: false }); setDraft(null) } else setError(err.message || 'Could not save. Please try again.')
    } finally { setBusy(false) }
  }
  return <section className="pg-card pg-semester" aria-label="Semester" data-testid="semester">
    <div className="pg-row">
      <div><h4>Semester: {longDate(semester.start)} to {longDate(semester.end)}</h4>
        <p className="pg-muted">{semesterStatus(semester, today)}{semester.isDefault ? ' These are the usual dates; set your own.' : ''}</p></div>
      {!draft && <button type="button" className="pg-btn" onClick={() => { setDraft({ start: semester.start, end: semester.end }); setNote(null) }}>Change dates</button>}
    </div>
    {draft && <form className="pg-dates" onSubmit={save}>
      <label>First day<input type="date" required value={draft.start} onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
      <label>Last day<input type="date" required value={draft.end} onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
      <div className="pg-actions">
        <button className="pg-btn is-primary" disabled={busy}>{busy ? 'Saving…' : 'Save dates'}</button>
        <button type="button" className="pg-btn" disabled={!draft.start} onClick={() => setDraft(semesterFrom(draft.start))}>18 weeks from the first day</button>
        <button type="button" className="pg-btn" onClick={() => { setDraft(null); setError(null) }}>Cancel</button>
      </div>
    </form>}
    {error && <p role="alert" className="pg-note">{error}</p>}
    {note && <p role="status" className="pg-muted">{note}</p>}
  </section>
}
