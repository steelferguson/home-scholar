// The arithmetic behind the parent's Progress section: semester dates, course
// progress and pace, the skills drill-down, the weekly changes strip and the
// "Tomorrow" list. Pure functions (tests/parent-progress.test.js); the page
// loads the data (components/family/progress/progressApi.js).
import { addDays, chicagoDate, isReviewDue, dueForReview, skillIndex, ruleFor, masteryProgress } from './skills.js'
import { coverage, coverageState, subjectForCourse, subjectName, shapeReport, weekStart, shortDate, pct } from './report.js'
import { planKey } from './planOrder.js'
import {
  createForecast, forecastCourses, forecastDay, finishDay, schoolDayOnOrAfter, nextSchoolDay, schoolDaysBetween, isSchoolDay, isoWeekday,
} from './planForecast.js'

export const SEMESTER_WEEKS = 18 // SECOND_GRADE_PLAN.md section 5
const DAY = /^\d{4}-\d{2}-\d{2}$/
const realDay = day => DAY.test(day || '') && !Number.isNaN(Date.parse(`${day}T12:00:00Z`)) && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day

// ---- Semester dates ----
// Until a parent sets them: 18 school weeks from the first Monday on or after
// January 4. From July on that is next January.
export function defaultSemester(today = chicagoDate()) {
  const year = Number(today.slice(0, 4)) + (today.slice(5, 7) >= '07' ? 1 : 0)
  let start = `${year}-01-04`
  while (isoWeekday(start) !== 1) start = addDays(start, 1)
  return semesterFrom(start)
}
export const semesterFrom = start => ({ start, end: addDays(weekStart(start), SEMESTER_WEEKS * 7 - 3) })
export function semesterProblem({ start, end } = {}) {
  if (!realDay(start) || !realDay(end)) return 'Pick a start date and an end date.'
  if (end <= start) return 'The end date has to be after the start date.'
  if (end > addDays(start, 366)) return 'Keep the semester to a year or less.'
  return null
}
// The saved dates, or the defaults when none (or bad ones) are saved.
export function semesterFor(settings, today = chicagoDate()) {
  const saved = { start: settings?.semester_start, end: settings?.semester_end }
  return semesterProblem(saved) ? { ...defaultSemester(today), isDefault: true } : { ...saved, isDefault: false }
}
// "Week 5 of 18", "Starts Jan 4", "Ended May 7".
export function semesterStatus({ start, end }, today) {
  const weeks = Math.max(1, Math.round(schoolDaysBetween(start, end) / 5))
  if (today < start) return `Starts ${shortDate(start)}. ${weeks} school weeks.`
  if (today > end) return `Ended ${shortDate(end)}.`
  const week = Math.floor((Date.parse(weekStart(today)) - Date.parse(weekStart(start))) / 6048e5) + 1
  return `Week ${Math.min(week, weeks)} of ${weeks}.`
}

// ---- Courses and lessons for one child ----
// rows: the Supabase tables' rows; assigned: course ids; slots: the plan
// template. Kids courses only. A course counts as his when it is assigned or
// the plan uses it.
export function childCourses({ courses = [], lessons = [], progress = [], assigned = [], slots = [] }) {
  const finished = new Map(progress.filter(p => p.status === 'completed').map(p => [p.lesson_id, p.completed_at ? chicagoDate(new Date(p.completed_at)) : null]))
  const inPlan = planCourses(slots)
  const byCourse = new Map()
  for (const l of lessons) (byCourse.get(l.course_id) || byCourse.set(l.course_id, []).get(l.course_id)).push(l)
  return courses.filter(c => c.audience === 'kids').map(c => {
    const list = (byCourse.get(c.id) || []).map(l => ({ id: l.id, slug: c.slug, course: c.title, number: l.lesson_number, title: l.title, type: l.lesson_type, url: l.content_url || null,
      done: finished.has(l.id), doneDay: finished.get(l.id) || null }))
      .sort((a, b) => planKey(c.slug, a.number) - planKey(c.slug, b.number) || a.number - b.number)
    return { id: c.id, slug: c.slug, title: c.title, subject: subjectForCourse(c.slug), sort: c.sort_order ?? 999,
      planned: inPlan.get(c.slug) || null, mine: assigned.includes(c.id) || inPlan.has(c.slug), lessons: list }
  }).filter(c => c.lessons.length)
}

