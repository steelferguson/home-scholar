// Looks ahead along the daily plan, for the parent's Progress section: which
// lessons the plan would bring on a day, and when each course runs out of new
// lessons if every plan step is done every school day. It walks the same rules
// as plan_slot_lesson() and plan_next_lesson() (scripts/daily_plan_v2.sql and
// setup_checkpoints.sql) on data the page already has, so nothing is built or
// saved. An estimate only: the database decides the real day, and holidays,
// skipped steps and template changes move everything. Pure functions.
import { planKey } from './planOrder.js'
import { onPlanDay, isGroup, entryCourses } from './dailyPlan.js'
import { addDays } from './skills.js'

export const isoWeekday = day => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1 // 1 = Monday
export const isSchoolDay = day => isoWeekday(day) <= 5
export function schoolDayOnOrAfter(day) {
  let d = day
  while (!isSchoolDay(d)) d = addDays(d, 1)
  return d
}
export const nextSchoolDay = day => schoolDayOnOrAfter(addDays(day, 1))
// Weekdays from `from` to `to`, both counted. 0 when `to` is before `from`.
export function schoolDaysBetween(from, to) {
  if (!from || !to || to < from) return 0
  const days = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5) + 1
  const weeks = Math.floor(days / 7)
  let count = weeks * 5
  for (let i = 0, d = isoWeekday(from); i < days % 7; i++, d = (d % 7) + 1) if (d <= 5) count++
  return count
}

// Where the plan stands.
//   courses: [{ slug, title, lessons: [{ id, number, title, type, done, doneDay }] }]
//   readingStart: the placement's first reading passage (child_settings.extra)
export function createForecast(courses, { readingStart = 0 } = {}) {
  const state = new Map()
  for (const course of courses || []) {
    if (!course.lessons?.length) continue
    const key = l => planKey(course.slug, l.number)
    const early = l => (course.slug === 'reading-2' && l.number < readingStart ? 1 : 0)
    const open = course.lessons.filter(l => !l.done).sort((a, b) => early(a) - early(b) || key(a) - key(b) || a.number - b.number)
    const done = course.lessons.filter(l => l.done).map(l => ({ lesson: l, last: l.doneDay || '' }))
      .sort((a, b) => a.last.localeCompare(b.last) || key(a.lesson) - key(b.lesson))
    state.set(course.slug, { slug: course.slug, title: course.title, open, done, lastPlanned: done.at(-1)?.last || '' })
  }
  return state
}

// plan_next_lesson(): unfinished in plan order, then the one done longest ago.
function nextLesson(course, used, type) {
  const fits = l => !used.has(l.id) && (!type || l.type === type)
  const fresh = course.open.find(fits)
  if (fresh) return { lesson: fresh, fresh: true }
  const again = course.done.find(d => fits(d.lesson))
  return again ? { lesson: again.lesson, fresh: false } : null
}

// plan_slot_lesson() for a rotation: the entry of the day, a group's turn,
// then the pair partner.
function rotateLesson(state, config, day, used, type) {
  const isOpen = slug => Boolean(nextLesson(state.get(slug), used, type)?.fresh)
  let entries = (config.courses || []).map(entry => ({ group: isGroup(entry), slugs: entryCourses(entry).filter(s => state.has(s)) }))
    .filter(entry => entry.slugs.length)
  if (!entries.length) return null
  if (config.drop_finished === true) {
    const open = entries.filter(entry => entry.slugs.some(isOpen))
    if (open.length) entries = open
  }
  const oldest = (list, last) => list.reduce((best, x) => (last(x) < last(best) ? x : best))
  const last = slug => state.get(slug).lastPlanned
  const entry = config.mode === 'round_robin'
    ? oldest(entries, e => e.slugs.map(last).sort().at(-1))
    : entries[(isoWeekday(day) - 1) % entries.length]
  let slug = entry.slugs[0]
  if (entry.group) {
    const open = entry.slugs.filter(isOpen)
    slug = oldest(open.length ? open : entry.slugs, last)
  }
  const pick = nextLesson(state.get(slug), used, type)
  const partner = config.pairs?.[slug]
  if (partner && partner !== slug && state.has(partner)) {
    const other = nextLesson(state.get(partner), used, type)
    if (other && (!pick || (!pick.fresh && other.fresh)
      || (pick.fresh && other.fresh && planKey(partner, other.lesson.number) < planKey(slug, pick.lesson.number)))) return { slug: partner, ...other }
  }
  return pick && { slug, ...pick }
}

