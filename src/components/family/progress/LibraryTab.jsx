import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { filterLibrary, tomorrowPlan, bySubject, longDate } from '../../../lib/parentProgress'
import { subjectName, WEEKDAYS } from '../../../lib/report'
import { isoWeekday } from '../../../lib/planForecast'
import { kindLabel, typicalMinutes } from '../../../lib/lessonKinds'
import { Skeleton } from './parts'

const LessonKeyView = lazy(() => import('./LessonKeyView'))
const LessonPreview = lazy(() => import('./LessonPreview'))

// Every lesson with its answers. A lesson's file is fetched only when its row
// is opened. `focus` ({ slug, number }) opens one lesson at the start.
export default function LibraryTab({ view, focus }) {
  const { courses, slots, today, map, progress, readingStart, todaySteps, child, skillName, skillsFor } = view
  const focused = focus && courses.find(c => c.slug === focus.slug)
  const focusId = focused?.lessons.find(l => l.number === focus.number)?.id || null
  const [filter, setFilter] = useState({ all: Boolean(focused && !focused.mine), subject: '', text: '', todo: false })
  const [openCourses, setOpenCourses] = useState(() => new Set(focused ? [focused.slug] : []))
  const [open, setOpen] = useState(focusId && `list:${focusId}`)
  const [preview, setPreview] = useState(null)
  const skillsText = useMemo(() => lesson => skillsFor(lesson).map(skillName).join(', '), [skillsFor, skillName])
  const tomorrow = useMemo(() => tomorrowPlan({ courses, slots, today, map, progress, readingStart, todaySteps }), [courses, slots, today, map, progress, readingStart, todaySteps])
  const shown = bySubject(filterLibrary(courses, filter, skillsText))
  const subjects = bySubject(courses.filter(c => filter.all || c.mine)).map(g => g.subject)
  const searching = filter.text.trim() !== ''
  useEffect(() => { if (focusId) document.getElementById(`pg-lesson-list-${focusId}`)?.scrollIntoView?.({ block: 'start' }) }, [focusId])
  const set = changes => setFilter({ ...filter, ...changes })
  const toggleCourse = slug => { const next = new Set(openCourses); if (!next.delete(slug)) next.add(slug); setOpenCourses(next) }
  const row = (lesson, place, extra) => <LessonRow key={`${place}:${lesson.id}`} lesson={lesson} place={place} extra={extra} skills={skillsText(lesson)} name={child.name}
    open={open === `${place}:${lesson.id}`} onToggle={() => setOpen(open === `${place}:${lesson.id}` ? null : `${place}:${lesson.id}`)} onPreview={setPreview} />
  return <div className="pg-stack" data-testid="progress-library">
    <section className="pg-card" aria-label="Tomorrow" data-testid="tomorrow">
      <h4>Next school day: {WEEKDAYS[isoWeekday(tomorrow.day) - 1]}, {longDate(tomorrow.day)}</h4>
      <p className="pg-muted">Our estimate from the plan{todaySteps.length ? `, if ${child.name} finishes today’s` : ''}. The real day is set when {child.name} opens it. Tap one to see what is in it.</p>
      {tomorrow.steps.some(s => s.lesson) ? <ol className="pg-list">{uniqueSteps(tomorrow.steps).map((s, i) => s.lesson
        ? row(s.lesson, 'next', [s.kind === 'review' ? `Review${s.skill ? `: ${skillName(s.skill)}` : ''}` : s.courseTitle, s.times > 1 ? `${s.times} times` : null].filter(Boolean).join(', '))
        : <li key={`off-${i}`} className="pg-off"><b>{s.title}</b><span className="pg-muted">Off screen</span></li>)}</ol>
        : <p>The plan has no lessons for that day yet. Add steps under Daily plans.</p>}
    </section>
    <div className="pg-search">
      <label className="pg-grow">Find a lesson<input type="search" value={filter.text} onChange={event => set({ text: event.target.value })} placeholder="Title or skill, like regrouping" /></label>
      <label>Subject<select value={filter.subject} onChange={event => set({ subject: event.target.value })}>
        <option value="">All subjects</option>{subjects.map(s => <option key={s} value={s}>{subjectName(s)}</option>)}</select></label>
      <label className="pg-check"><input type="checkbox" checked={filter.todo} onChange={event => set({ todo: event.target.checked })} /> Only lessons not done</label>
      <label className="pg-check"><input type="checkbox" checked={filter.all} onChange={event => set({ all: event.target.checked, subject: '' })} /> Include courses {child.name} does not have</label>
    </div>
    {!shown.length && <p className="pg-note" data-testid="library-empty">{searching || filter.todo || filter.subject ? 'No lesson matches. Try another word or clear the filters.' : `No courses yet. Assign some to ${child.name} and they show up here.`}</p>}
    {shown.map(group => <section key={group.subject} aria-label={group.name}>
      <h3 className="pg-subject">{group.name}</h3>
      {group.items.map(course => { const isOpen = searching || openCourses.has(course.slug); const done = course.lessons.filter(l => l.done).length
        return <div key={course.slug} className="pg-card pg-course" data-testid={`library-${course.slug}`}>
          <button type="button" className="pg-item" aria-expanded={isOpen} disabled={searching} onClick={() => toggleCourse(course.slug)}>
            <span className="pg-item-main"><b>{course.title}</b><span className="pg-muted">{searching ? `${course.shown.length} found` : `${course.lessons.length} lessons, ${done} done`}</span></span>
          </button>
          {isOpen && <ul className="pg-list">{course.shown.map(l => row(l, 'list'))}</ul>}
        </div> })}
    </section>)}
    {preview && <Suspense fallback={null}><LessonPreview lesson={preview} onClose={() => setPreview(null)} /></Suspense>}
  </div>
}

// The plan can hold one lesson twice (two mixed Math Facts sets): one row.
function uniqueSteps(steps) {
  const out = []
  for (const step of steps) {
    const same = step.lesson && out.find(s => s.lesson?.id === step.lesson.id)
    if (same) same.times++
    else out.push({ ...step, times: 1 })
  }
  return out
}

function LessonRow({ lesson, place, extra, skills, name, open, onToggle, onPreview }) {
  return <li id={`pg-lesson-${place}-${lesson.id}`} className="pg-lesson">
    <button type="button" className="pg-item" aria-expanded={open} onClick={onToggle} data-testid={`lesson-${place}-${lesson.slug}-${lesson.number}`}>
      <span className="pg-item-main"><b>{place === 'list' ? `${lesson.number}. ` : ''}{lesson.title}</b>
        <span className="pg-muted">{[extra, kindLabel(lesson.type), `about ${typicalMinutes(lesson.type)} min`].filter(Boolean).join(' · ')}</span>
        {skills && <span className="pg-muted pg-clip">{skills}</span>}</span>
      <span className={`pg-done${lesson.done ? ' is-done' : ''}`}>{lesson.done ? `✓ ${lesson.doneDay ? longDate(lesson.doneDay) : 'Done'}` : 'Not done'}</span>
    </button>
    {open && <Suspense fallback={<Skeleton />}><LessonKeyView lesson={lesson} name={name} onPreview={() => onPreview(lesson)} /></Suspense>}
  </li>
}