// How the template uses each course: 'fixed' (the same lesson every day),
// 'once', or 'next' (it moves through the course).
export function planCourses(slots = []) {
  const how = new Map()
  const set = (slug, kind) => { if (typeof slug === 'string' && slug && how.get(slug) !== 'next') how.set(slug, kind) }
  for (const slot of slots) {
    const c = slot.config || {}
    if (slot.kind === 'course_lesson') set(c.course, c.once === true ? (how.get(c.course) || 'once') : 'fixed')
    else if (slot.kind === 'next_lesson') set(c.course, 'next')
    else if (slot.kind === 'rotate') for (const slug of [...(c.courses || []).flat(), ...Object.values(c.pairs || {})]) set(slug, 'next')
  }
  return how
}

// { "math-practice:12": ["add2.regroup"] }: the map's skills for each lesson.
export function lessonSkills(map) {
  const out = {}
  for (const skill of map?.skills || []) for (const s of skill.sources || []) {
    if (!s.course || !Number.isInteger(s.lesson_number)) continue
    const list = out[`${s.course}:${s.lesson_number}`] ||= []
    if (!list.includes(skill.id)) list.push(skill.id)
  }
  return out
}

// ---- Pace ----
// Today's plan steps ([{ lesson_id, course_slug, title, skipped }], from the
// week report) as forecast steps, for "if he finishes today's plan".
function todayAsSteps(courses, steps) {
  const bySlug = new Map(courses.map(c => [c.slug, c]))
  return (steps || []).filter(s => !s.skipped && s.course_slug).map(s => {
    const list = bySlug.get(s.course_slug)?.lessons || []
    const lesson = list.find(l => l.id === s.lesson_id) || list.find(l => l.title === s.title)
    return lesson && { slug: s.course_slug, lesson }
  }).filter(Boolean)
}
const planOnly = courses => courses.filter(c => c.planned)
const startState = ({ courses, readingStart, today, todaySteps }) => {
  const state = createForecast(planOnly(courses), { readingStart })
  if (todaySteps?.length) finishDay(state, todayAsSteps(courses, todaySteps), today)
  return state
}

