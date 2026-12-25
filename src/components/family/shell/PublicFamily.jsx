import { useEffect, useRef, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { supabase } from '../../../supabaseClient'
import FamilySection from './FamilySection'
import { useAction } from './useAction'

// The Family section for a public account: FamilySection, with "Who is
// learning?" in place of its add-child form (first when there are no children)
// and each child's courses below. The courses are all that row security
// returns, which for a public account is the free ones.
export default function PublicFamily({ onSignOut }) {
  const { profiles, assignments, store } = useFamily()
  const { busy, error, run } = useAction()
  const [courses, setCourses] = useState(null)
  const [coursesFailed, setCoursesFailed] = useState(false)
  useEffect(() => {
    if (courses || coursesFailed) return undefined
    let live = true
    supabase.from('courses').select('id,slug,title,audience').order('sort_order')
      .then(({ data, error }) => { if (live) error || !data ? setCoursesFailed(true) : setCourses(data) }, () => { if (live) setCoursesFailed(true) })
    return () => { live = false }
  }, [courses, coursesFailed])
  const children = profiles.filter(p => p.role === 'child')
  const card = <WhoIsLearning courses={courses} failed={coursesFailed} onRetry={() => setCoursesFailed(false)} busy={busy} run={run} />
  return <>
    {!children.length && card}
    <FamilySection onSignOut={onSignOut} adder={children.length ? <>
      {card}
      {courses && <section className="family-courses" aria-labelledby="family-courses-heading">
        <h2 id="family-courses-heading">Courses</h2>
        {children.map(child => <fieldset key={child.id}>
          <legend>{child.name}</legend>
          <CourseTicks courses={courses} disabled={busy} isTicked={id => (assignments[child.id] || []).includes(id)}
            onTick={(id, ticked) => run(() => store.assign(child.id, id, ticked))} />
        </fieldset>)}
      </section>}
    </> : null} />
    {error && <p role="alert">{error}</p>}
  </>
}

function CourseTicks({ courses, isTicked, onTick, disabled }) {
  return <div className="family-courses">{courses.map(course => <label key={course.id}>
    <input type="checkbox" disabled={disabled} checked={isTicked(course.id)} onChange={event => onTick(course.id, event.target.checked)} />{course.title}
  </label>)}</div>
}

// A new child by nickname, with every course ticked to start.
function WhoIsLearning({ courses, failed, onRetry, busy, run }) {
  const { store } = useFamily()
  const [name, setName] = useState('')
  const [unticked, setUnticked] = useState([]) // courses left out of the next child
  const creating = useRef(false) // two taps can land before busy re-renders the Add button
  return <form className="login-form" aria-labelledby="who-is-learning-heading" onSubmit={event => { event.preventDefault()
    if (creating.current) return
    creating.current = true
    run(async () => {
      const picked = (courses || []).map(c => c.id).filter(id => !unticked.includes(id))
      const added = () => { setName(''); setUnticked([]) }
      try { await store.create(name, 'child', picked); added() }
      catch (err) { if (err.childAdded) added(); throw err }
    }).finally(() => { creating.current = false }) }}>
    <h2 id="who-is-learning-heading">Who is learning?</h2>
    <label htmlFor="child-nickname">Nickname</label><input id="child-nickname" maxLength={60} required value={name} onChange={event => setName(event.target.value)} />
    {failed && <div className="inline-notice" role="alert">We couldn’t load the courses. <button type="button" onClick={onRetry}>Try again</button></div>}
    <CourseTicks courses={courses || []} disabled={busy} isTicked={id => !unticked.includes(id)}
      onTick={(id, ticked) => setUnticked(ticked ? unticked.filter(other => other !== id) : [...unticked, id])} />
    <button disabled={busy || !courses}>Add</button>
  </form>
}
