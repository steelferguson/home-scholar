import { useMemo, useState } from 'react'
import { skillGroups, skillDetail, weekChanges, nextReviewText, longDate, SKILL_STATES, SKILL_STATE_LABELS } from '../../../lib/parentProgress'
import { skillGuide } from '../../../lib/skillGuide'
import { kindLabel } from '../../../lib/lessonKinds'
import { MissingNote } from '../report/Common'
import PracticeIdeas from '../PracticeIdeas'
import { practiceIdeas } from '../../../lib/coaching'
import { Chip } from './parts'

const capital = s => s[0].toUpperCase() + s.slice(1)

// The path as a parent reads it: every skill by subject and strand, and what
// is behind each one.
export default function SkillsTab({ view, onOpenLesson }) {
  const { map, progress, available, today, report, skillsMissing, child } = view
  const groups = useMemo(() => skillGroups(map, progress, available, today), [map, progress, available, today])
  const changes = useMemo(() => (skillsMissing ? null : weekChanges(report, map, progress, today)), [skillsMissing, report, map, progress, today])
  const [subject, setSubject] = useState(groups[0]?.subject)
  const [state, setState] = useState('')
  const [open, setOpen] = useState(null)
  const go = id => {
    setSubject(groups.find(g => g.strands.some(s => s.skills.some(x => x.id === id)))?.subject || subject)
    setState(''); setOpen(id)
    requestAnimationFrame(() => document.getElementById(`pg-skill-${id}`)?.scrollIntoView?.({ block: 'center' }))
  }
  const group = groups.find(g => g.subject === subject) || groups[0]
  const strands = group.strands.map(s => ({ ...s, skills: s.skills.filter(x => !state || x.state === state) })).filter(s => s.skills.length)
  return <div className="pg-stack" data-testid="progress-skills">
    {skillsMissing && <div className="pg-note"><MissingNote script="scripts/setup_skills.sql" what="Skill progress" /></div>}
    {!skillsMissing && <PracticeIdeas items={practiceIdeas(map, progress, today, available)} onOpen={go} />}
    {changes && <Changes changes={changes} name={child.name} onOpen={go} />}
    <div className="pg-pills" role="group" aria-label="Subject">
      {groups.map(g => <button key={g.subject} type="button" className="pg-pill" aria-pressed={g.subject === group.subject} onClick={() => { setSubject(g.subject); setState(''); setOpen(null) }}>{g.name}</button>)}
    </div>
    <div className="pg-filter" role="group" aria-label="Show">
      <button type="button" className="pg-chipbtn" aria-pressed={!state} onClick={() => setState('')}>All {group.total}</button>
      {SKILL_STATES.filter(s => group.counts[s]).map(s => <button key={s} type="button" className={`pg-chipbtn is-${s}`} aria-pressed={state === s} onClick={() => setState(state === s ? '' : s)}>{SKILL_STATE_LABELS[s]} {group.counts[s]}</button>)}
    </div>
    {strands.map(strand => <section key={strand.strand} className="pg-card" aria-label={capital(strand.strand)}>
      <h4>{capital(strand.strand)}</h4>
      <ul className="pg-list">{strand.skills.map(skill => <li key={skill.id} id={`pg-skill-${skill.id}`}>
        <button type="button" className="pg-item pg-skill" aria-expanded={open === skill.id} onClick={() => setOpen(open === skill.id ? null : skill.id)} data-testid={`skill-${skill.id}`} data-state={skill.state}>
          <span className="pg-item-main"><b>{skill.name}</b>
            <span className="pg-muted">{skill.lastPracticed
              ? `${skill.accuracy == null ? '' : `${skill.accuracy}% first try, `}last ${longDate(skill.lastPracticed)}${skill.state === 'mastered' && skill.nextReview ? `, review ${longDate(skill.nextReview)}` : ''}`
              : skill.state === 'coming_soon' ? 'No lesson for it yet' : 'Not practiced yet'}</span></span>
          <Chip tone={skill.state}>{SKILL_STATE_LABELS[skill.state]}</Chip>
        </button>
        {open === skill.id && <SkillPanel view={view} id={skill.id} onOpenSkill={go} onOpenLesson={onOpenLesson} />}
      </li>)}</ul>
    </section>)}
  </div>
}

function Names({ items, onOpen }) {
  return <span className="pg-names">{items.map(s => <button key={s.id} type="button" className="pg-link" onClick={() => onOpen(s.id)}>{s.name}</button>)}</span>
}

