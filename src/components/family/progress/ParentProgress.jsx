import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { useQuery } from '../../../hooks/useQuery'
import { useVisibleRefresh } from '../../../hooks/useLearnerSync'
import { semesterFor, lessonSkills } from '../../../lib/parentProgress'
import { skillIndex } from '../../../lib/skills'
import { loadProgress } from './progressApi'
import { Skeleton, Problem } from './parts'
import PaceTab from './PaceTab'
import './progress.css'

const SkillsTab = lazy(() => import('./SkillsTab'))
const LibraryTab = lazy(() => import('./LibraryTab'))

const TABS = [['courses', 'Courses and pace'], ['skills', 'Skills'], ['library', 'Lesson library']]

// Parent page section: where a child is in each course and whether it will be
// finished in time, every skill with its story, and every lesson with its
// answers. `client` is the Supabase client; `profiles` are the children on a
// daily plan. Mount only while parent controls are unlocked (the same contract
// as report/ParentReport.jsx).
export default function ParentProgress({ client, profiles }) {
  const [childId, setChildId] = useState(null)
  if (!profiles?.length) return null
  const child = profiles.find(p => p.id === childId) || profiles[0]
  return <section className="parent-progress" aria-labelledby="progress-heading" data-testid="parent-progress">
    <header className="pg-head">
      <h2 id="progress-heading">Progress</h2>
      <p className="pg-muted">Where {child.name} is in each subject, what comes next, and the answers.</p>
    </header>
    {profiles.length > 1 && <div className="pg-pills" role="group" aria-label="Whose progress">
      {profiles.map(p => <button key={p.id} type="button" className="pg-pill" aria-pressed={p.id === child.id} onClick={() => setChildId(p.id)}>{p.name}</button>)}
    </div>}
    <ChildProgress key={child.id} client={client} child={child} />
  </section>
}

function ChildProgress({ client, child }) {
  const [tab, setTab] = useState('courses')
  const [focus, setFocus] = useState(null) // a lesson another tab asked the library to open
  const [dates, setDates] = useState(null) // semester dates changed on this visit
  const read = useCallback(() => loadProgress(client, child.id), [client, child.id])
  const load = useQuery(child.id, read)
  useVisibleRefresh(load.refresh)
  const data = load.data
  const names = useMemo(() => skillIndex(data?.map), [data])
  const skillsByLesson = useMemo(() => lessonSkills(data?.map), [data])
  const view = data && {
    ...data, child, client, semester: dates || semesterFor(data.settings, data.today), readingStart: data.settings?.reading_start || 0,
    skillName: id => names.get(id)?.name || id, skillsFor: lesson => skillsByLesson[`${lesson.slug}:${lesson.number}`] || [],
  }
  const openLesson = lesson => { setFocus({ slug: lesson.slug, number: lesson.number }); setTab('library') }
  const pick = id => { setTab(id); setFocus(null) }
  const onKey = event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    const next = TABS[(TABS.findIndex(([id]) => id === tab) + step + TABS.length) % TABS.length][0]
    pick(next)
    document.getElementById(`pg-tab-${next}`)?.focus()
  }
  return <>
    <div className="pg-tabs" role="tablist" aria-label="Progress sections" onKeyDown={onKey}>
      {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`pg-tab-${id}`} aria-selected={tab === id} aria-controls="pg-panel" tabIndex={tab === id ? 0 : -1}
        className="pg-tab" onClick={() => pick(id)}>{label}</button>)}
    </div>
    <div id="pg-panel" role="tabpanel" aria-labelledby={`pg-tab-${tab}`} className="pg-panel">
      {load.loading ? <Skeleton rows={4} label="Loading progress…" />
        : load.error ? <Problem message="Could not load progress. Please try again." onRetry={load.retry} />
        : <Suspense fallback={<Skeleton rows={4} />}>
          {tab === 'courses' && <PaceTab view={view} onDates={setDates} onOpenLesson={openLesson} />}
          {tab === 'skills' && <SkillsTab view={view} onOpenLesson={openLesson} />}
          {tab === 'library' && <LibraryTab key={focus ? `${focus.slug}:${focus.number}` : 'all'} view={view} focus={focus} />}
        </Suspense>}
    </div>
  </>
}
