// Rules for the configurable daily plan that the page needs. The database
// (scripts/daily_plan_v2.sql) builds the day and decides payment; this file
// only reads the returned rows and mirrors the template validation so the
// parent editor can explain problems before saving.

export const SLOT_KINDS = ['course_lesson', 'next_lesson', 'rotate', 'offline', 'review']
export const KIND_LABELS = {
  course_lesson: 'A fixed lesson',
  next_lesson: 'Next lesson in a course',
  rotate: 'Rotate between courses',
  offline: 'Off-screen card',
  review: 'Review a skill that is due',
}

// Steps that count today: skipped steps are shown but do not count.
export function planState(steps = []) {
  const counted = steps.filter(step => !step.skipped)
  const done = counted.filter(step => step.completed).length
  const next = counted.find(step => !step.completed) || null
  const anyOrder = steps.some(step => step.any_order)
  return { total: counted.length, done, next, anyOrder, complete: counted.length > 0 && done === counted.length }
}

// Can the child start this step now? In order: only the next one.
export function canStart(step, state) {
  if (!step || step.completed || step.skipped) return false
  return state.anyOrder || step === state.next || (state.next && step.slot === state.next.slot)
}

export const stepHref = step => step.slug && step.lesson_number != null ? `/course/${step.slug}/lesson/${step.lesson_number}` : null

// The step a lesson URL opens, if the child may open it now.
export function stepForLesson(steps, slug, number) {
  const state = planState(steps)
  return steps.find(step => step.slug === slug && step.lesson_number === Number(number) && canStart(step, state)) || null
}

// Course slugs a child may practice once the plan is done: today's plan
// courses plus assigned courses, in that order, no repeats.
export function practiceCourses(steps, courses = [], assignedIds = []) {
  const bySlug = new Map(courses.map(course => [course.slug, course]))
  const list = []
  const add = course => { if (course && !list.some(c => c.slug === course.slug)) list.push(course) }
  for (const step of steps) if (step.slug) add(bySlug.get(step.slug) || { slug: step.slug, title: step.course_title || step.slug })
  for (const course of courses) if (assignedIds.includes(course.id)) add(course)
  return list
}

// Only Math Facts slots pay for now (Steel, 2026-12-17). Mirrors plan_slot_payable().
export const canPay = slot => ['course_lesson', 'next_lesson'].includes(slot.kind) && slot.config?.course === 'math-facts'

export function newSlot(kind, courses = []) {
  const first = courses[0]?.slug || 'math-facts'
  if (kind === 'course_lesson') return { kind, config: { course: first, lesson_number: 1 }, paid: false, label: '' }
  if (kind === 'next_lesson') return { kind, config: { course: first }, paid: false, label: '' }
  if (kind === 'rotate') return { kind, config: { courses: courses.slice(0, 2).map(c => c.slug), mode: 'weekday' }, paid: false, label: '' }
  if (kind === 'offline') return { kind, config: { title: '', note: '' }, paid: false, label: '' }
  return { kind: 'review', config: {}, paid: false, label: '' }
}

// Switching kind keeps the course where it makes sense.
export function changeKind(slot, kind, courses) {
  const next = newSlot(kind, courses)
  const course = slot.config?.course || slot.config?.courses?.[0]
  if (course && next.config.course !== undefined) next.config.course = course
  next.label = slot.label || ''
  next.paid = slot.paid && canPay(next)
  return next
}

export function moveSlot(slots, index, by) {
  const to = index + by
  if (to < 0 || to >= slots.length) return slots
  const copy = slots.slice()
  ;[copy[index], copy[to]] = [copy[to], copy[index]]
  return copy
}

// Same checks as save_plan_template(); returns a message or null.
export function slotProblem(slot) {
  const c = slot.config || {}
  if (!SLOT_KINDS.includes(slot.kind)) return 'Choose a kind of slot.'
  if ((slot.kind === 'course_lesson' || slot.kind === 'next_lesson') && !c.course) return 'Choose a course.'
  if (slot.kind === 'course_lesson' && !(Number.isInteger(Number(c.lesson_number)) && Number(c.lesson_number) >= 1)) return 'Choose a lesson number.'
  if (slot.kind === 'rotate' && !(Array.isArray(c.courses) && c.courses.length >= 1 && c.courses.length <= 10)) return 'Pick one to ten courses to rotate.'
  if (slot.kind === 'offline' && (!c.title?.trim() || c.title.length > 120)) return 'Give the card a title (120 letters at most).'
  if ((slot.label || '').length > 40) return 'Keep the label to 40 letters.'
  if (slot.paid && !canPay(slot)) return 'Only Math Facts slots can pay for now.'
  return null
}

// The rows the editor gets from plan_template() become editable slots, and
// back into the JSON save_plan_template() takes.
export const fromTemplateRows = rows => rows.map(row => ({ kind: row.kind, config: row.config || {}, paid: Boolean(row.paid), label: row.label || '' }))
export const toTemplateJson = slots => slots.map(slot => {
  const config = { ...slot.config }
  if (slot.kind === 'course_lesson') config.lesson_number = Number(config.lesson_number)
  if (slot.kind === 'offline') { config.title = (config.title || '').trim(); config.note = (config.note || '').trim() }
  return { kind: slot.kind, config, paid: Boolean(slot.paid && canPay(slot)), label: (slot.label || '').trim() || null }
})

// One line describing a slot, for the parent list.
export function describeSlot(slot, courses = []) {
  const title = slug => courses.find(course => course.slug === slug)?.title || slug
  const c = slot.config || {}
  if (slot.kind === 'course_lesson') return `${title(c.course)}, lesson ${c.lesson_number}`
  if (slot.kind === 'next_lesson') return `Next lesson in ${title(c.course)}`
  if (slot.kind === 'rotate') return `Rotate ${c.mode === 'round_robin' ? 'in turn' : 'by weekday'}: ${(c.courses || []).map(title).join(', ')}`
  if (slot.kind === 'offline') return c.title || 'Off-screen card'
  return 'Review: a mastered skill that is due (skipped when none is due)'
}
