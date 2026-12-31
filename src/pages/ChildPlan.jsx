import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { homeBaseDay } from '../lib/homeBaseDay'
import { chicagoDate } from '../lib/wallet'
import { planState, canStart, stepHref, stepForLesson, practiceCourses } from '../lib/dailyPlan'
import { supabase } from '../supabaseClient'
import { useQuery, queryData } from '../hooks/useQuery'
import { useLearnerSync } from '../hooks/useLearnerSync'
import { useFamily } from '../hooks/useFamily'
import { useWallet } from '../hooks/useWallet'
import WalletCard from '../components/wallet/WalletCard'
import LoadState from '../components/LoadState'
import AppHeader from '../components/AppHeader'
import EngagementStrip from '../components/kid/EngagementStrip'
import MyBooks, { LogBookStepButton } from '../components/kid/MyBooks'
import PaperStep from '../components/kid/PaperStep'
import PhotoOutbox from '../components/kid/PhotoOutbox'
import ReviewNotes from '../components/family/ReviewNotes'
import TimeBudgetCard from '../components/family/TimeBudgetCard'
import { stepForm } from '../lib/engagement'
import Lesson from './Lesson'
import Course from './Course'
import { feel } from '../lib/feedback'
import SoundToggle from '../components/kid/SoundToggle'

