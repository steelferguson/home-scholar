import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cueForSkill, learnerPrompt } from '../lib/coaching'
import { useLearnerSync } from '../hooks/useLearnerSync'
import { useFamily } from '../hooks/useFamily'
import { useProgress } from '../hooks/useProgress'
import { useSkills } from '../hooks/useSkills'
import { isPlanned, isAssigned } from '../lib/courseAccess'
import {
  chicagoDate, skillIndex, skillState, missingPrereqs, nextUp, isReviewDue, masteryProgress, ruleFor, pathOrder, SUBJECTS,
} from '../lib/skills'
import AppHeader from '../components/AppHeader'
import LoadState from '../components/LoadState'
import EngagementStrip from '../components/kid/EngagementStrip'
import PathAward from '../components/kid/PathAward'
import { supabase } from '../supabaseClient'

// The kid path (SECOND_GRADE_PLAN.md 6.2): one winding path of skill nodes per
// subject, grouped by unit, in the order of the 18-week sequence. Lessons open
// from a node's sheet; for a child on a daily plan they are unpaid extra
// practice unless the lesson is today's next step (see ChildPlan.jsx).

const SUBJECT_LOOK = {
  math: { icon: '🔢', label: 'Math' },
  reading: { icon: '📖', label: 'Reading' },
  words: { icon: '🔤', label: 'Words' },
  grammar: { icon: '✏️', label: 'Grammar' },
  writing: { icon: '📝', label: 'Writing' },
  science: { icon: '🔬', label: 'Science' },
  social: { icon: '🗺️', label: 'Social studies' },
}
const STRAND_ICONS = {
  facts: '➕', pv: '💯', add2: '➕', sub2: '➖', alg: '🧩', wp: '📚', mult: '✖️', div: '➗', time: '⏰', money: '🪙',
  meas: '📏', geo: '🔷', frac: '🍕', data: '📊', fin: '🐷', comp: '🔍', lit: '🐉', info: '🌎', craft: '🖋️', vocab: '💬',
  flu: '🚀', phon: '🔤', spell: '✏️', gram: '🧱', write: '📝', sci: '🔬', soc: '🗺️',
}
// Math facts read better as a tiny sum than as a picture.
const GLYPHS = {
  'facts.add.within10': '3+4', 'facts.add.within20': '8+7', 'facts.sub.within10': '9−4', 'facts.sub.within20': '15−8',
  'facts.strategy.plus0and1': '+1', 'facts.strategy.doubles': '6+6', 'facts.strategy.near_doubles': '6+7',
  'facts.strategy.plus10': '+10', 'facts.strategy.make_ten': '10', 'facts.strategy.plus9': '+9',
  'add2.no_regroup': '23+14', 'add2.regroup': '28+15', 'sub2.no_regroup': '47−23', 'sub2.regroup': '42−17',
  'add2.multi': '+++', 'pv.compare': '>', 'pv.more_less': '+100', 'alg.missing': '?+5', 'alg.even_odd': '2 4 6',
}
const EMOJI = {
  'lit.character': '🦁', 'lit.plot': '🧩', 'lit.setting': '🏞️', 'lit.theme': '💎', 'lit.poetry': '🎵', 'lit.drama': '🎭',
  'comp.evidence': '🔍', 'comp.key_details': '🗝️', 'comp.retell': '📜', 'comp.connect': '🔗', 'comp.inference': '🕵️',
  'comp.predict': '🔮', 'comp.compare_texts': '⚖️', 'info.central_idea': '🎯', 'info.text_features': '🏷️', 'info.order': '🪜',
  'info.cause_effect': '💥', 'info.persuade': '📣', 'craft.figurative': '🎨', 'craft.purpose': '🤔', 'craft.point_of_view': '👀',
  'facts.strategy.fact_family': '🏠', 'time.read': '⏰', 'money.count': '🪙', 'mult.concept.arrays': '🔳',
  'fin.earn': '🧹', 'fin.save_spend': '🐷', 'fin.bank': '🏦', 'fin.borrow': '🤝', 'fin.producers': '🏭',
  'gram.proper_nouns': '🏷️', 'gram.plurals': '🐈', 'gram.tense': '⏳', 'gram.commas_series': '📝', 'gram.commas_dates_letters': '📅',
  'write.story': '📖', 'write.informational': '📚', 'write.opinion': '💭', 'write.how_to': '🪜', 'write.poem': '🎵',
  'write.letter': '✉️', 'write.thank_you': '💌', 'write.research': '🔎', 'write.reflection': '🪞',
  'sci.matter.properties': '🧊', 'sci.matter.states': '💧', 'sci.matter.heat_cool': '🌡️', 'sci.matter.shape_change': '✂️',
  'sci.matter.combine': '🧱', 'sci.force.push_pull': '🛒', 'sci.force.strength': '💪', 'sci.force.motion': '🛝',
  'sci.force.sound': '🥁', 'sci.force.pitch_volume': '🎶', 'sci.earth.sun': '☀️', 'sci.earth.moon_stars': '🌙',
  'sci.earth.rocks': '🪨', 'sci.earth.water_land': '🌊', 'sci.earth.weather': '⛅', 'sci.earth.resources': '♻️',
  'sci.life.needs': '🌱', 'sci.life.seasons': '🍂', 'sci.life.food_chains': '🦊', 'sci.life.plant_parts': '🌻',
  'sci.life.animal_parts': '🦒', 'sci.life.life_cycles': '🦋',
  'soc.geo.map_parts': '🗺️', 'soc.geo.map_use': '📍', 'soc.geo.directions': '🧭', 'soc.geo.continents_oceans': '🌎',
  'soc.geo.landforms': '⛰️', 'soc.geo.where_we_live': '🏡', 'soc.civ.good_citizen': '🤗', 'soc.civ.rules_laws': '📜',
  'soc.civ.government': '🏛️', 'soc.civ.community_helpers': '🚒', 'soc.civ.leaders': '🎖️', 'soc.civ.voting': '🗳️',
  'soc.civ.symbols': '🔔', 'soc.civ.pledges': '🇺🇸', 'soc.hist.time_words': '🕰️', 'soc.hist.timelines': '📏',
  'soc.hist.then_now': '🏚️', 'soc.hist.figures': '🧑‍🏫', 'soc.hist.holidays': '🎉', 'soc.econ.needs_wants': '🍎',
  'soc.econ.goods_services': '🛍️', 'soc.econ.producers_consumers': '🏭', 'soc.econ.work_income': '💼',
  'soc.econ.scarcity': '⚖️', 'soc.econ.saving': '🐷',
}
const iconFor = skill => {
  const [root, second, third] = skill.id.split('.')
  if (GLYPHS[skill.id]) return { glyph: GLYPHS[skill.id] }
  if (root === 'facts' && (second === 'mult' || second === 'div')) return { glyph: `${second === 'mult' ? '×' : '÷'}${third}` }
  if (EMOJI[skill.id]) return EMOJI[skill.id]
  if (root === 'facts') return '💡'
  return STRAND_ICONS[root] || '⭐'
}
const Icon = ({ skill }) => {
  const icon = iconFor(skill)
  return icon.glyph ? <span className={`path-glyph ${icon.glyph.length > 3 ? 'is-long' : ''}`}>{icon.glyph}</span> : icon
}

