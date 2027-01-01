import { useState } from 'react'
import { loadSkillMap } from '../../../lib/skillMap'
import {
  currentWeekStart, shiftWeek, weekLabel, canGoForward, shapeReport, evidenceSentence, outOfTen, centsText, pct, shortDate,
} from '../../../lib/report'
import { loadWeek, useLoad } from './reportApi'
import { slipLine } from '../../../lib/readingSlips'
import OfflineHistory from './OfflineHistory'
import { LoadState, Tile, MissingNote } from './Common'

const STATUS = {
  review: ['…', 'Waiting for review or a correction'], done: ['✓', 'Plan done'], partial: ['•', 'Part done'], open: ['…', 'In progress'], missed: ['○', 'Nothing done'], none: ['', 'No plan'],
}

// This week: day strip, totals by subject, skills mastered and stuck,
// reading and the evidence rate, streak, cents. Prints as a one or two page
// weekly report.
export default function WeekTab({ client, child }) {
  const [start, setStart] = useState(() => currentWeekStart())
  const load = useLoad(async () => {
    const [week, map] = await Promise.all([loadWeek(client, child.id, start), loadSkillMap().catch(() => null)])
    return week.missing ? week : { data: shapeReport(week.data, map) }
  }, `${child.id}:${start}`)
  return <div className="rp-week" data-testid="report-week">
    <div className="rp-weeknav">
      <button type="button" className="rp-btn rp-noprint" onClick={() => setStart(shiftWeek(start, -1))} aria-label="Previous week">‹ Prev</button>
      <h3 className="rp-weektitle"><span className="rp-printonly">{child.name}, weekly report: </span>{weekLabel(start)}</h3>
      <button type="button" className="rp-btn rp-noprint" disabled={!canGoForward(start)} onClick={() => setStart(shiftWeek(start, 1))} aria-label="Next week">Next ›</button>
    </div>
    <LoadState load={load}>{report => <WeekBody report={report} child={child} client={client} start={start} />}</LoadState>
  </div>
}