// One entry per course:
// { course, status, total, done, left, next, lastDay, finishDay, perWeek, reach, missing, extraPerWeek, hasSkills }
//   status  done         every lesson finished
//           on_pace      finishes by the end date
//           enough       does not finish, but every skill in it comes up by then
//           short        leaves some skills unpracticed here (another course teaches them)
//           late         leaves skills, or concept lessons, he will not meet at all
//           over         the end date has passed with lessons left
//           daily        the same sets every day; nothing to finish
//           not_in_plan  the plan does not move through it
//   reach   lessons done by the end date; missing: skill ids left out by then;
//   extraPerWeek: more lessons a week that would bring them in.
export function coursePaces({ courses, slots, semester, today, map, readingStart = 0, todaySteps = [] }) {
  const mine = courses.filter(c => c.mine)
  const state = startState({ courses, readingStart, today, todaySteps })
  // With a plan already open today, new lessons start on the next school day.
  const next = todaySteps.length || !isSchoolDay(today) ? nextSchoolDay(today) : today
  const from = schoolDayOnOrAfter(semester.start > next ? semester.start : next)
  // The next lesson is the first one not done, even when today's plan already holds it.
  const order = createForecast(mine, { readingStart })
  const { served } = forecastCourses(state, slots, from)
  const skillsOf = lessonSkills(map)
  const idsFor = l => skillsOf[`${l.slug}:${l.number}`] || []
  const weeksLeft = schoolDaysBetween(from, semester.end) / 5
  const runs = mine.map(course => {
    const list = served[course.slug] || []
    const open = course.lessons.filter(l => !l.done)
    const byEnd = list.filter(s => s.day <= semester.end).map(s => s.lesson)
    // Lessons today's plan is about to finish are in neither list; count them as reached.
    const ahead = new Set(list.map(s => s.lesson.id))
    const todays = list.length ? open.filter(l => !ahead.has(l.id) && todayAsSteps([course], todaySteps).some(s => s.lesson.id === l.id)) : []
    return { course, list, open, reached: [...course.lessons.filter(l => l.done), ...todays, ...byEnd], byEnd }
  })
  const metAnywhere = new Set(runs.flatMap(r => r.reached.flatMap(idsFor)))
  return runs.map(({ course, list, open, reached, byEnd }) => {
    const total = course.lessons.length
    const days = course.lessons.map(l => l.doneDay).filter(Boolean).sort()
    const base = { course, total, done: total - open.length, left: open.length, next: order.get(course.slug)?.open[0] || null, lastDay: days.at(-1) || null,
      finishDay: null, perWeek: null, reach: reached.length, missing: [], extraPerWeek: 0, hasSkills: course.lessons.some(l => idsFor(l).length > 0) }
    if (!open.length) return { ...base, status: 'done' }
    if (course.planned === 'fixed') return { ...base, status: 'daily' }
    if (course.planned !== 'next') return { ...base, status: 'not_in_plan' }
    if (weeksLeft <= 0) return { ...base, status: 'over' }
    const finishes = reached.length + list.length - byEnd.length >= total
    const finishDay = finishes ? list.at(-1)?.day || today : null
    const lastDay = list.at(-1)?.day
    const perWeek = list.length ? list.length / Math.max(1, schoolDaysBetween(from, lastDay) / 5) : 0
    const paced = { ...base, finishDay, perWeek }
    if (finishDay && finishDay <= semester.end) return { ...paced, status: 'on_pace' }
    // What is left after the end date, and the lessons it takes to meet every skill once.
    const met = new Set(reached.flatMap(idsFor))
    const after = list.slice(byEnd.length)
    const missing = []
    let need = 0
    after.forEach(({ lesson }, i) => {
      const fresh = idsFor(lesson).filter(id => !met.has(id) && !missing.includes(id))
      if (fresh.length) { missing.push(...fresh); need = i + 1 }
    })
    const concept = course.lessons.every(l => l.type === 'visual')
    if (concept) need = after.length
    if (!need) return { ...paced, status: 'enough' }
    const nowhere = missing.some(id => !metAnywhere.has(id))
    return { ...paced, status: concept || nowhere ? 'late' : 'short', missing, extraPerWeek: Math.max(1, Math.ceil(need / weeksLeft)) }
  })
}

export const PACE_LABELS = {
  done: 'Finished', on_pace: 'On pace', enough: 'Enough for the semester', short: 'Some practice left over', late: 'Will not finish in time',
  over: 'Semester over', daily: 'Every day', not_in_plan: 'Not in the plan',
}
const number = n => (n < 1 ? 'less than one lesson' : `about ${Math.round(n * 2) / 2} ${Math.round(n * 2) / 2 === 1 ? 'lesson' : 'lessons'}`)
const some = (names, max = 4) => (names.length > max ? `${names.slice(0, max).join(', ')} and ${names.length - max} more` : names.join(', '))

