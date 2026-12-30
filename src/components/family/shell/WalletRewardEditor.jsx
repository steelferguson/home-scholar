import { useCallback, useId, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { queryData, useQuery } from '../../../hooks/useQuery'
import { formatCents } from '../../../lib/wallet'
import { parseWalletReward } from '../../../lib/walletReward'
import { supabase } from '../../../supabaseClient'
import { useAction } from './useAction'

const loadCourses = () => queryData(supabase.from('courses').select('id,title').order('title'))

export default function WalletRewardEditor({ child }) {
  const [open, setOpen] = useState(false)
  return <section aria-label={`Assign rewards for ${child.name}`}>
    <button type="button" className="pd-button" data-money-tour="award" aria-expanded={open} onClick={() => setOpen(!open)}>
      Assign money or stars
    </button>
    {open && <Editor child={child} />}
  </section>
}

function Editor({ child }) {
  const { store } = useFamily()
  const fields = useId()
  const [scope, setScope] = useState('step')
  const [course, setCourse] = useState('')
  const [stepId, setStep] = useState('')
  const [lessonId, setLesson] = useState('')
  const [notice, setNotice] = useState('')
  const { busy, error, run } = useAction()
  const loadRewards = useCallback(() => queryData(supabase.rpc('wallet_reward_settings', { p_profile_id: child.id })), [child.id])
  const loads = useQuery(`wallet-rewards-${child.id}`, loadRewards)
  const courses = useQuery('wallet-reward-courses', loadCourses)
  const loadLessons = useCallback(() => course
    ? queryData(supabase.from('lessons').select('id,title,lesson_number').eq('course_id', course).order('lesson_number'))
    : [], [course])
  const lessons = useQuery(course, loadLessons)

  const steps = loads.data?.steps || []
  const assigned = loads.data?.lessons || []
  const chosen = scope === 'step' ? steps.find(item => item.id === stepId)
    : assigned.find(item => item.id === lessonId) || lessons.data?.find(item => item.id === lessonId)
  const stamp = scope === 'step' ? stepId : lessonId

  async function save({ dollars, points, password, remove }) {
    const { cents, stars } = remove ? { cents: null, stars: null } : parseWalletReward(dollars, points)
    await store.unlock(password)
    const target = scope === 'step' ? { p_step_id: stepId } : { p_lesson_id: lessonId }
    const { error: failed } = await supabase.rpc(scope === 'step' ? 'set_wallet_step_reward' : 'set_wallet_lesson_reward', {
      p_profile_id: child.id, ...target, p_cents: cents, p_stars: stars,
    })
    if (failed) throw new Error('Could not save the reward. Check the activity is still available and try again.')
    setNotice(remove ? 'Reward removed.' : 'Reward saved.')
    loads.retry()
  }

  if (loads.loading) return <p role="status">Loading rewards…</p>
  if (loads.error) return <p role="alert">Could not load rewards. <button type="button" onClick={loads.retry}>Try again</button></p>
  return <div className="money-award">
    <label>Reward for
      <select value={scope} onChange={event => { setScope(event.target.value); setNotice('') }} disabled={busy}>
        <option value="step">An activity in today’s plan</option>
        <option value="lesson">A specific lesson</option>
      </select>
    </label>
    {scope === 'step' && <label>Today’s activity
      <select value={stepId} onChange={event => { setStep(event.target.value); setNotice('') }} disabled={busy || !steps.length}>
        <option value="">{steps.length ? 'Choose an activity' : 'No unfinished activities in today’s saved plan'}</option>
        {steps.map(step => <option key={step.id} value={step.id}>{step.slot}. {step.title}</option>)}
      </select>
    </label>}
    {scope === 'lesson' && <>
      <div className="money-field">
        <label htmlFor={fields + '-course'}>Course</label>
        <select id={fields + '-course'} value={course} onChange={event => { setCourse(event.target.value); setLesson(''); setNotice('') }} disabled={busy || courses.loading || courses.error}>
          <option value="">Choose a course</option>
          {(courses.data || []).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </div>
      {courses.error && <p role="alert">Could not load courses. <button type="button" onClick={courses.retry}>Try again</button></p>}
      {course && <div className="money-field">
        <label htmlFor={fields + '-lesson'}>Lesson</label>
        <select id={fields + '-lesson'} value={lessonId} onChange={event => { setLesson(event.target.value); setNotice('') }} disabled={busy || lessons.loading || lessons.error}>
          <option value="">{lessons.loading ? 'Loading lessons…' : 'Choose a lesson'}</option>
          {(lessons.data || []).map(item => <option key={item.id} value={item.id}>{item.lesson_number}. {item.title}</option>)}
        </select>
      </div>}
      {course && lessons.error && <p role="alert">Could not load lessons. <button type="button" onClick={lessons.retry}>Try again</button></p>}
      {assigned.length > 0 && <label>Previously assigned lessons
        <select value={assigned.some(item => item.id === lessonId) ? lessonId : ''} onChange={event => { setCourse(''); setLesson(event.target.value); setNotice('') }} disabled={busy}>
          <option value="">Choose a saved reward</option>
          {assigned.map(item => <option key={item.id} value={item.id}>{item.title}{item.awarded ? ' (earned)' : ''}</option>)}
        </select>
      </label>}
      <p>A lesson reward is earned once. It applies when the lesson is completed through the daily plan or free choice.</p>
    </>}
    {chosen && <RewardForm key={`${scope}/${stamp}/${chosen.cents}/${chosen.stars}`} item={chosen} busy={busy}
      save={fields => { setNotice(''); run(() => save(fields)) }} />}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function RewardForm({ item, busy, save }) {
  const removable = item.cents != null || item.stars != null
  return <form className="money-adjust" onSubmit={event => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    form.elements.password.value = ''
    save({ dollars: data.get('dollars'), points: data.get('stars'), password: data.get('password'),
      remove: event.nativeEvent.submitter?.value === 'remove' })
  }}>
    <strong>{item.title}</strong>
    {item.awarded ? <p>This child has already earned this lesson’s reward.</p> : <>
      <label>Money in dollars
        <input name="dollars" inputMode="decimal" autoComplete="off" maxLength={8}
          defaultValue={item.cents == null ? '' : formatCents(item.cents).slice(1)} disabled={busy} />
      </label>
      <label>Home Base stars
        <input name="stars" type="number" min="0" max="50" step="1" defaultValue={item.stars ?? ''} disabled={busy} />
      </label>
      <p>A blank money amount keeps Scholar’s usual rate. Stars appear in Home Base after the wallet is linked and refreshed.</p>
    </>}
    <label>Confirm your parent password
      <input name="password" type="password" autoComplete="current-password" required disabled={busy} />
    </label>
    {!item.awarded && <button type="submit" disabled={busy}>Save reward</button>}
    {removable && <button type="submit" value="remove" disabled={busy}>Remove assignment</button>}
  </form>
}
