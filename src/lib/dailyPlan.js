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

// The default day (default_plan_template() in scripts/daily_plan_v2.sql; the
// offline fixture builds from this list, and tests/daily-plan.test.js checks
// it matches the SQL). Only the Math Facts slots pay (Steel, 2026-12-17).
// Every second grade skill gets its idea lesson and practice in an 18 week
// semester (tests/plan-pace.test.js), at about 40 to 50 minutes a day.
// Math: Mon, Wed, Thu, Fri an idea lesson (Money Smart in its place), Math
// Practice every day (Math Strategies sets in the first weeks); once the idea
// lessons are done their days are practice too. Writing: Tue and Thu.
// Reading: Reading Detective Mon, Wed, Fri until its 13 lessons are done,
// then a passage every day, with a five day chapter story after every fifth
// passage. Words: Mon, Wed Word Work; Tue, Fri Grammar, its Grammar Ideas
// lessons just before their rounds. Explore: Mon, Tue Science; Wed, Thu
// Social Studies, each with its practice rounds in between; Fri one
// enrichment course in turn (a group entry). Lesson order: planOrder.js.
export const DEFAULT_PLAN = [
  { kind: 'course_lesson', config: { course: 'checkups', lesson_number: 1, once: true, free: true, note: 'A short check so your lessons start in the right place. You can stop after any part and come back.' }, paid: false, label: 'Getting started' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 2 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3 }, paid: true, label: 'Math Facts' },
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 3 }, paid: true, label: 'Math Facts' },
  { kind: 'rotate', config: { courses: ['math-ideas', 'math-practice', 'math-ideas', 'math-ideas', 'math-ideas'], mode: 'weekday', drop_finished: true, pairs: { 'math-ideas': 'money-smart', 'math-practice': 'math-strategies' } }, paid: false, label: null },
  { kind: 'rotate', config: { courses: ['math-practice', 'writing-2', 'math-practice', 'math-practice', 'math-practice'], mode: 'weekday', pairs: { 'math-practice': 'math-strategies' } }, paid: false, label: null },
  { kind: 'rotate', config: { courses: ['reading-skills', 'reading-2'], mode: 'weekday', drop_finished: true, pairs: { 'reading-2': 'reading-stories' } }, paid: false, label: null },
  { kind: 'review', config: {}, paid: false, label: null },
  { kind: 'rotate', config: { courses: ['word-work-2', 'grammar-2', 'word-work-2', 'writing-2', 'grammar-2'], mode: 'weekday', pairs: { 'grammar-2': 'grammar-ideas' } }, paid: false, label: null },
  { kind: 'rotate', config: { courses: ['science-2', 'science-2', 'social-2', 'social-2', ['mind-quest', 'typing-1', 'spanish-kids-1']], mode: 'weekday', pairs: { 'science-2': 'science-practice', 'social-2': 'social-practice' } }, paid: false, label: null },
  { kind: 'offline', config: { title: 'Read a real book for 20 minutes', note: 'Any book you like. When you finish, tap Log my book and write down what you read.', form: 'reading_log' }, paid: false, label: 'Reading time' },
  { kind: 'offline', config: { title: 'Handwriting on paper', note: 'Copy a sentence in your best handwriting, or practice your cursive letters. Show a grown-up.' }, paid: false, label: 'Handwriting' },
]

// Courses that a rotation can pair with a practice (or concept) partner: the
// slot then serves the two as one stream in plan order (pairs in
// plan_slot_lesson(), scripts/daily_plan_v2.sql). The editor offers these.
export const PRACTICE_PARTNERS = {
  'science-2': 'science-practice',
  'social-2': 'social-practice',
  'grammar-2': 'grammar-ideas',
  'math-ideas': 'money-smart',
  'math-practice': 'math-strategies',
  'reading-2': 'reading-stories',
}

export const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const PLAN_DAYS = [1, 2, 3, 4, 5, 6, 7]
export const onPlanDay = (slot, day) => (slot.config?.iso_days ?? PLAN_DAYS).includes(day)
// A rotation entry is a course slug or a group (an array of slugs) that
// takes turns on its day (plan_slot_lesson() in scripts/daily_plan_v2.sql).
export const isGroup = entry => Array.isArray(entry)
export const entryCourses = entry => (isGroup(entry) ? entry : [entry]).filter(slug => typeof slug === 'string')
// Every course slug a rotation lists, groups flattened, no repeats.
export const rotationCourses = (courses = []) => [...new Set(courses.flatMap(entryCourses))]
const validEntry = entry => typeof entry === 'string'
  || (isGroup(entry) && entry.length >= 1 && entry.length <= 10 && entry.every(slug => typeof slug === 'string'))

// Which entry a weekday rotation picks on an ISO weekday (1 = Monday), as
// plan_build_steps() does: courses that do not exist are dropped first (a
// group keeps the ones that do, and goes when none does), then the list
// wraps. existing(slug) says whether a course has lessons. Returns a slug, a
// group (array), or null.
export function rotationPick(courses = [], isoWeekday, existing = () => true) {
  const ready = courses.map(entry => isGroup(entry) ? entry.filter(existing) : existing(entry) ? entry : null)
    .filter(entry => isGroup(entry) ? entry.length > 0 : entry)
  return ready.length ? ready[(isoWeekday - 1) % ready.length] : null
}
// "Mind Quest, Typing or Spanish Quest" for a group, the title for a course.
export function entryName(entry, title) {
  if (!isGroup(entry)) return title(entry)
  const names = entry.map(title)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0]
}
// "Mon Word Work, Tue Writing, ..." for a weekday rotation, school days only.
// Empty when it is not a weekday rotation or no listed course exists.
export function weekdayRotation(slot, courses = []) {
  if (slot?.kind !== 'rotate' || (slot.config?.mode || 'weekday') !== 'weekday') return ''
  const bySlug = new Map(courses.map(course => [course.slug, course.title]))
  const list = slot.config?.courses || []
  const pairs = slot.config?.pairs || {}
  const name = entry => isGroup(entry) ? `${entryName(entry, slug => bySlug.get(slug))} in turn`
    : pairs[entry] && bySlug.has(pairs[entry]) ? `${bySlug.get(entry)} or ${bySlug.get(pairs[entry])}` : bySlug.get(entry)
  const days = (slot.config.iso_days ?? [1, 2, 3, 4, 5]).map(d => [d, rotationPick(list, d, slug => bySlug.has(slug))])
  return days.some(([, slug]) => slug) ? days.map(([d, slug]) => `${WEEKDAY_NAMES[d - 1]} ${name(slug)}`).join(', ') : ''
}

