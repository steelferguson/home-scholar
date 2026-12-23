import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useFamily } from '../../hooks/useFamily'
import { stop } from '../../lib/playbackStore'
import Brand from '../Brand'
import { supabase } from '../../supabaseClient'
import { sendParentPasswordLink } from '../../lib/authStore'
import { useWallet } from '../../hooks/useWallet'
import { formatCents, entryLabel } from '../../lib/wallet'
import { isPlanned } from '../../lib/courseAccess'
import PlanEditor from './PlanEditor'
import ReviewQueue from './ReviewQueue'
import FluencyCheck from './FluencyCheck'
import ParentReport from './report/ParentReport'
import CheckpointResults from './CheckpointResults'

function CourseTicks({ courses, isTicked, onTick, disabled }) {
  return <div className="family-courses">{courses.map(course => <label key={course.id}>
    <input type="checkbox" disabled={disabled} checked={isTicked(course.id)} onChange={event => onTick(course.id, event.target.checked)} />{course.title}
  </label>)}</div>
}

export default function ParentPage({ user, onSignOut }) {
  const { profiles, assignments, active, isFamily, unlocked, loading, error: loadError, store } = useFamily()
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [unticked, setUnticked] = useState([]) // free courses left out of the next child
  const [error, setError] = useState(null)
  const [emailSent, setEmailSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const creating = useRef(false) // two taps can land before busy re-renders the Add button
  const [adjusting, setAdjusting] = useState({}) // profileId -> { cents, reason }
  const [deleting, setDeleting] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const wallet = useWallet()
  const navigate = useNavigate()
  const children = profiles.filter(p => p.role === 'child')
  const planned = children.filter(child => isPlanned(child, isFamily))
  const [courses, setCourses] = useState(null)
  const [coursesFailed, setCoursesFailed] = useState(false)
  useEffect(() => {
    if (!unlocked || (isFamily && !planned.length) || courses || coursesFailed) return
    let live = true
    supabase.from('courses').select('id,slug,title,audience').order('sort_order')
      .then(({ data, error }) => { if (live) error || !data ? setCoursesFailed(true) : setCourses(data) }, () => { if (live) setCoursesFailed(true) })
    return () => { live = false }
  }, [unlocked, isFamily, planned.length, courses, coursesFailed])
  const run = async action => {
    setBusy(true); setError(null)
    try { await action() } catch (err) { setError(err.message || 'Please try again.') }
    finally { setBusy(false) }
  }
  // Public accounts add a child here; the free courses (all row security returns) start ticked.
  const whoIsLearning = <form className="login-form" aria-labelledby="who-is-learning-heading" onSubmit={event => { event.preventDefault()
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
    {coursesFailed && <div className="inline-notice" role="alert">We couldn’t load the courses. <button type="button" onClick={() => setCoursesFailed(false)}>Try again</button></div>}
    <CourseTicks courses={courses || []} disabled={busy} isTicked={id => !unticked.includes(id)}
      onTick={(id, ticked) => setUnticked(ticked ? unticked.filter(other => other !== id) : [...unticked, id])} />
    <button disabled={busy || !courses}>Add</button>
  </form>
  return <main className="login-page"><section className="login-content family-panel">
    <Brand large />
    <h1>{unlocked ? 'Family profiles' : 'Parent access'}</h1>
    {loading ? <p role="status">Loading your family…</p> : loadError ? <><p role="alert">{loadError}</p><button onClick={() => store.load()}>Try again</button></> : !unlocked ? <>
      <p>Enter your family account password to open parent controls.</p>
      <form className="login-form" onSubmit={event => { event.preventDefault(); const entered = password; setPassword(''); run(() => store.unlock(entered)) }}>
        <label htmlFor="parent-password">Parent password</label>
        <input id="parent-password" type="password" autoComplete="off" required value={password} onChange={event => setPassword(event.target.value)} />
        <button disabled={busy}>{busy ? 'Checking…' : 'Unlock parent controls'}</button>
      </form>
      <p>Signed in with Google, or forgot your password? Set a parent password using a link sent to your account’s email.</p>
      <button disabled={busy || emailSent} onClick={() => run(async () => {
        await sendParentPasswordLink(supabase, user.email, window.location.origin)
        setEmailSent(true)
      })}>{emailSent ? 'Email requested' : 'Email me a password setup link'}</button>
      {emailSent && <p role="status">Check your account’s email and open the link to set your password. Then return here and enter it to unlock parent controls. If the link has expired, reopen this page to request another.</p>}
    </> : <>
      {!isFamily && !children.length && whoIsLearning}
      <p>Choose who will use this iPad. Kids can switch between child profiles themselves.</p>
      <div className="family-profiles">{profiles.map(profile => <button key={profile.id} disabled={busy} onClick={() => run(() => {
        stop(); store.select(profile.id); navigate('/', { replace: true })
      })}>{profile.name}<span>{profile.role === 'parent' ? 'Parent' : 'Child'}</span></button>)}</div>
      {isFamily ? <form className="login-form" onSubmit={event => { event.preventDefault(); run(async () => { await store.create(name); setName('') }) }}>
        <label htmlFor="child-name">Nickname</label><input id="child-name" maxLength={60} required value={name} onChange={event => setName(event.target.value)} />
        <button disabled={busy}>Add child</button>
      </form> : children.length > 0 && <>
        {whoIsLearning}
        {courses && <section className="family-courses" aria-labelledby="family-courses-heading">
          <h2 id="family-courses-heading">Courses</h2>
          {children.map(child => <fieldset key={child.id}>
            <legend>{child.name}</legend>
            <CourseTicks courses={courses} disabled={busy} isTicked={id => (assignments[child.id] || []).includes(id)}
              onTick={(id, ticked) => run(() => store.assign(child.id, id, ticked))} />
          </fieldset>)}
        </section>}
      </>}
      {!profiles.some(p => p.role === 'parent') && <button disabled={busy} onClick={() => run(() => store.create('Parent', 'parent'))}>Create parent profile</button>}
      {isFamily && children.length > 0 && wallet && <section className="family-money" aria-labelledby="family-money-heading">
        <h2 id="family-money-heading">Money</h2>
        <p>In a daily plan, each Math Facts set earns 10¢; the other plan steps are unpaid, and so is extra practice. Zinc can choose any course and earn 10¢ per math set or new lesson and 5¢ per repeated lesson, up to 50¢ a day. Change a balance here with a reason.</p>
        {wallet.error && <p role="alert">{wallet.error} <button onClick={wallet.retry}>Try again</button></p>}
        {children.map(child => { const sum = wallet.summaryOf(child.id); const draft = adjusting[child.id] || { cents: '', reason: '' }
          const setDraft = changes => setAdjusting({ ...adjusting, [child.id]: { ...draft, ...changes } })
          return <fieldset key={child.id}>
            <legend>{child.name}</legend>
            <div className="money-row"><span>Balance</span><strong data-testid={`balance-${child.name}`}>{wallet.loading ? '…' : formatCents(sum.balance)}</strong></div>
            <div className="money-row"><span>Earned today</span><span>{sum.earnedToday}¢ of {sum.cap}¢</span></div>
            <form className="money-adjust" onSubmit={event => { event.preventDefault(); run(async () => { await wallet.adjust(child.id, Number(draft.cents), draft.reason); setDraft({ cents: '', reason: '' }) }) }}>
              <label htmlFor={`cents-${child.id}`}>Change (cents, minus to take away)</label>
              <input id={`cents-${child.id}`} type="number" step="1" required value={draft.cents} onChange={event => setDraft({ cents: event.target.value })} placeholder="25 or -10" />
              <label htmlFor={`reason-${child.id}`}>Reason</label>
              <input id={`reason-${child.id}`} maxLength={120} required value={draft.reason} onChange={event => setDraft({ reason: event.target.value })} placeholder="Why" />
              <button disabled={busy}>Adjust {child.name}’s balance</button>
            </form>
            {(wallet.entries[child.id] || []).slice(0, 5).map(entry => <div className="money-row money-entry" key={entry.id}><span>{entryLabel(entry)}</span><span>{entry.cents > 0 ? '+' : ''}{entry.cents}¢</span></div>)}
          </fieldset> })}
      </section>}
      {planned.length > 0 && courses && <section className="family-plan" aria-labelledby="family-plan-heading">
        <h2 id="family-plan-heading">Daily plans</h2>
        <p>Each child’s day is built from a plan template the first time it is opened. Coins (🪙) mark steps that pay.</p>
        {planned.map(child => <PlanEditor key={child.id} child={child} courses={courses} />)}
      </section>}
      {isFamily && children.length > 0 && <FluencyCheck client={supabase} profiles={children} />}
      {isFamily && children.length > 0 && <ReviewQueue client={supabase} profiles={children} />}
      {planned.length > 0 && <ParentReport client={supabase} profiles={planned} />}
      {isFamily && children.length > 0 && <CheckpointResults client={supabase} profiles={children} />}
      {isFamily && <Link className="quiet-button" to="/parent/print">Printables: worksheets, spelling, handwriting, reading and plan sheets</Link>}
      {!isFamily && <form className="login-form" aria-labelledby="your-account-heading" onSubmit={event => { event.preventDefault()
        const entered = deletePassword; setDeletePassword(''); run(async () => { stop(); await store.deleteAccount(entered) }) }}>
        <h2 id="your-account-heading">Your account</h2>
        {!deleting ? <button type="button" disabled={busy} onClick={() => setDeleting(true)}>Delete account</button> : <>
          <p>This deletes your account, every child and all progress. It cannot be undone.</p>
          <label htmlFor="delete-password">Password</label>
          <input id="delete-password" type="password" autoComplete="off" required value={deletePassword} onChange={event => setDeletePassword(event.target.value)} />
          <p>Signed in with Google? Lock parent controls, then use the password setup link first.</p>
          <button disabled={busy}>Delete everything</button>
          <button type="button" className="quiet-button" disabled={busy} onClick={() => { setDeleting(false); setDeletePassword(''); setError(null) }}>Cancel</button>
        </>}
      </form>}
      <button className="quiet-button" onClick={() => { stop(); store.lock() }}>Lock parent controls</button>
      <button className="quiet-button" disabled={busy} onClick={() => run(async () => { if (!store.getSnapshot().unlocked) throw new Error('Parent sign-in required.'); await onSignOut() })}>Sign out of family account</button>
    </>}
    {error && <p role="alert">{error}</p>}
    {active && <Link to="/" onClick={() => { if (active.role === 'child') store.lock() }}>Back to {active.name}’s courses</Link>}
    {unlocked && <nav className="parent-links" aria-label="Privacy and help"><a className="quiet-button" href="/privacy.html">Privacy</a><a className="quiet-button" href="/support.html">Help</a></nav>}
  </section></main>
}