// The pace in words: { line, fix }. `skillName` turns ids into names.
export function paceText(pace, { name = 'Your child', end, skillName = id => id } = {}) {
  const { status, course, perWeek, finishDay, extraPerWeek: extra, left } = pace
  const by = end ? shortDate(end) : 'the end date'
  const rate = perWeek == null ? '' : `The plan brings ${number(perWeek)} a week.`
  const until = finishDay ? ` At this pace ${name} finishes around ${longDate(finishDay)}.` : ' At this pace it runs for more than a year.'
  const add = extra >= 5 ? `Add a ${course.title} step to every day in Daily plans.`
    : `Add ${extra === 1 ? 'one more' : `${extra} more`} ${course.title} ${extra === 1 ? 'day' : 'days'} a week in Daily plans, or open ${extra === 1 ? 'an extra one' : 'extra ones'} from My path.`
  switch (status) {
    case 'done': return { line: 'Every lesson is done. The plan may bring some back as practice.', fix: null }
    case 'daily': return { line: 'The plan uses the same sets every day, so there is nothing to finish. The other sets are extra practice.', fix: null }
    case 'not_in_plan': return course.slug === 'checkups'
      ? { line: 'The Getting Started check comes up once. The others are for weeks 6, 12 and 18.', fix: 'When the week comes, add it in Daily plans as a fixed lesson, or open it from the child’s side.' }
      : { line: `Not in the daily plan, so it only moves when ${name} opens it as extra practice.`, fix: 'That is fine for extra practice. To make it regular, add it in Daily plans.' }
    case 'over': return { line: `The semester end date has passed with ${left} ${left === 1 ? 'lesson' : 'lessons'} left.`, fix: 'Move the end date to see a new estimate.' }
    case 'on_pace': return { line: `${rate}${until}`, fix: null }
    case 'enough': return { line: `${rate}${until}`, fix: `This course has more lessons than the semester needs, and that is fine. ${pace.hasSkills ? `Every skill in it comes up by ${by}; the rest is extra practice.` : 'It is enrichment, so there is no need to finish it.'}` }
    case 'short': return { line: `${rate}${until}`, fix: `By ${by} it will not have practiced: ${some(pace.missing.map(skillName))}. Another course teaches ${pace.missing.length === 1 ? 'it' : 'them'}. ${add}` }
    default: return { line: `${rate}${until}`, fix: `${pace.missing.length ? `By ${by} it will not have reached: ${some(pace.missing.map(skillName))}. ` : `It will not finish by ${by}. `}${add}` }
  }
}
const THIS_YEAR = () => chicagoDate().slice(0, 4)
export const longDate = day => (day ? `${shortDate(day)}${day.slice(0, 4) === THIS_YEAR() ? '' : `, ${day.slice(0, 4)}`}` : '')

// Courses under their subject, in the report's subject order.
const SUBJECT_ORDER = ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social', 'enrichment', 'spanish', 'checkup', 'other']
export function bySubject(items, courseOf = x => x) {
  const groups = new Map()
  for (const item of items) { const s = courseOf(item).subject; groups.set(s, [...groups.get(s) || [], item]) }
  return [...groups].sort(([a], [b]) => SUBJECT_ORDER.indexOf(a) - SUBJECT_ORDER.indexOf(b))
    .map(([subject, list]) => ({ subject, name: subjectName(subject), items: list.sort((a, b) => courseOf(a).sort - courseOf(b).sort || courseOf(a).title.localeCompare(courseOf(b).title)) }))
}

// ---- Tomorrow ----
// What the plan would bring on the next school day if today's plan gets done.
export function tomorrowPlan({ courses, slots, today, map, progress = {}, readingStart = 0, todaySteps = [] }) {
  const day = nextSchoolDay(today)
  const state = startState({ courses, readingStart, today, todaySteps })
  const find = lessonFinder(courses)
  const index = skillIndex(map)
  // plan_review_lesson(): the most overdue skill a lesson can practice, by the lesson used longest ago.
  const review = used => {
    for (const id of dueForReview(map, progress, day)) {
      const options = (index.get(id).sources || []).filter(s => s.role === 'practice').map(s => find(s.course, s.lesson_number)).filter(l => l && !used.has(l.id))
      if (!options.length) continue
      const known = options.filter(l => l.done)
      const lesson = known.length ? known.reduce((a, b) => ((b.doneDay || '') < (a.doneDay || '') ? b : a)) : options[0]
      return { slug: lesson.slug, lesson, skill: id }
    }
    return null
  }
  return { day, steps: forecastDay(state, slots, day, { review }).map(s => ({ ...s, courseTitle: s.lesson?.course || s.courseTitle })) }
}
export function lessonFinder(courses) {
  const byKey = new Map(courses.flatMap(c => c.lessons.map(l => [`${c.slug}:${l.number}`, l])))
  return (slug, n) => byKey.get(`${slug}:${n}`) || null
}