// Zigzag across the path, as a share of the path width.
const SWAY = [0, 17, 24, 17, 0, -17, -24, -17]
const ROW = 136
const ROW_SOON = 120
const BUBBLE = 46

export default function Path({ user }) {
  const { active, assignments, isFamily } = useFamily()
  const saved = useProgress()
  const skills = useSkills(active?.id)
  useLearnerSync(skills.refresh)
  const today = chicagoDate()
  const planned = isPlanned(active, isFamily)
  const [picked, setPicked] = useState(() => sessionStorage.getItem('path-subject'))
  const [sheet, setSheet] = useState(null)
  const data = skills.data

  // Which lessons a source can open: the course exists, is a kids course (and
  // assigned, for a free-choice child), and has that lesson.
  const courseBySlug = new Map((data?.courses || []).map(course => [course.slug, course]))
  const lessonFor = source => {
    const course = source.course && courseBySlug.get(source.course)
    if (!course || course.audience !== 'kids' || (!planned && !isAssigned(active, assignments, course.id))) return null
    const lesson = data.lessons.find(l => l.course_id === course.id && l.lesson_number === source.lesson_number)
    return lesson ? { ...lesson, course } : null
  }
  const available = skill => (skill?.sources || []).some(source => lessonFor(source))

  const subjects = data ? SUBJECTS.filter(s => pathOrder(data.map, s).some(id => available(skillIndex(data.map).get(id)))) : []
  const subject = subjects.includes(picked) ? picked : subjects[0]
  const choose = s => { setPicked(s); sessionStorage.setItem('path-subject', s) }

  return <div className={`app-page path-page path-${subject || 'math'}`}>
    <AppHeader user={user} backTo="/" backLabel={planned ? 'Today’s plan' : 'My courses'} />
    <main className="path-main">
      {planned && <nav className="lesson-views" aria-label="Learning">
        <Link to="/">Today</Link>
        <Link aria-current="page" to="/path">My path</Link>
      </nav>}
      <div className="flex items-center justify-between gap-3 flex-wrap"><h1 className="path-title">My path</h1>{planned && <EngagementStrip client={supabase} profile={active} compact />}</div>
      {active?.role === 'child' && isFamily && <PathAward key={active.id} id={active.id} />}
      {skills.loading || skills.error ? <LoadState loading={skills.loading} message={skills.loading ? 'Loading your path…' : 'Couldn’t load your path.'} onRetry={skills.retry} />
        : subjects.length === 0 ? <section className="state-card"><h2>Your path is on its way</h2><p>Ask a grown-up to add your lessons.</p></section>
        : <>
          <nav className="path-tabs" aria-label="Subjects">
            {subjects.map(s => <button key={s} className={`path-tab path-tab-${s}`} aria-pressed={s === subject} onClick={() => choose(s)}>
              <span aria-hidden="true">{SUBJECT_LOOK[s]?.icon}</span> {SUBJECT_LOOK[s]?.label || s}
            </button>)}
          </nav>
          <SubjectPath key={subject} data={data} subject={subject} today={today} available={available} onOpen={setSheet} />
        </>}
    </main>
    {sheet && data && <SkillSheet skill={skillIndex(data.map).get(sheet)} data={data} today={today} available={available}
      lessonFor={lessonFor} done={id => saved?.progress?.[id]?.status === 'completed'} planned={planned}
      onOpen={setSheet} onClose={() => setSheet(null)} />}
  </div>
}

