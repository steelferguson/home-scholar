import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AddWorksheet, WorksheetLink } from './Worksheet'
import PlanDays from './PlanDays'
import { supabase } from '../../supabaseClient'
import { queryData } from '../../hooks/useQuery'
import { semesterFor } from '../../lib/parentProgress'
import { planVerdict, weekMinutes } from '../../lib/planPace'
import { TIMES_TABLES, hasTimesTables, swapInTimesTables, timesTablesReady } from '../../lib/timesTables'
import { loadProgress } from './progress/progressApi'
import {
  SLOT_KINDS, KIND_LABELS, PAY_RULE, WEEKDAY_NAMES, canPay, newSlot, changeKind, moveSlot, slotProblem,
  fromTemplateRows, toTemplateJson, describeSlot, weekdayRotation, PRACTICE_PARTNERS, rotationCourses, isGroup,
} from '../../lib/dailyPlan'

// Config without a rotation pair (or without any key).
const withoutKey = (config, key) => { const next = { ...config }; delete next[key]; return next }
const underReview = step => step.review_state === 'pending' || step.review_state === 'correction'
function unpair(config, slug) {
  if (!config.pairs?.[slug]) return config
  const pairs = { ...config.pairs }
  delete pairs[slug]
  return Object.keys(pairs).length ? { ...config, pairs } : withoutKey(config, 'pairs')
}
// Take a course out of a rotation: its own entries, and out of any group
// (a group left empty goes).
function dropCourse(config, slug) {
  const courses = (config.courses || []).map(entry => isGroup(entry) ? entry.filter(s => s !== slug) : entry)
    .filter(entry => isGroup(entry) ? entry.length > 0 : entry !== slug)
  return unpair({ ...config, courses }, slug)
}