function WeekBody({ report, child, client, start }) {
  const { totals, skills, reading, subjects } = report
  if (report.empty) return <p className="rp-note">No plan steps or lessons this week.</p>
  const outstanding = report.days.flatMap(d => d.steps).filter(s => s.kind === 'offline' && !s.completed && !s.skipped)
  const waiting = outstanding.filter(s => s.review_state === 'pending').length
  const retry = outstanding.filter(s => s.review_state === 'correction').length
  const done = totals.completed + totals.extra
  return <>
    <div className="rp-tiles">
      <Tile testid="tile-steps" label="Plan steps done" value={`${totals.completed} of ${totals.planned}`}
        sub={[totals.skipped && `${totals.skipped} skipped`, totals.extra && `${totals.extra} extra`].filter(Boolean).join(', ') || null} />
      <Tile testid="tile-streak" label="Streak" value={`${report.streak} ${report.streak === 1 ? 'day' : 'days'}`} sub="school days with the plan done" />
      <Tile testid="tile-mastered" label="Newly mastered" value={skills ? skills.mastered.length : 'n/a'} sub={skills ? `${skills.masteredTotal} mastered so far` : null} />
      <Tile testid="tile-cents" label="Earned" value={centsText(totals.cents)} sub="from paid steps" />
    </div>

    <section aria-label="Days" className="rp-days" data-testid="day-strip">
      {report.shownDays.map(d => <div key={d.day} className={`rp-day is-${d.status}${d.isToday ? ' is-today' : ''}`} data-testid={`day-${d.label}`}>
        <span className="rp-day-name">{d.label}</span>
        <span className="rp-day-date">{d.date}</span>
        <span className="rp-day-mark" aria-label={STATUS[d.status][1]}>{STATUS[d.status][0]}</span>
        <span className="rp-day-count">{d.planned ? `${d.completed}/${d.planned}` : d.extra ? `+${d.extra}` : ''}</span>
      </div>)}
    </section>
    <p className="rp-legend">✓ plan done · • part done · ○ nothing done · counts are steps done of planned</p>

    {(waiting > 0 || retry > 0) && <p className="rp-note">
      {[waiting && (waiting + ' waiting for a parent'), retry && (retry + ' to try again')].filter(Boolean).join(' · ')}
    </p>}

    <section className="rp-block">
      <h4>By subject</h4>
      <table className="rp-table" data-testid="subject-table">
        <thead><tr><th scope="col">Subject</th><th scope="col">Done</th><th scope="col">Skipped</th><th scope="col">Extra</th></tr></thead>
        <tbody>{subjects.map(s => <tr key={s.subject}><th scope="row">{s.name}</th><td>{s.completed} of {s.planned}</td><td>{s.skipped || ''}</td><td>{s.extra || ''}</td></tr>)}</tbody>
      </table>
    </section>

    {skills ? <>
      <section className="rp-block" data-testid="stuck">
        <h4>Where to help</h4>
        {skills.stuck.length === 0 ? <p className="rp-muted">Nothing stuck: no skill under 70 percent in the last two weeks.</p>
          : <ul className="rp-list">{skills.stuck.map(s => <li key={s.id} className="rp-stuck">
            <div className="rp-row"><b>{s.name}</b><span className="rp-num">{s.correct} of {s.attempts} first try</span></div>
            <p>How to help: {s.description || 'practice it together.'} Do one together and talk it through.</p>
          </li>)}</ul>}
      </section>
      <section className="rp-block" data-testid="mastered">
        <h4>Mastered this week</h4>
        {skills.mastered.length === 0 ? <p className="rp-muted">None this week. {skills.practiced ? `${skills.practiced} skills practiced.` : ''}</p>
          : <ul className="rp-chips">{skills.mastered.map(s => <li key={s.id} className="rp-chip is-mastered">{s.name}</li>)}</ul>}
        {skills.slipped.length > 0 && <p className="rp-slipped">Slipped back to practicing: {skills.slipped.map(s => s.name).join(', ')}. They come back in review.</p>}
      </section>
    </> : <MissingNote script="scripts/setup_skills.sql" what="Skill results" />}

    <section className="rp-block" data-testid="reading">
      <h4>Reading</h4>
      {reading ? <>
        <p className="rp-big" data-testid="evidence-sentence">{evidenceSentence(reading.evidence)}</p>
        <p className="rp-muted">Proof-it and figure-it-out questions: the text has the answer, and {child.name} has to find it, not guess it.</p>
        {slipLine(reading.slips) && <p data-testid="slip-line">{slipLine(reading.slips)}</p>}
        <dl className="rp-facts">
          <div><dt>Passages read</dt><dd>{reading.passages}</dd></div>
          <div><dt>All questions, first try</dt><dd>{reading.firstTry.total ? `${reading.firstTry.correct} of ${reading.firstTry.total} (${pct(reading.firstTry.correct, reading.firstTry.total)}%)` : 'none'}</dd></div>
          {[['comp.evidence', 'Prove it'], ['comp.inference', 'Figure it out']].map(([id, name]) => reading.bySkill[id]?.total
            ? <div key={id}><dt>{name}</dt><dd>{outOfTen(reading.bySkill[id].correct, reading.bySkill[id].total)}</dd></div> : null)}
        </dl>
      </> : <MissingNote script="scripts/setup_reading.sql" what="Reading results" />}
    </section>

    <section className="rp-block rp-noprint">
      <h4>Day by day</h4>
      {report.shownDays.filter(d => d.planned || d.extra).map(d => <details key={d.day} className="rp-daydetail">
        <summary><b>{d.label} {d.date}</b><span>{d.completed} of {d.planned} done{d.span ? `, ${d.span}` : ''}</span></summary>
        <ul>
          {d.steps.map(s => <li key={s.slot} className={s.completed ? '' : 'is-faint'}><span>{s.label}{s.title && s.title !== s.label ? `: ${s.title}` : ''}</span><span>{s.result}</span></li>)}
          {d.extraLessons.map(s => <li key={s.lesson_id}><span>Extra: {s.course_title}: {s.title}</span><span>{s.result}</span></li>)}
        </ul>
      </details>)}
    </section>
    {report.days.some(d => d.steps.some(s => s.kind === 'offline')) &&
      <OfflineHistory key={child.id + start} client={client} profileId={child.id} start={start} />}
    <p className="rp-printonly rp-muted">Printed from Home Scholar. {done} lessons and steps done in the week of {shortDate(report.weekStart)}.</p>
  </>
}