function nodeStatus(data, id, today, available) {
  const skill = skillIndex(data.map).get(id)
  if (!available(skill)) return 'soon'
  return skillState(data.map, data.progress, id, { available, open: data.open })
}

function SubjectPath({ data, subject, today, available, onOpen }) {
  const index = skillIndex(data.map)
  const next = nextUp(data.map, data.progress, today, { subject, available, open: data.open })
  const nextRef = useRef(null)
  useEffect(() => { nextRef.current?.scrollIntoView?.({ block: 'center' }) }, [])
  const units = data.map.units.filter(unit => unit.subject === subject)
  const order = pathOrder(data.map, subject)
  const mastered = order.filter(id => data.progress[id]?.state === 'mastered').length
  const due = order.filter(id => isReviewDue(data.progress[id], today) && available(index.get(id)))
  const starts = units.map((_, u) => units.slice(0, u).reduce((sum, unit) => sum + unit.skills.filter(id => index.has(id)).length, 0))
  return <>
    <div className="path-stats">
      <span className="path-chip"><span aria-hidden="true">⭐</span> {mastered} mastered</span>
      {due.length > 0 && <button className="path-chip is-review" onClick={() => onOpen(due[0])}><span aria-hidden="true">🔄</span> {due.length} to review</button>}
    </div>
    <ol className="path-units">{units.map((unit, u) => {
      const ids = unit.skills.filter(id => index.has(id))
      const stars = ids.filter(id => data.progress[id]?.state === 'mastered').length
      const n = starts[u]
      // Rows: the next-up node gets room above it for its Start bubble; nodes
      // that are coming soon are smaller and closer together.
      const rows = []
      let top = 0
      ids.forEach((id, i) => {
        const status = nodeStatus(data, id, today, available)
        const isNext = id === next
        const lift = isNext ? BUBBLE : 0
        const center = lift + (isNext ? 46 : status === 'soon' ? 38 : 38)
        rows.push({ id, status, isNext, top, lift, x: 50 + SWAY[(n + i) % SWAY.length], y: top + center })
        top += lift + (status === 'soon' ? ROW_SOON : ROW) + (isNext ? 16 : 0)
      })
      const height = top
      const curve = rows.map(({ x, y }, i) => {
        if (i === 0) return `M ${x} ${y}`
        const { x: px, y: py } = rows[i - 1]
        const bend = (y - py) / 2
        return `C ${px} ${py + bend}, ${x} ${y - bend}, ${x} ${y}`
      }).join(' ')
      return <li key={unit.id} className="path-unit">
        <header className="path-unit-banner">
          <span className="path-unit-number">Unit {u + 1}</span>
          <h2>{unit.title}</h2>
          <span className="path-unit-stars" aria-label={`${stars} of ${ids.length} mastered`}>⭐ {stars}/{ids.length}</span>
        </header>
        <div className="path-track" style={{ height }}>
          <svg className="path-line" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={curve} vectorEffect="non-scaling-stroke" />
          </svg>
          {rows.map(({ id, status, isNext, top: y, lift, x }) =>
            <div key={id} className="path-row" style={{ top: y, paddingTop: lift, left: `${x}%` }} ref={isNext ? nextRef : undefined}>
              <SkillNode skill={index.get(id)} status={status} isNext={isNext} review={isReviewDue(data.progress[id], today) && status !== 'soon'}
                progress={masteryProgress(data.progress[id], ruleFor(id))} onOpen={() => onOpen(id)} />
            </div>)}
        </div>
      </li>
    })}</ol>
  </>
}

