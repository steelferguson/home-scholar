// Offline mirror of scripts/daily_plan_v2.sql for the browser fixtures. Keeps
// templates, settings and each day's steps in localStorage. The database is
// the real rule; keep this in step with it.
import { courses, lessons } from './supabase'
import { chicagoDate } from '../../src/lib/wallet'
import { onPlanDay, DEFAULT_PLAN, entryCourses, rotationCourses, canPay as payable } from '../../src/lib/dailyPlan'
import { planKey } from '../../src/lib/planOrder'

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

// The default day is src/lib/dailyPlan.js DEFAULT_PLAN (the same list as
// default_plan_template() in the SQL).
export const DEFAULT_TEMPLATE = DEFAULT_PLAN
const courseBySlug = slug => courses.find(course => course.slug === slug)
const lessonsOf = course => lessons.filter(lesson => lesson.course_id === course.id).sort((a, b) => a.lesson_number - b.lesson_number)
const templateKey = id => `fixture:plan_template:${id}`
const settingsKey = id => `fixture:child_settings:${id}`
const dayKey = (id, day) => `fixture:plan:${id}:${day}`

export const templateRows = id => {
  const own = read(templateKey(id), null)
  return (own?.length ? own : DEFAULT_TEMPLATE).map((slot, i) => ({ ...slot, pos: i + 1, is_default: !own?.length }))
}
const anyOrder = id => Boolean(read(settingsKey(id), {}).any_order)
const allSteps = id => Object.keys(localStorage).filter(key => key.startsWith(`fixture:plan:${id}:`))
  .flatMap(key => (read(key, []) || []).filter(step => step && typeof step === 'object' && step.slot).map(step => ({ ...step, day: key.split(':').pop() })))

// Mirrors plan_lesson_done(), and plan_once_retired(): finished once.
function lessonDone(id, lesson) {
  const progress = read('fixture:user_progress', [])
  return progress.some(row => row.lesson_id === lesson.id && row.status === 'completed' && (!row.profile_id || row.profile_id === id))
    || allSteps(id).some(step => step.completed && step.lesson_id === lesson.id)
}

// Mirrors plan_next_lesson(): not done first, then least recently done, then
// plan order (src/lib/planOrder.js, the values setup_plan_order.sql sets).
function nextLesson(id, course, day, planned) {
  const history = allSteps(id).filter(step => step.completed)
  const done = lesson => lessonDone(id, lesson)
  const last = lesson => history.filter(step => step.lesson_id === lesson.id).map(step => step.day).sort().pop() || ''
  const key = lesson => planKey(course.slug, lesson.lesson_number)
  return lessonsOf(course).filter(lesson => !planned.includes(lesson.id))
    .sort((a, b) => (done(a) - done(b)) || last(a).localeCompare(last(b)) || key(a) - key(b) || a.lesson_number - b.lesson_number)[0] || null
}

// Mirrors plan_slot_lesson() for rotations: entries (a course, or a group of
// courses that takes turns), drop_finished, the pick, the group's turn, then
// pairs.
function rotateLesson(id, slot, day, planned, weekday) {
  const usable = slug => { const c = courseBySlug(slug); return c && lessonsOf(c).length ? c : null }
  const open = c => { const l = nextLesson(id, c, day, planned); return Boolean(l && !lessonDone(id, l)) }
  const last = c => allSteps(id).filter(step => step.slug === c.slug && step.day < day).map(step => step.day).sort().pop() || ''
  let ready = (slot.config.courses || []).map(entry => ({ group: Array.isArray(entry), list: entryCourses(entry).map(usable).filter(Boolean) }))
    .filter(entry => entry.list.length)
  if (!ready.length) return null
  if (slot.config.drop_finished === true) {
    const stillOpen = ready.filter(entry => entry.list.some(open))
    if (stillOpen.length) ready = stillOpen
  }
  let entry
  if (slot.config.mode === 'round_robin') {
    const latest = e => e.list.map(last).sort().pop() || ''
    entry = ready.slice().sort((a, b) => latest(a).localeCompare(latest(b)))[0]
  } else entry = ready[(weekday - 1) % ready.length]
  let course = entry.list[0]
  if (entry.group) {
    const turn = entry.list.filter(open).length ? entry.list.filter(open) : entry.list
    course = turn.slice().sort((a, b) => last(a).localeCompare(last(b)))[0]
  }
  let lesson = nextLesson(id, course, day, planned)
  const partner = courseBySlug(slot.config.pairs?.[course.slug])
  if (partner && partner.slug !== course.slug) {
    const other = nextLesson(id, partner, day, planned)
    const done = lesson == null || lessonDone(id, lesson), otherDone = other == null || lessonDone(id, other)
    if (other && (lesson == null || (done && !otherDone) || (!done && !otherDone
      && planKey(partner.slug, other.lesson_number) < planKey(course.slug, lesson.lesson_number)))) return { course: partner, lesson: other }
  }
  return lesson ? { course, lesson } : null
}