// An offline report releases the next lesson, but only a parent's approval
// counts as completion. Older plans have no review state.
export const waitingForParent = step => step.kind === 'offline' && !step.completed && !step.skipped && step.review_state === 'pending'

// Steps that count today: skipped steps are shown but do not count. `next` is
// the step to do now; a free step (config.free on its slot: any time today)
// is only next when nothing else is left (`onlyFree`).
export function planState(steps = []) {
  const counted = steps.filter(step => !step.skipped)
  const done = counted.filter(step => step.completed).length
  const open = counted.filter(step => !step.completed && !waitingForParent(step))
  const next = open.find(step => !step.free) || open[0] || null
  const anyOrder = steps.some(step => step.any_order)
  return { total: counted.length, done, next, anyOrder, onlyFree: open.length > 0 && done > 0 && !counted.some(waitingForParent) && open.every(step => step.free), complete: counted.length > 0 && done === counted.length }
}

// Can the child start this step now? In order: only the next one, and any
// free step. Same rule as finish_daily_step().
export function canStart(step, state) {
  if (!step || step.completed || step.skipped || waitingForParent(step)) return false
  return state.anyOrder || step.free === true || step === state.next || Boolean(state.next && step.slot === state.next.slot)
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

// Only math fact slots pay (Steel, 2026-12-17): the Math Facts course and a
// Times Tables slot a parent swapped in. Mirrors plan_slot_payable().
export const PAID_COURSES = ['math-facts', 'times-tables']
export const canPay = slot => ['course_lesson', 'next_lesson'].includes(slot.kind) && PAID_COURSES.includes(slot.config?.course)
export const PAY_RULE = 'Only Math Facts and Times Tables slots can pay.'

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
  const course = slot.config?.course || rotationCourses(slot.config?.courses)[0]
  if (course && next.config.course !== undefined) next.config.course = course
  if (slot.config?.iso_days) next.config.iso_days = slot.config.iso_days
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
  if ('iso_days' in c && (!Array.isArray(c.iso_days) || !c.iso_days.length || new Set(c.iso_days).size !== c.iso_days.length
    || !c.iso_days.every(day => PLAN_DAYS.includes(day)))) return 'Choose at least one day for this activity.'
  if (!SLOT_KINDS.includes(slot.kind)) return 'Choose a kind of slot.'
  if ((slot.kind === 'course_lesson' || slot.kind === 'next_lesson') && !c.course) return 'Choose a course.'
  if (slot.kind === 'course_lesson' && !(Number.isInteger(Number(c.lesson_number)) && Number(c.lesson_number) >= 1)) return 'Choose a lesson number.'
  if (slot.kind === 'rotate' && !(Array.isArray(c.courses) && c.courses.length >= 1 && c.courses.length <= 10 && c.courses.every(validEntry))) return 'Pick one to ten courses to rotate.'
  if (slot.kind === 'offline' && (!c.title?.trim() || c.title.length > 120)) return 'Give the card a title (120 letters at most).'
  if ('once' in c && (typeof c.once !== 'boolean' || !['course_lesson', 'next_lesson', 'rotate'].includes(slot.kind))) return 'Once is only for lesson slots.'
  if ('free' in c && typeof c.free !== 'boolean') return 'Any time today is on or off.'
  if ('form' in c && (slot.kind !== 'offline' || c.form !== 'reading_log')) return 'Only an off-screen card can open the reading log.'
  if ('drop_finished' in c && (typeof c.drop_finished !== 'boolean' || slot.kind !== 'rotate')) return 'Dropping finished courses is only for rotations.'
  if ('pairs' in c && (slot.kind !== 'rotate' || !c.pairs || typeof c.pairs !== 'object' || Array.isArray(c.pairs)
    || Object.entries(c.pairs).some(([key, value]) => !(c.courses || []).includes(key) || typeof value !== 'string' || !value.trim() || value === key))) return 'Pair each rotated course with a different practice course.'
  if ((slot.label || '').length > 40) return 'Keep the label to 40 letters.'
  if (slot.paid && !canPay(slot)) return PAY_RULE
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
  if (slot.kind === 'rotate') {
    const pairs = c.pairs || {}
    const names = (c.courses || []).map(entry => isGroup(entry) ? `${entryName(entry, title)} in turn`
      : pairs[entry] ? `${title(entry)} with ${title(pairs[entry])}` : title(entry))
    return `Rotate ${c.mode === 'round_robin' ? 'in turn' : 'by weekday'}: ${names.join(', ')}${c.drop_finished ? ' (a finished course drops out)' : ''}`
  }
  if (slot.kind === 'offline') return c.title || 'Off-screen card'
  return 'Review: a mastered skill that is due (skipped when none is due)'
}