const STATUS_WORDS = { locked: 'locked', learning: 'ready to start', practicing: 'practicing', mastered: 'mastered', soon: 'coming soon' }

function SkillNode({ skill, status, isNext, review, progress, onOpen }) {
  const size = isNext ? 92 : status === 'soon' ? 58 : 76
  const r = size / 2 + 7
  const ring = 2 * Math.PI * r
  return <button className={`path-node is-${status} ${isNext ? 'is-next' : ''}`} onClick={onOpen}
    aria-label={`${skill.name}: ${isNext ? 'start here' : STATUS_WORDS[status]}${review ? ', time to review' : ''}`}>
    {isNext && <span className="path-start" aria-hidden="true">Start</span>}
    <span className="path-node-disc" style={{ width: size, height: size }}>
      {status === 'practicing' && <svg className="path-ring" width={2 * r + 8} height={2 * r + 8} aria-hidden="true">
        <circle cx={r + 4} cy={r + 4} r={r} className="path-ring-track" />
        <circle cx={r + 4} cy={r + 4} r={r} className="path-ring-fill" strokeDasharray={`${Math.max(0.08, progress) * ring} ${ring}`} />
      </svg>}
      <span className="path-node-icon" aria-hidden="true">{status === 'locked' ? '🔒' : status === 'mastered' ? '⭐' : status === 'soon' ? '✨' : <Icon skill={skill} />}</span>
      {review && <span className="path-review-badge" aria-hidden="true">🔄</span>}
    </span>
    <span className="path-node-name">{skill.name}</span>
  </button>
}