// Parent controls for one child's daily plan: the template (from tomorrow, or
// today after "Rebuild"), the any-order setting, and today-only skips.
// startOpen: opened from Today's times tables suggestion.
export default function PlanEditor({ child, courses, startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const [resetting, setResetting] = useState(false)
  const [swapped, setSwapped] = useState(false) // Times Tables just went in
  const [pace, setPace] = useState(null) // { data } from the Progress section, or { failed }
  const swapCard = useRef(null)
  const [slots, setSlots] = useState(null)
  const [isDefault, setIsDefault] = useState(false)
  const [anyOrder, setAnyOrder] = useState(false)
  const [today, setToday] = useState([])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [addKind, setAddKind] = useState('next_lesson')
  const id = child.id

  const load = useCallback(async () => {
    const [rows, steps] = await Promise.all([
      queryData(supabase.rpc('plan_template', { p_profile_id: id })),
      queryData(supabase.rpc('daily_plan_with_review', { p_profile_id: id })),
    ])
    setSlots(fromTemplateRows(rows || []))
    setIsDefault(Boolean(rows?.[0]?.is_default))
    setAnyOrder(Boolean(rows?.[0]?.any_order))
    setToday(steps || [])
    setDirty(false); setResetting(false)
  }, [id])

  useEffect(() => {
    if (!open || slots) return
    let live = true
    load().catch(() => { if (live) setError('Could not load the plan. Please try again.') })
    return () => { live = false }
  }, [open, slots, load])

  // His progress and the skill map, for the pace line. The editor works without them.
  useEffect(() => {
    if (!open || pace) return
    let live = true
    loadProgress(supabase, id).then(data => { if (live) setPace({ data }) }, () => { if (live) setPace({ failed: true }) })
    return () => { live = false }
  }, [open, pace, id])
  const verdict = useMemo(() => {
    if (!pace?.data || !slots || slots.some(slotProblem)) return null
    const { data } = pace
    return planVerdict({ courses: data.courses, slots: toTemplateJson(slots), map: data.map, semester: semesterFor(data.settings, data.today), today: data.today,
      readingStart: data.settings?.reading_start || 0, todayBuilt: today.length > 0 })
  }, [pace, slots, today])
  const known = new Set(courses.map(course => course.slug))
  const minutes = slots ? weekMinutes(slots, slug => known.has(slug)) : []
  const offerTimes = Boolean(slots) && known.has(TIMES_TABLES) && timesTablesReady(pace?.data?.progress) && !hasTimesTables(slots) && Boolean(swapInTimesTables(slots))
  useEffect(() => { if (startOpen && offerTimes) swapCard.current?.scrollIntoView({ block: 'center' }) }, [startOpen, offerTimes])

  const run = async (action, done) => {
    setBusy(true); setError(null); setMessage(null)
    try { await action(); if (done) setMessage(done) } catch (err) { setError(err.message || 'Please try again.') }
    finally { setBusy(false) }
  }
  const rpc = async (name, args) => {
    const { data, error: failed } = await supabase.rpc(name, { p_profile_id: id, ...args })
    if (failed) throw new Error(failed.message || 'Could not save. Please try again.')
    return data
  }
  const edit = (index, slot) => { setSlots(slots.map((s, i) => i === index ? slot : s)); setDirty(true) }
  const setConfig = (index, changes) => edit(index, { ...slots[index], config: { ...slots[index].config, ...changes } })
  const replaceConfig = (index, config) => edit(index, { ...slots[index], config })
  const problems = (slots || []).map(slotProblem)
  const canSave = dirty && !problems.some(Boolean) && slots.length > 0
  const save = () => run(async () => { await rpc('save_plan_template', { p_slots: toTemplateJson(slots) }); await load() }, 'Template saved. It starts tomorrow.')
  const hasReviews = today.some(underReview)
  const canSkip = today.some(step => !step.completed && !step.skipped && !underReview(step))
  const kidsCourses = courses.filter(course => course.audience === 'kids')
  const courseChoices = kidsCourses.length ? kidsCourses : courses
  const courseOptions = current => {
    const list = courseChoices.some(c => c.slug === current) || !current ? courseChoices : [...courseChoices, { slug: current, title: `${current} (not added yet)` }]
    return list.map(course => <option key={course.slug} value={course.slug}>{course.title}</option>)
  }

  return <fieldset className="plan-editor">
    <legend>{child.name}</legend>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? `Hide ${child.name}’s plan` : `Edit ${child.name}’s plan`}</button>
    {open && !slots && !error && <p role="status">Loading plan…</p>}
    {open && slots && <>
      <PlanDays slots={slots} courses={courses} busy={busy} canSave={canSave} save={save}
        edit={(i, s) => { setMessage(null); setError(null); edit(i, s) }} message={error ? 'Check the error below.' : (!dirty && message?.startsWith('Template saved') ? 'Weekly schedule saved.' : null)} />
      <h3>Today</h3>
      {today.length === 0 ? <p className="plan-slot-note">Nothing in today’s plan.</p> : today.map(step =>
        <div className="plan-today-row" key={step.slot} data-testid={`today-${child.name}-${step.slot}`}>
          <span className={step.skipped ? 'is-muted' : ''}>{step.slot}. {step.label}: {step.title}{step.paid ? ' (paid)' : ''}{step.completed ? ' (done)' : step.skipped ? ' (skipped)' : ''}</span>
          {underReview(step) && <span>{step.review_state === 'pending' ? 'Waiting for review' : 'Returned for correction'}</span>}
          {!step.completed && !underReview(step) && <button type="button" disabled={busy} onClick={() => run(async () => { await rpc('skip_plan_step', { p_slot: step.slot, p_skipped: !step.skipped }); await load() })}>
            {step.skipped ? 'Undo skip' : 'Skip today'}</button>}
        </div>)}
      {hasReviews && <p className="plan-slot-note">Skipping or rebuilding keeps work waiting for review or correction. Check it on the Today page.</p>}
      <div className="plan-actions">
        <button type="button" disabled={busy || !canSkip} onClick={() => run(async () => {
          await rpc('skip_plan_step', { p_slot: null, p_skipped: true })
          await load()
        }, 'Skipped available steps for today.')}>{hasReviews ? 'Skip other steps today' : 'Skip the rest of today'}</button>
        <button type="button" disabled={busy || dirty} onClick={() => run(async () => { await rpc('rebuild_today_plan'); await load() }, 'Today’s unfinished steps were rebuilt from the template.')}>Rebuild today from the template</button>
      </div>
      {dirty && <p className="plan-slot-note">Save the template first to rebuild today with it.</p>}

      <label className="plan-check"><input type="checkbox" checked={anyOrder} disabled={busy}
        onChange={event => { const value = event.target.checked; run(async () => { await rpc('set_plan_any_order', { p_any_order: value }); setAnyOrder(value); setToday(today.map(s => ({ ...s, any_order: value }))) }, value ? 'Steps can be done in any order.' : 'Steps unlock in order.') }} />
        Let {child.name} do steps in any order</label>

      {offerTimes && <div className="plan-suggest" ref={swapCard} data-testid={`times-${child.name}`}>
        <h3>{child.name} is ready for times tables</h3>
        <p>Adding and taking away to 20 are mastered. This swaps the last Math Facts set of the day for the next Times Tables lesson: 14 lessons, one a day, starting with times 2. It pays like the set it replaces.</p>
        <button type="button" disabled={busy || dirty} onClick={() => run(async () => { await rpc('save_plan_template', { p_slots: toTemplateJson(swapInTimesTables(slots)) }); await load(); setSwapped(true) })}>Swap in Times Tables</button>
        {dirty && <p className="plan-slot-note">Save or discard your other changes first.</p>}
      </div>}

      {swapped && hasTimesTables(slots) && <p className="plan-suggest" role="status">Times Tables is in the plan. It starts tomorrow.</p>}

      <h3>Plan template {isDefault && !dirty ? '(the recommended plan)' : ''}</h3>
      <p className="plan-slot-note">Changes start tomorrow, or today after “Rebuild today”. Courses not added yet are skipped until they exist.</p>
      <div className="plan-summary" data-testid={`plan-summary-${child.name}`}>
        <h4>Weekday minutes in the app</h4>
        <dl>{minutes.map((day, i) => <div key={i}><dt>{WEEKDAY_NAMES[i]}</dt><dd>{day.minutes}</dd></div>)}</dl>
        <p className="plan-slot-note">About, for a day with every step done.{minutes[0]?.review > 0 ? ` A review adds about ${minutes[0].review} when one is due.` : ''} Off-screen cards{slots.some(s => s.config?.once === true) ? ' and the one-time check-up' : ''} are not counted.</p>
        <p role="status" className={`plan-verdict ${verdict && !verdict.ok ? 'is-short' : ''}`} data-testid={`plan-verdict-${child.name}`}>
          {verdict ? verdict.line : pace?.failed ? 'The pace could not be checked just now.' : problems.some(Boolean) ? 'Finish the slot marked below to check the pace.' : pace ? '' : 'Checking the pace…'}</p>
        {verdict?.ok === false && <p className="plan-slot-note">Give {verdict.short.length > 1 ? 'these courses' : 'this course'} more days, or reset to the recommended plan. Progress shows each course on its own.</p>}
      </div>
      {slots.map((slot, index) => <div className="plan-slot" key={index} data-testid={`slot-${child.name}-${index + 1}`}>
        <div className="plan-slot-head">
          <strong>{index + 1}. {slot.label || describeSlot(slot, courses)}{slot.paid ? ' 🪙' : ''}</strong>
          <button type="button" aria-label={`Move slot ${index + 1} up`} disabled={busy || index === 0} onClick={() => { setSlots(moveSlot(slots, index, -1)); setDirty(true) }}>↑</button>
          <button type="button" aria-label={`Move slot ${index + 1} down`} disabled={busy || index === slots.length - 1} onClick={() => { setSlots(moveSlot(slots, index, 1)); setDirty(true) }}>↓</button>
          <button type="button" aria-label={`Remove slot ${index + 1}`} disabled={busy} onClick={() => { setSlots(slots.filter((_, i) => i !== index)); setDirty(true) }}>✕</button>
        </div>
        <label>Kind
          <select value={slot.kind} onChange={event => edit(index, changeKind(slot, event.target.value, courseChoices))}>
            {SLOT_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>)}
          </select></label>
        {(slot.kind === 'course_lesson' || slot.kind === 'next_lesson') && <label>Course
          <select value={slot.config.course || ''} onChange={event => { const next = { ...slot, config: { ...slot.config, course: event.target.value } }; edit(index, { ...next, paid: next.paid && canPay(next) }) }}>
            {courseOptions(slot.config.course)}
          </select></label>}
        {slot.kind === 'course_lesson' && <label>Lesson number
          <input type="number" min="1" step="1" value={slot.config.lesson_number ?? ''} onChange={event => setConfig(index, { lesson_number: event.target.value })} /></label>}
        {slot.config.math_ramp_from && slot.config.course === 'math-facts' && Number(slot.config.lesson_number) === 2 &&
          <p className="plan-slot-note">Starts after three days of finishing both easy addition sets, easy subtraction and regular addition.</p>}
        {slot.kind === 'rotate' && <div className="plan-rotate">
          <span className="plan-slot-note">Courses to rotate (missing ones are skipped)</span>
          {[...courseChoices, ...rotationCourses(slot.config.courses).filter(s => !courseChoices.some(c => c.slug === s)).map(s => ({ slug: s, title: `${s} (not added yet)` }))].map(course =>
            <label className="plan-check" key={course.slug}><input type="checkbox" checked={rotationCourses(slot.config.courses).includes(course.slug)}
              onChange={event => replaceConfig(index, event.target.checked ? { ...slot.config, courses: [...(slot.config.courses || []), course.slug] } : dropCourse(slot.config, course.slug))} />{course.title}</label>)}
          {(slot.config.courses || []).some(isGroup) && <span className="plan-slot-note">Courses grouped on one day take turns there, one a day, skipping finished ones.</span>}
          {[...new Set((slot.config.courses || []).filter(entry => !isGroup(entry)))].filter(slug => known.has(slot.config.pairs?.[slug] || PRACTICE_PARTNERS[slug])).map(slug => {
            const partner = slot.config.pairs?.[slug] || PRACTICE_PARTNERS[slug]
            const title = s => courses.find(c => c.slug === s)?.title || s
            return <label className="plan-check" key={`pair-${slug}`}><input type="checkbox" checked={Boolean(slot.config.pairs?.[slug])} data-testid={`pair-${child.name}-${index + 1}-${slug}`}
              onChange={event => replaceConfig(index, event.target.checked ? { ...slot.config, pairs: { ...(slot.config.pairs || {}), [slug]: partner } } : unpair(slot.config, slug))} />
              Mix {title(partner)} into {title(slug)} (one stream, in plan order)</label>
          })}
          <label className="plan-check"><input type="checkbox" checked={slot.config.drop_finished === true}
            onChange={event => replaceConfig(index, event.target.checked ? { ...slot.config, drop_finished: true } : withoutKey(slot.config, 'drop_finished'))} />
            Drop a course from the rotation once every lesson in it is done</label>
          <label>Pick
            <select value={slot.config.mode || 'weekday'} onChange={event => setConfig(index, { mode: event.target.value })}>
              <option value="weekday">By weekday</option><option value="round_robin">In turn (least recent first)</option>
            </select></label>
          {weekdayRotation(slot, courses) && <span className="plan-slot-note" data-testid={`rotation-${child.name}-${index + 1}`}>{weekdayRotation(slot, courses)}</span>}
        </div>}
        {slot.config.once === true && <p className="plan-slot-note">Offered until it is done once. If you skip it, it is back the next day.</p>}
        <label className="plan-check"><input type="checkbox" checked={slot.config.free === true}
          onChange={event => replaceConfig(index, event.target.checked ? { ...slot.config, free: true } : withoutKey(slot.config, 'free'))} />Can be done any time (later steps do not wait for it)</label>
        {slot.kind === 'offline' && slot.config.form === 'reading_log' && <p className="plan-slot-note">Opens the reading log: {child.name} writes down the book.</p>}
        {slot.kind === 'offline' && <>
          <label>Card title<input maxLength={120} value={slot.config.title || ''} onChange={event => setConfig(index, { title: event.target.value })} placeholder="Read a real book for 20 minutes" /></label>
          {!slot.config.form && <WorksheetLink title={slot.config.title} />}
          <label>Note (optional)<input maxLength={300} value={slot.config.note || ''} onChange={event => setConfig(index, { note: event.target.value })} /></label>
        </>}
        {slot.kind === 'review' && <p className="plan-slot-note">Plans a lesson for a mastered skill that is due for review (needs scripts/setup_skills.sql). Skipped on days when nothing is due.</p>}
        <label>Label shown to {child.name} (optional)<input maxLength={40} value={slot.label} onChange={event => edit(index, { ...slot, label: event.target.value })} placeholder={slot.kind === 'offline' ? 'Off screen' : 'Course name'} /></label>
        <label className="plan-check"><input type="checkbox" checked={slot.paid} disabled={!canPay(slot)} onChange={event => edit(index, { ...slot, paid: event.target.checked })} />Pays (10¢ new, 5¢ repeat, 50¢ a day)</label>
        {!canPay(slot) && <p className="plan-slot-note">{PAY_RULE}</p>}
        {problems[index] && <p className="plan-slot-problem">{problems[index]}</p>}
      </div>)}
      <div className="plan-actions">
        <select aria-label="Kind of slot to add" value={addKind} onChange={event => setAddKind(event.target.value)}>
          {SLOT_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>)}
        </select>
        <button type="button" disabled={busy || slots.length >= 20} onClick={() => { setSlots([...slots, newSlot(addKind, courseChoices)]); setDirty(true) }}>Add slot</button>
      </div>
      <AddWorksheet disabled={busy || slots.length >= 20} add={slot => { setSlots([...slots, slot]); setDirty(true) }} />
      {dirty && verdict && <p className={`plan-verdict ${verdict.ok ? '' : 'is-short'}`} data-testid={`plan-verdict-save-${child.name}`}>{verdict.line}</p>}
      <div className="plan-actions">
        <button type="button" disabled={busy || !canSave} onClick={save}>Save {child.name}’s template</button>
        {dirty && <button type="button" disabled={busy} onClick={() => run(load)}>Discard changes</button>}
        {!resetting && <button type="button" disabled={busy || (isDefault && !dirty)} onClick={() => setResetting(true)}>Reset to the recommended plan</button>}
      </div>
      {resetting && <div className="plan-suggest" role="group" aria-label="Reset the plan">
        <p>This replaces {child.name}’s own plan{hasTimesTables(slots) ? ', Times Tables included,' : ''} with the recommended one, from tomorrow. Finished work is kept.</p>
        <div className="plan-actions">
          <button type="button" disabled={busy} onClick={() => run(async () => { await rpc('save_plan_template', { p_slots: null }); await load() }, 'Back to the recommended plan. It starts tomorrow.')}>Yes, reset</button>
          <button type="button" disabled={busy} onClick={() => setResetting(false)}>Keep this plan</button>
        </div>
      </div>}
    </>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </fieldset>
}