// The steps the template would give on `day`: [{ kind, label, slug, courseTitle,
// lesson, fresh, title, note }]. review(used) returns { slug, lesson, skill }
// for a Review slot, or null when nothing is due.
export function forecastDay(state, slots, day, { review } = {}) {
  const used = new Set()
  const steps = []
  for (const slot of slots || []) {
    if (!onPlanDay(slot, isoWeekday(day))) continue
    const config = slot.config || {}
    let pick = null
    if (slot.kind === 'offline') {
      if (config.title?.trim()) steps.push({ kind: 'offline', label: slot.label || 'Off screen', title: config.title.trim(), note: config.note || null, lesson: null })
      continue
    }
    if (slot.kind === 'review') pick = review?.(used) || null
    else if (slot.kind === 'rotate') pick = rotateLesson(state, config, day, used, config.lesson_type)
    else if (state.has(config.course)) {
      const course = state.get(config.course)
      if (slot.kind === 'next_lesson') pick = nextLesson(course, used, config.lesson_type)
      else if (slot.kind === 'course_lesson') {
        const number = Number(config.lesson_number)
        const fresh = course.open.find(l => l.number === number)
        const lesson = fresh || course.done.find(d => d.lesson.number === number)?.lesson
        if (lesson && !(config.once === true && !fresh)) pick = { lesson, fresh: Boolean(fresh) }
      }
      if (pick) pick.slug = config.course
    }
    if (!pick?.lesson) continue
    used.add(pick.lesson.id)
    const courseTitle = state.get(pick.slug)?.title || pick.slug
    steps.push({ kind: slot.kind, label: slot.label || courseTitle, slug: pick.slug, courseTitle, lesson: pick.lesson,
      fresh: Boolean(pick.fresh), title: pick.lesson.title, note: config.note || null, skill: pick.skill || null })
  }
  return steps
}

// Counts a day's lesson steps as finished on `day`. Changes `state`.
export function finishDay(state, steps, day) {
  for (const step of steps) {
    const course = step.lesson && state.get(step.slug)
    if (!course) continue
    const at = course.open.findIndex(l => l.id === step.lesson.id)
    if (at >= 0) course.open.splice(at, 1)
    else {
      const was = course.done.findIndex(d => d.lesson.id === step.lesson.id)
      if (was >= 0) course.done.splice(was, 1)
    }
    course.done.push({ lesson: step.lesson, last: day })
    course.lastPlanned = day
  }
}

// Every school day from `from`, each done in full. Returns { served: { slug:
// [{ lesson, day }] } } with each new lesson and the day it comes up, in order.
// Stops after `maxDays` school days, or once 60 in a row bring nothing new.
export function forecastCourses(state, slots, from, { maxDays = 520 } = {}) {
  const served = {}
  let day = schoolDayOnOrAfter(from)
  for (let n = 0, quiet = 0; n < maxDays && quiet < 60; n++, day = nextSchoolDay(day)) {
    const steps = forecastDay(state, slots, day)
    const fresh = steps.filter(step => step.fresh)
    quiet = fresh.length ? 0 : quiet + 1
    for (const step of fresh) (served[step.slug] ||= []).push({ lesson: step.lesson, day })
    finishDay(state, steps, day)
  }
  return { served }
}