function SkillSheet({ skill, data, today, available, lessonFor, done, planned, onOpen, onClose }) {
  const closeRef = useRef(null)
  useEffect(() => {
    closeRef.current?.focus()
    const key = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, skill?.id])
  if (!skill) return null
  const status = nodeStatus(data, skill.id, today, available)
  const rec = data.progress[skill.id]
  const index = skillIndex(data.map)
  const missing = status === 'locked' ? missingPrereqs(data.map, data.progress, skill.id, { available }) : []
  // Concept lessons first, then up to three practice lessons (not done yet first).
  const seen = new Set()
  const lessons = []
  for (const role of ['concept', 'practice']) {
    const list = skill.sources.filter(source => source.role === role).map(source => lessonFor(source)).filter(lesson => lesson && !seen.has(lesson.id))
    if (role === 'practice') list.sort((a, b) => Number(done(a.id)) - Number(done(b.id)))
    for (const lesson of list.slice(0, role === 'practice' ? 3 : 2)) { seen.add(lesson.id); lessons.push({ ...lesson, role }) }
  }
  const progress = masteryProgress(rec, ruleFor(skill.id))
  const due = isReviewDue(rec, today)
  const cue = cueForSkill(skill, rec, today)
  const href = lesson => `/course/${lesson.course.slug}/lesson/${lesson.lesson_number}${planned ? '?from=path' : ''}`
  return <div className="path-sheet-backdrop" onClick={onClose}>
    <section className={`path-sheet is-${status}`} role="dialog" aria-modal="true" aria-labelledby="path-sheet-title" onClick={event => event.stopPropagation()}>
      <button ref={closeRef} className="path-sheet-close" onClick={onClose} aria-label="Close">✕</button>
      <div className="path-sheet-head">
        <span className={`path-sheet-icon is-${status}`} aria-hidden="true">{status === 'locked' ? '🔒' : status === 'mastered' ? '⭐' : <Icon skill={skill} />}</span>
        <div>
          <h2 id="path-sheet-title">{skill.name}</h2>
          <p>{skill.description}</p>
        </div>
      </div>
      {status === 'locked' ? <div className="path-sheet-locked">
        <p className="path-sheet-status">Finish {missing.length === 1 ? 'this' : 'these'} first:</p>
        <div className="path-sheet-prereqs">{missing.map(id => <button key={id} onClick={() => onOpen(id)} className="path-prereq">
          <span className="path-prereq-icon" aria-hidden="true"><Icon skill={index.get(id)} /></span> {index.get(id).name}<span className="path-lesson-go" aria-hidden="true">›</span></button>)}</div>
      </div> : status === 'soon' ? <p className="path-sheet-status">Coming soon! Lessons for this one are on the way.</p> : <>
        <p className="path-sheet-status">
          {status === 'mastered' ? (due ? 'Time for a quick review!' : 'Mastered! You can still practice for fun.')
            : status === 'practicing' ? (progress >= 0.66 ? 'Almost mastered. Keep going!' : 'You are getting it. Keep practicing!')
            : 'New skill! Start here.'}
        </p>
        {cue && <p className="path-sheet-note">{learnerPrompt[cue.approach]}</p>}
        {status === 'practicing' && <div className="path-meter" role="progressbar" aria-label="Toward mastery" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${Math.max(6, progress * 100)}%` }} />
        </div>}
        <div className="path-lessons">{lessons.map(lesson => <Link key={lesson.id} to={href(lesson)} state={{ fromPath: true }} className={`path-lesson is-${lesson.role}`}>
          <span className="path-lesson-icon" aria-hidden="true">{lesson.role === 'concept' ? '💡' : done(lesson.id) ? '🔁' : '🎯'}</span>
          <span className="path-lesson-text"><span className="path-lesson-kind">{lesson.role === 'concept' ? 'Learn' : 'Practice'}</span>{lesson.title}</span>
          <span className="path-lesson-go" aria-hidden="true">›</span>
        </Link>)}</div>
        {planned && <p className="path-sheet-note">Bonus practice! Today’s plan still comes first.</p>}
      </>}
    </section>
  </div>
}