function Changes({ changes, name, onOpen }) {
  const { mastered, slipped, stuck, partial } = changes
  return <section className="pg-card pg-changes" aria-label="What changed this week" data-testid="week-changes">
    <h4>What changed this week</h4>
    {!mastered.length && !slipped.length && !stuck.length && <p className="pg-muted">No skill changed state yet this week. That is normal: a skill takes good results on three school days.</p>}
    {mastered.length > 0 && <p><Chip tone="mastered">Newly mastered</Chip> <Names items={mastered} onOpen={onOpen} /></p>}
    {slipped.length > 0 && <p><Chip tone="learning">Slipped back</Chip> <Names items={slipped} onOpen={onOpen} /></p>}
    {stuck.length > 0 && <p><Chip tone="due">Stuck</Chip> <Names items={stuck} onOpen={onOpen} /> <span className="pg-muted">Under 70 percent first try over two weeks. A few minutes with {name} helps most here.</span></p>}
    {partial && <p className="pg-muted">Slipped and stuck skills need the reports (scripts/setup_reports.sql).</p>}
  </section>
}

function SkillPanel({ view, id, onOpenSkill, onOpenLesson }) {
  const { map, progress, courses, available, today, child } = view
  const skill = useMemo(() => skillDetail({ map, progress, id, courses, available, today }), [map, progress, id, courses, available, today])
  const [more, setMore] = useState(false)
  const guide = skillGuide(skill)
  const practice = more ? skill.practice : skill.practice.slice(0, 5)
  const lessons = list => <ul className="pg-lessons">{list.map(l => <li key={l.id}><button type="button" className="pg-link" onClick={() => onOpenLesson(l)}>{l.title}</button>
    <span className="pg-muted">{l.course} {l.number}, {kindLabel(l.type).toLowerCase()}{l.done ? `, done${l.doneDay ? ` ${longDate(l.doneDay)}` : ''}` : ''}</span></li>)}</ul>
  return <div className="pg-detail" data-testid="skill-panel">
    <p className="pg-lead">{guide.means}</p>
    <p className="pg-home"><b>At home:</b> {guide.home}</p>
    <dl className="pg-facts">
      <div><dt>Texas standard</dt><dd>{skill.teks ? `TEKS ${skill.teks}` : 'No single code'}</dd></div>
      <div><dt>First-try accuracy</dt><dd>{skill.accuracy == null ? 'No results yet' : `${skill.accuracy}% of ${skill.attempts} ${skill.attempts === 1 ? 'question' : 'questions'}`}</dd></div>
      <div><dt>Last practiced</dt><dd>{skill.lastPracticed ? longDate(skill.lastPracticed) : 'Not yet'}</dd></div>
      <div><dt>Next review</dt><dd>{nextReviewText(skill)}</dd></div>
    </dl>
    {skill.sessions.length > 0 ? <div><h5>Recent sessions</h5>
      <ul className="pg-sessions">{skill.sessions.map((s, i) => <li key={i}><span>{longDate(s.day)}</span><span>{s.correct} of {s.attempts} first try</span><span className={s.pct >= 85 ? 'is-good' : ''}>{s.pct}%</span></li>)}</ul>
      {['learning', 'practicing'].includes(skill.state) && <p className="pg-muted">{skill.toward}% of the way to mastered. It takes 85 percent or better on the first try, {skill.rule === 'session' ? 'on three different school days' : 'over at least 12 questions on three school days'}.</p>}
    </div> : <p className="pg-muted">{child.name} has no sessions on this skill yet.</p>}
    {skill.before.some(b => b.state === 'not_started' || b.state === 'learning') && <div><h5>Comes after</h5>
      <p className="pg-names">{skill.before.map(b => <button key={b.id} type="button" className="pg-link" onClick={() => onOpenSkill(b.id)}>{b.name}</button>)}</p></div>}
    {skill.teach.length > 0 && <div><h5>Lessons that teach it</h5>{lessons(skill.teach)}</div>}
    {skill.practice.length > 0 && <div><h5>Lessons that practice it</h5>{lessons(practice)}
      {skill.practice.length > practice.length && <button type="button" className="pg-link" onClick={() => setMore(true)}>Show all {skill.practice.length}</button>}</div>}
    {!skill.teach.length && !skill.practice.length && <p className="pg-muted">No lesson for this one yet.</p>}
  </div>
}