// Today's plan comes from daily_plan() (scripts/daily_plan_v2.sql): the
// subjects, titles and order are data, fixed when first opened that day.
export default function ChildPlan({ user }) {
  const { active, assignments } = useFamily()
  const wallet = useWallet()
  const { slug, number } = useParams()
  const [search] = useSearchParams()
  const fromPath = search.get('from') === 'path'
  const [day, setDay] = useState(chicagoDate)
  const [ticking, setTicking] = useState(null)
  const [tickError, setTickError] = useState(null)
  useEffect(() => {
    const check = () => setDay(chicagoDate())
    const timer = setInterval(check, 15000)
    window.addEventListener('focus', check)
    return () => { clearInterval(timer); window.removeEventListener('focus', check) }
  }, [])
  const load = useCallback(async () => {
    const [steps, courses] = await Promise.all([
      queryData(supabase.rpc('daily_plan', { p_profile_id: active.id })),
      queryData(supabase.from('courses').select('id,slug,title,audience').order('sort_order')),
    ])
    return { steps: steps || [], courses: courses || [] }
  }, [active.id])
  const [reload, setReload] = useState(0)
  const plan = useQuery([active.id, day, slug, number, reload].join('/'), load)
  useLearnerSync(plan.refresh, !slug && ticking == null)
  const steps = plan.data?.steps
  const state = planState(steps)
  // Remember only that this tab came from Home Base, for this profile and day.
  // Returning from a lesson normally removes the query string.
  const originKey = `from-base:${active.id}:${day}`
  const [returnKey, setReturnKey] = useState(() => {
    if (homeBaseDay(search)) return originKey
    try { return sessionStorage.getItem(originKey) ? originKey : null } catch { return null }
  })
  const fromBase = homeBaseDay(search, steps, returnKey === originKey)
  useEffect(() => {
    if (!homeBaseDay(search)) return
    try { sessionStorage.setItem(originKey, '1') } catch { /* current page still has its link */ }
  }, [originKey, search])
  const returnToBase = () => {
    setReturnKey(null)
    try { sessionStorage.removeItem(originKey) } catch { /* storage unavailable */ }
  }
  // Daily app time budget (parent setting, scripts/setup_reports.sql): the
  // friendly stop card once today's estimate reaches it. Fails soft when the
  // reports script has not run. OK hides it for the rest of the day.
  const [screenTime, setScreenTime] = useState(null)
  const budgetKey = `time-budget-ok:${active.id}:${day}`
  const [budgetOk, setBudgetOk] = useState(() => { try { return sessionStorage.getItem(budgetKey) === '1' } catch { return false } })
  useEffect(() => { try { setBudgetOk(sessionStorage.getItem(budgetKey) === '1') } catch { setBudgetOk(false) } }, [budgetKey])
  useEffect(() => {
    if (slug) return undefined
    let live = true
    Promise.resolve(supabase.rpc('child_screen_time_today', { p_profile_id: active.id }))
      .then(({ data, error }) => { if (live) setScreenTime(error ? null : data) }, () => { if (live) setScreenTime(null) })
    return () => { live = false }
  }, [active.id, day, slug, state.done])
  const closeBudget = () => { setBudgetOk(true); try { sessionStorage.setItem(budgetKey, '1') } catch { /* private mode */ } }
  const practice = steps ? practiceCourses(steps, plan.data.courses, assignments[active.id] || []) : []

  if (slug && steps) {
    // From the path (/path): today's next step still counts as that step;
    // any other kids lesson is unpaid extra practice that leaves the plan,
    // its order and the wallet alone.
    const planStep = number && stepForLesson(steps, slug, number)
    if (fromPath && number && !planStep) {
      if (!plan.data.courses.some(course => course.slug === slug && course.audience === 'kids')) return <Navigate to="/path" replace />
      return <Lesson key={`${day}/${slug}/${number}/path`} user={user} finishPlan={async () => ({ cents: 0, extra: true })} extraPractice exitTo="/path" />
    }
    if (state.complete) {
      if (!practice.some(course => course.slug === slug)) return <Navigate to="/" replace />
      if (!number) return <Course user={user} extraPractice />
      return <Lesson key={`${day}/${slug}/${number}/extra`} user={user} finishPlan={async () => ({ cents: 0, extra: true })} extraPractice />
    }
    const step = planStep
    if (!step) return <Navigate to="/" replace />
    const finish = async lessonId => {
      const [receipt] = await queryData(supabase.rpc('finish_daily_step', {
        p_profile_id: active.id, p_day: step.school_day, p_slot: step.slot, p_lesson_id: lessonId,
      }))
      if (receipt?.cents > 0 || receipt?.kind === 'custom') void wallet?.retry().catch(() => {})
      return receipt
    }
    return <Lesson key={`${step.school_day}/${step.slot}/${slug}/${number}`} user={user} finishPlan={finish} />
  }

  const tick = async step => {
    setTicking(step.slot); setTickError(null)
    try {
      const [receipt] = await queryData(supabase.rpc('finish_daily_step', { p_profile_id: active.id, p_day: step.school_day, p_slot: step.slot, p_lesson_id: null }))
      if (receipt?.cents > 0 || receipt?.kind === 'custom') void wallet?.retry().catch(() => {})
      feel('step')
      setReload(value => value + 1)
    } catch { feel('error'); setTickError('Couldn’t save that. Try again.') }
    finally { setTicking(null) }
  }

  return <div className="app-page"><AppHeader user={user} /><main className="dashboard-main plan-main">
    <div className="flex items-start justify-between gap-3"><h1 className="plan-heading">Today’s learning plan</h1><SoundToggle /></div>
    {fromBase && <nav aria-label="My day" className="flex flex-wrap items-center justify-between gap-3">
      <a className="path-link" href={fromBase.back} onClick={returnToBase} rel="noreferrer">← My day in Home Base</a>
      {fromBase.next && <a className="plan-start" href="#today-next">Next · {fromBase.next.title}</a>}
    </nav>}
    {screenTime && !budgetOk && <TimeBudgetCard budgetMinutes={screenTime.daily_minutes_budget} completedAt={screenTime.completed_at || []} name={active.name} onClose={closeBudget} />}
    <Link to="/path" className="path-link"><span aria-hidden="true">🗺️</span> My path</Link>
    <MyBooks client={supabase} profile={active} />
    <EngagementStrip client={supabase} profile={active} refresh={`${day}/${state.done}`} />
    {plan.loading || plan.error ? <LoadState loading={plan.loading} message={plan.loading ? 'Loading your plan…' : 'Couldn’t load your daily plan.'} onRetry={plan.retry} />
      : steps.length === 0 ? <section className="state-card"><h2>No plan today</h2><p>Ask a grown-up to set up your plan.</p></section> : <>
      <div className="plan-progress" aria-live="polite">
        <span data-testid="plan-progress">{state.done} of {state.total} done</span>
        <div className="plan-progress-bar" role="progressbar" aria-label="Today’s plan" aria-valuenow={state.done} aria-valuemin={0} aria-valuemax={state.total}>
          <span style={{ width: `${state.total ? state.done / state.total * 100 : 0}%` }} />
        </div>
      </div>
      {state.complete && <section className="plan-complete" aria-labelledby="plan-complete-heading">
        <p className="plan-complete-star" aria-hidden="true">🌟</p>
        <h2 id="plan-complete-heading">Daily plan complete!</h2>
        <p>Great work today. Extra practice is just for fun and earns no money.</p>
        {practice.length > 0 && <div className="plan-practice">{practice.map(course =>
          <Link key={course.slug} className="plan-practice-link" to={`/course/${course.slug}`}>Practice {course.title}</Link>)}</div>}
      </section>}
      {state.onlyFree && <section className="plan-complete is-soft"><h2>Great work!</h2>
        <p>Only “{state.next.label}” is left. Do some of it now, or come back to it tomorrow.</p></section>}
      {tickError && <p role="alert" className="inline-notice">{tickError}</p>}
      <PhotoOutbox client={supabase} send={[active.id]} />
      <ol className="plan-list">{steps.map((step, i) => {
        const startable = canStart(step, state)
        const isNext = startable && step === state.next
        const href = stepHref(step)
        const status = step.completed ? 'is-done' : step.skipped ? 'is-skipped' : startable ? 'is-open' : 'is-locked'
        return <li id={isNext ? "today-next" : undefined} className={`plan-step ${status} ${isNext ? 'is-next' : ''}`} key={step.slot}>
          <span className="plan-step-mark" aria-hidden="true">{step.completed ? '✓' : step.kind === 'offline' ? '✎' : i + 1}</span>
          <div className="plan-step-text">
            <span className="plan-step-label">{step.label}{step.paid && <span className="plan-coin" title="Earns money" aria-label="Earns money"> 🪙</span>}</span>
            <h2>{step.title}</h2>
            {step.free && !step.completed && !step.skipped && <p className="plan-step-free">Any time today</p>}
            {step.note && !step.completed && <p className="plan-step-note">{step.note}</p>}
          </div>
          <div className="plan-step-action">
            {step.completed ? step.kind === 'offline' && stepForm(step) !== 'reading_log'
              ? <div className="pp-stepactions"><span className="plan-status">Done</span><PaperStep key={step.school_day} client={supabase} profile={active} step={step} disabled={ticking != null} /></div>
              : <span className="plan-status">Done</span>
              : step.skipped ? <span className="plan-status">Skipped today</span>
              : !startable ? <span className="plan-status">Up next</span>
              : stepForm(step) === 'reading_log' ? <LogBookStepButton client={supabase} profile={active} disabled={ticking != null} busy={ticking === step.slot} onDone={() => tick(step)} />
              : step.kind === 'offline' ? <div className="pp-stepactions">
                <button className="plan-tick" disabled={ticking != null} onClick={() => tick(step)}>{ticking === step.slot ? 'Saving…' : 'I did it'}</button>
                <PaperStep key={step.school_day} client={supabase} profile={active} step={step} disabled={ticking != null} onDone={() => tick(step)} />
              </div>
              : href ? <Link className={isNext ? 'plan-start' : 'plan-start is-secondary'} to={href}>Start</Link>
              : <span className="plan-status">Not ready</span>}
          </div>
        </li>
      })}</ol>
    </>}
    <div className="mb-6"><ReviewNotes client={supabase} profile={active} /></div>
    <WalletCard profile={active} />
  </main></div>
}
