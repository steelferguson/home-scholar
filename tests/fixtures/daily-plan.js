// Offline mirror of scripts/daily_plan_v2.sql for the browser fixtures. Keeps
// templates, settings and each day's steps in localStorage. The database is
// the real rule; keep this in step with it.
import { courses, lessons } from './supabase'
import { chicagoDate } from '../../src/lib/wallet'

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export const DEFAULT_TEMPLATE = [
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 2 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3 }, paid: true, label: 'Math Facts' },
  { kind: 'next_lesson', config: { course: 'math-ideas' }, paid: false, label: null },
  { kind: 'next_lesson', config: { course: 'reading-2' }, paid: false, label: null },
  { kind: 'rotate', config: { courses: ['spanish-kids-1', 'math-strategies', 'times-tables'], mode: 'weekday' }, paid: false, label: null },
  { kind: 'offline', config: { title: 'Read a real book for 20 minutes', note: 'Any book you like. Tick it when you are done.' }, paid: false, label: 'Reading time' },
  { kind: 'offline', config: { title: 'Writing on paper', note: 'Write a few sentences or practice letters. Show a grown-up.' }, paid: false, label: 'Writing' },
]
const payable = slot => ['course_lesson', 'next_lesson'].includes(slot.kind) && slot.config?.course === 'math-facts'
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

function nextLesson(id, course, day, planned) {
  const progress = read('fixture:user_progress', [])
  const history = allSteps(id).filter(step => step.completed)
  const done = lesson => progress.some(row => row.lesson_id === lesson.id && row.status === 'completed' && (!row.profile_id || row.profile_id === id)) || history.some(step => step.lesson_id === lesson.id)
  const last = lesson => history.filter(step => step.lesson_id === lesson.id).map(step => step.day).sort().pop() || ''
  return lessonsOf(course).filter(lesson => !planned.includes(lesson.id))
    .sort((a, b) => (done(a) - done(b)) || last(a).localeCompare(last(b)) || a.lesson_number - b.lesson_number)[0] || null
}

const sameContent = (step, slot) => step.kind === slot.kind && (
  slot.kind === 'offline' ? step.title === slot.config.title?.trim()
    : slot.kind === 'rotate' ? (slot.config.courses || []).includes(step.slug)
      : slot.kind === 'course_lesson' ? step.slug === slot.config.course && step.lesson_number === Number(slot.config.lesson_number)
        : step.slug === slot.config.course)

// Adds steps for template slots not already covered by kept steps.
function build(id, day, kept) {
  const steps = kept.slice()
  const matched = new Set()
  const weekday = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
  for (const slot of templateRows(id)) {
    const hold = steps.find(step => !matched.has(step) && sameContent(step, slot))
    if (hold) { matched.add(hold); hold.template_position = slot.pos; continue }
    let course = null, lesson = null
    if (['course_lesson', 'next_lesson', 'rotate'].includes(slot.kind)) {
      let pick = slot.config.course
      if (slot.kind === 'rotate') {
        const ready = (slot.config.courses || []).map(courseBySlug).filter(c => c && lessonsOf(c).length)
        if (!ready.length) continue
        if (slot.config.mode === 'round_robin') {
          const last = c => allSteps(id).filter(step => step.slug === c.slug && step.day < day).map(step => step.day).sort().pop() || ''
          pick = ready.slice().sort((a, b) => last(a).localeCompare(last(b)))[0].slug
        } else pick = ready[(weekday - 1) % ready.length].slug
      }
      course = courseBySlug(pick)
      if (!course) continue
      lesson = slot.kind === 'course_lesson'
        ? lessonsOf(course).find(l => l.lesson_number === Number(slot.config.lesson_number))
        : nextLesson(id, course, day, steps.map(step => step.lesson_id))
      if (!lesson) continue
    } else if (slot.kind !== 'offline' || !slot.config.title?.trim()) continue
    const step = {
      school_day: day, slot: Math.max(0, ...steps.map(s => s.slot)) + 1, kind: slot.kind,
      label: slot.label?.trim() || course?.title || 'Off screen', lesson_id: lesson?.id || null,
      slug: course?.slug || null, course_title: course?.title || null, lesson_number: lesson?.lesson_number ?? null,
      title: lesson?.title || slot.config.title.trim(), lesson_type: lesson?.lesson_type || null,
      note: slot.config.note?.trim() || null, paid: Boolean(slot.paid && payable(slot)),
      completed: false, skipped: false, cents: 0, template_position: slot.pos,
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
  if (stored?.length && stored.every(step => step && typeof step === 'object' && step.slot)) return stored
  const steps = build(id, day, [])
  ;(stored || []).forEach((receipt, i) => { if (steps[i]) Object.assign(steps[i], { completed: true, cents: typeof receipt === 'number' ? receipt : receipt?.cents || 0 }) })
  if (steps.length) write(dayKey(id, day), steps)
  return steps
}
const save = (id, steps) => write(dayKey(id, chicagoDate()), steps)
const rows = id => today(id).map(step => { const copy = { ...step, any_order: anyOrder(id) }; delete copy.template_position; return copy })

// Returns { data } or { error } like supabase.rpc, or undefined when not a plan RPC.
export async function planRpc(name, args, award) {
  const id = args.p_profile_id
  const fail = message => ({ error: { message } })
  if (name === 'daily_plan') return { data: rows(id) }
  if (name === 'finish_daily_step') {
    const steps = today(id)
    const step = steps.find(s => s.school_day === args.p_day && s.slot === args.p_slot && (s.lesson_id ?? null) === (args.p_lesson_id ?? null))
    if (!step) return fail('Open the next step')
    if (step.skipped) return fail('Skipped today')
    if (!step.completed && !anyOrder(id) && steps.some(s => s.slot < step.slot && !s.completed && !s.skipped)) return fail('Open the next step')
    if (step.completed) return { data: [{ cents: step.cents, earned_today: 0, cap: 50, kind: step.paid ? 'practice' : 'unpaid' }] }
    let receipt
    if (step.paid) receipt = (await award(step.lesson_type === 'math_practice' ? 'practice' : 'lesson')).data[0]
    else receipt = { cents: 0, earned_today: (await award(null)).earnedToday, cap: 50, kind: 'unpaid' }
    Object.assign(step, { completed: true, cents: receipt.cents })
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
    const targets = steps.filter(s => !s.completed && (args.p_slot == null || s.slot === args.p_slot))
    if (args.p_slot != null && !targets.length) return fail('That step is finished or not in today’s plan')
    targets.forEach(s => { s.skipped = args.p_skipped ?? true })
    save(id, steps)
    return { data: targets.length }
  }
  if (name === 'rebuild_today_plan') {
    const kept = today(id).filter(s => s.completed || s.skipped)
    const steps = build(id, chicagoDate(), kept)
    steps.sort((a, b) => (a.template_position ?? 0) - (b.template_position ?? 0) || a.slot - b.slot).forEach((s, i) => { s.slot = i + 1 })
    save(id, steps)
    return { data: steps.length - kept.length }
  }
  return undefined
}