// ---- Skills ----
export const SKILL_STATES = ['due', 'mastered', 'practicing', 'learning', 'not_started', 'coming_soon']
export const SKILL_STATE_LABELS = { due: 'Due for review', mastered: 'Mastered', practicing: 'Practicing', learning: 'Learning', not_started: 'Not started', coming_soon: 'Coming soon' }
export function parentSkillState(skill, rec, available, today) {
  return isReviewDue(rec, today) ? 'due' : coverageState(skill, rec, available)
}
const day10 = v => (v ? String(v).slice(0, 10) : null)
// The coverage checklist (lib/report.js) with what a parent asks next: the
// first-try rate, when it was last practiced and when it comes back.
export function skillGroups(map, progress = {}, available = () => true, today = chicagoDate()) {
  const index = skillIndex(map)
  return coverage(map, progress, available).map(subject => {
    const strands = subject.strands.map(strand => ({ strand: strand.strand, skills: strand.skills.map(s => ({ ...s, ...skillNumbers(progress[s.id]), state: parentSkillState(index.get(s.id), progress[s.id], available, today) })) }))
    const counts = Object.fromEntries(SKILL_STATES.map(state => [state, strands.flatMap(s => s.skills).filter(s => s.state === state).length]))
    return { subject: subject.subject, name: subject.name, total: subject.total, counts, strands }
  })
}
export const skillNumbers = rec => ({
  accuracy: pct(rec?.correct_count || 0, rec?.attempt_count || 0), attempts: rec?.attempt_count || 0,
  lastPracticed: day10(rec?.last_practiced), nextReview: day10(rec?.next_review),
})
export function nextReviewText(skill) {
  if (skill.state === 'due') return `Due now (since ${shortDate(skill.nextReview)})`
  if (skill.state === 'mastered' && skill.nextReview) return shortDate(skill.nextReview)
  return 'Once it is mastered'
}

// Everything the detail panel shows for one skill.
export function skillDetail({ map, progress = {}, id, courses, available = () => true, today = chicagoDate() }) {
  const index = skillIndex(map)
  const skill = index.get(id)
  if (!skill) return null
  const rec = progress[id]
  const find = lessonFinder(courses)
  const lessons = role => {
    const seen = new Set()
    return (skill.sources || []).filter(s => s.role === role && s.course).map(s => find(s.course, s.lesson_number))
      .filter(l => l && !seen.has(l.id) && seen.add(l.id))
  }
  // Lessons still to do first, so the next useful one is on top.
  const practice = lessons('practice').sort((a, b) => Number(a.done) - Number(b.done))
  return {
    ...skill, ...skillNumbers(rec), state: parentSkillState(skill, rec, available, today),
    sessions: (rec?.sessions || []).slice(-6).reverse().map(s => ({ day: day10(s.day), correct: s.correct, attempts: s.attempts, pct: pct(s.correct, s.attempts) })),
    toward: Math.round(masteryProgress(rec, ruleFor(id)) * 100), rule: ruleFor(id),
    teach: lessons('concept'), practice,
    before: (skill.prereqs || []).filter(p => index.has(p)).map(p => ({ id: p, name: index.get(p).name, state: parentSkillState(index.get(p), progress[p], available, today) })),
  }
}

// ---- What changed this week ----
// From child_week_report() when it is there; otherwise only what the skill
// rows can tell (mastered this week). null: nothing to show at all.
export function weekChanges(report, map, progress = {}, today = chicagoDate()) {
  const shaped = report ? shapeReport(report, map).skills : null
  if (shaped) return { mastered: shaped.mastered, slipped: shaped.slipped, stuck: shaped.stuck, partial: false }
  const index = skillIndex(map)
  const mastered = Object.entries(progress).filter(([id, r]) => index.has(id) && r.state === 'mastered' && day10(r.mastered_at) >= weekStart(today))
    .map(([id, r]) => ({ id, name: index.get(id).name, day: day10(r.mastered_at) }))
  return { mastered, slipped: [], stuck: [], partial: true }
}

// ---- Library ----
// Courses with the lessons a filter leaves in. filter: { all, subject, text, todo }
export function filterLibrary(courses, { all = false, subject = '', text = '', todo = false } = {}, skillsText = () => '') {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return courses.filter(c => (all || c.mine) && (!subject || c.subject === subject)).map(c => ({ ...c, shown: c.lessons.filter(l => {
    if (todo && l.done) return false
    if (!words.length) return true
    const hay = `${c.title} ${l.title} ${l.number} ${skillsText(l)}`.toLowerCase()
    return words.every(w => hay.includes(w))
  }) })).filter(c => c.shown.length)
}