const sameContent = (step, slot) => step.kind === slot.kind && (
  slot.kind === 'offline' ? step.title === slot.config.title?.trim()
    : slot.kind === 'rotate' ? rotationCourses(slot.config.courses).includes(step.slug) || Object.values(slot.config.pairs || {}).includes(step.slug)
      : slot.kind === 'course_lesson' ? step.slug === slot.config.course && step.lesson_number === Number(slot.config.lesson_number)
        : step.slug === slot.config.course)

// Adds steps for template slots not already covered by kept steps.
function build(id, day, kept) {
  const steps = kept.slice()
  const matched = new Set()
  const weekday = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
  for (const slot of templateRows(id)) {
    if (!onPlanDay(slot, weekday)) continue
    const hold = steps.find(step => !matched.has(step) && sameContent(step, slot))
    if (hold) { matched.add(hold); hold.template_position = slot.pos; continue }
    let course = null, lesson = null
    if (['course_lesson', 'next_lesson', 'rotate'].includes(slot.kind)) {
      const planned = steps.map(step => step.lesson_id)
      if (slot.kind === 'rotate') {
        const picked = rotateLesson(id, slot, day, planned, weekday)
        if (!picked) continue
        ;({ course, lesson } = picked)
      } else {
        course = courseBySlug(slot.config.course)
        if (!course) continue
        lesson = slot.kind === 'course_lesson'
          ? lessonsOf(course).find(l => l.lesson_number === Number(slot.config.lesson_number))
          : nextLesson(id, course, day, planned)
      }
      if (!lesson) continue
      if (slot.config.once === true && lessonDone(id, lesson)) continue
    } else if (slot.kind !== 'offline' || !slot.config.title?.trim()) continue
    const step = {
      step_id: crypto.randomUUID(), revision: 0, review_state: 'open',
      school_day: day, slot: Math.max(0, ...steps.map(s => s.slot)) + 1, kind: slot.kind,
      label: slot.label?.trim() || course?.title || 'Off screen', lesson_id: lesson?.id || null,
      slug: course?.slug || null, course_title: course?.title || null, lesson_number: lesson?.lesson_number ?? null,
      title: lesson?.title || slot.config.title.trim(), lesson_type: lesson?.lesson_type || null,
      note: slot.config.note?.trim() || null, paid: Boolean(slot.paid && payable(slot)),
      completed: false, skipped: false, cents: 0, template_position: slot.pos,
      form: slot.kind === 'offline' && slot.config.form === 'reading_log' ? 'reading_log' : null,
    }
    steps.push(step); matched.add(step)
  }
  return steps
}

// Today's steps; builds them on first open. Older fixtures stored a list of
// receipts (numbers): those mark the first steps done.
function today(id) {
  const day = chicagoDate()
  const stored = read(dayKey(id, day), null)
  if (stored?.length && stored.every(step => step && typeof step === 'object' && step.slot)) {
    if (stored.some(step => !step.step_id)) {
      for (const step of stored) {
        step.step_id ??= crypto.randomUUID()
        step.review_state ??= 'open'
        step.revision ??= 0
      }
      write(dayKey(id, day), stored)
    }
    return stored
  }
  const steps = build(id, day, [])
  ;(stored || []).forEach((receipt, i) => { if (steps[i]) Object.assign(steps[i], { completed: true, cents: typeof receipt === 'number' ? receipt : receipt?.cents || 0 }) })
  if (steps.length) write(dayKey(id, day), steps)
  return steps
}
const save = (id, steps) => write(dayKey(id, chicagoDate()), steps)
// Mirrors plan_step_free(): the slot's "free" flag, read from the template by content.
const isFree = (id, step) => {
  const same = templateRows(id).filter(slot => sameContent(step, slot))
  const own = same.find(slot => slot.pos === step.template_position)
  return own ? own.config?.free === true : same.some(slot => slot.config?.free === true)
}
const rows = (id, withReview) => today(id).map(step => {
  const copy = { ...step, any_order: anyOrder(id), form: step.form ?? null, free: isFree(id, step) }
  delete copy.template_position
  delete copy.completed_at
  delete copy.reported_at
  if (!withReview) {
    delete copy.step_id
    delete copy.review_state
    delete copy.revision
  }
  return copy
})
const blocked = (id, steps, step) => !anyOrder(id) && !isFree(id, step) && steps.some(s =>
  s.slot < step.slot && !s.completed && !s.skipped && s.review_state !== 'pending' && !isFree(id, s))

// Returns { data } or { error } like supabase.rpc, or undefined when not a plan RPC.
export async function planRpc(name, args, award) {
  const id = args.p_profile_id
  const fail = message => ({ error: { message } })
  if (name === 'daily_plan' || name === 'daily_plan_with_review') return { data: rows(id, name === 'daily_plan_with_review') }
  if (name === 'offline_review_queue') {
    const data = allSteps(id).filter(s => s.kind === 'offline' && !s.skipped && !s.completed
      && (s.day === chicagoDate() || ['pending', 'correction'].includes(s.review_state)))
      .map(({ step_id, school_day, slot, label, title, review_state, reported_at, revision }) =>
        ({ step_id, school_day, slot, label, title, review_state, reported_at, revision }))
      .sort((a, b) => (b.review_state === 'pending') - (a.review_state === 'pending') || a.school_day.localeCompare(b.school_day) || a.slot - b.slot)
    return { data }
  }
  if (name === 'report_offline_step' || name === 'review_offline_step') {
    const report = name === 'report_offline_step'
    const target = allSteps(id).find(s => s.step_id === args.p_step_id && s.kind === 'offline' && !s.skipped)
    if (!target || (target.day !== chicagoDate() && (report || target.review_state === 'open'))) return fail('Refresh the assignment')
    const key = dayKey(id, target.day)
    const steps = read(key, [])
    const step = steps.find(s => s.step_id === args.p_step_id)
    if (report && localStorage.getItem('fixture:fail-plan-report')) return fail('offline')
    if (!report && (!['approve', 'correction'].includes(args.p_decision) || args.p_note?.length > 500)) return fail('Invalid review')
    const next = report ? 'pending' : args.p_decision === 'approve' ? 'approved' : 'correction'
    const evidenceKey = 'fixture:review:' + step.step_id
    const note = args.p_note?.trim() || null
    if (step.review_state === next && step.revision - 1 === args.p_revision && (report || read(evidenceKey, null) === note)) return { data: next }
    if (step.completed || step.revision !== args.p_revision) return fail('Refresh the assignment')
    if (report) {
      if (!['open', 'correction'].includes(step.review_state) || blocked(id, steps, step)) return fail('Open the next step')
      step.reported_at = new Date().toISOString()
    } else {
      if (next === 'correction' && step.review_state !== 'pending') return fail('Refresh the assignment')
      if (next === 'approved') Object.assign(step, { completed: true, completed_at: new Date().toISOString() })
      write(evidenceKey, note)
    }
    step.review_state = next
    step.revision++
    write(key, steps)
    return { data: next }
  }
  if (name === 'finish_daily_step') {
    if (localStorage.getItem('fixture:fail-plan-finish')) return fail('offline')
    const steps = today(id)
    const step = steps.find(s => s.school_day === args.p_day && s.slot === args.p_slot && (s.lesson_id ?? null) === (args.p_lesson_id ?? null))
    if (!step || (step.kind === 'offline' && !step.completed)) return fail('Open the next step')
    if (step.skipped) return fail('Skipped today')
    if (!step.completed && blocked(id, steps, step)) return fail('Open the next step')
    if (step.completed) return { data: [{ cents: step.cents, earned_today: 0, cap: 50, kind: step.paid ? 'practice' : 'unpaid' }] }
    let receipt
    if (step.paid) receipt = (await award(step.lesson_type === 'math_practice' ? 'practice' : 'lesson')).data[0]
    else receipt = { cents: 0, earned_today: (await award(null)).earnedToday, cap: 50, kind: 'unpaid' }
    Object.assign(step, { completed: true, cents: receipt.cents, completed_at: new Date().toISOString() })
    save(id, steps)
    return { data: [receipt] }
  }
  if (name === 'plan_template') return { data: templateRows(id).map(row => ({ ...row, any_order: anyOrder(id) })) }
  if (name === 'save_plan_template') {
    const slots = args.p_slots || []
    for (const [i, slot] of slots.entries()) if (slot.paid && !payable(slot)) return fail(`Slot ${i + 1}: only Math Facts slots can pay`)
    write(templateKey(id), slots)
    return { data: slots.length }
  }
  if (name === 'set_plan_any_order') { write(settingsKey(id), { ...read(settingsKey(id), {}), any_order: Boolean(args.p_any_order) }); return { data: Boolean(args.p_any_order) } }
  if (name === 'skip_plan_step') {
    const steps = today(id)
    const targets = steps.filter(s => !s.completed && !['pending', 'correction'].includes(s.review_state)
      && (args.p_slot == null || s.slot === args.p_slot))
    if (args.p_slot != null && !targets.length) return fail('That step is finished or not in today’s plan')
    targets.forEach(s => { s.skipped = args.p_skipped ?? true })
    save(id, steps)
    return { data: targets.length }
  }
  if (name === 'rebuild_today_plan') {
    const kept = today(id).filter(s => s.completed || s.skipped || ['pending', 'correction'].includes(s.review_state))
    const steps = build(id, chicagoDate(), kept)
    steps.sort((a, b) => (a.template_position ?? 0) - (b.template_position ?? 0) || a.slot - b.slot).forEach((s, i) => { s.slot = i + 1 })
    save(id, steps)
    return { data: steps.length - kept.length }
  }
  return undefined
}
