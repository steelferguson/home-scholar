// What a plan template adds up to, for the plan editor and the default plan's
// own test: minutes in the app on each weekday, and whether every second
// grade skill gets its idea lesson and some practice by the semester's end.
// Pure functions on the data the Progress section loads (progressApi.js).
import { onPlanDay, rotationPick, isGroup } from './dailyPlan.js'
import { planCourses } from './parentProgress.js'
import { createForecast, forecastCourses, isSchoolDay, nextSchoolDay, schoolDayOnOrAfter } from './planForecast.js'
import { shortDate } from './report.js'

// ---- Minutes ----
// Per lesson, from playing the first weeks (docs/FIRST_WEEK_WALKTHROUGH.md,
// "Time per lesson"). Math Practice and later passages run a little longer as
// the semester goes on. Courses not measured use their lesson type.
export const LESSON_MINUTES = {
  'math-facts': 3.3, 'times-tables': 3.3, 'math-strategies': 3.3, 'math-ideas': 5.2, 'money-smart': 5.2, 'math-practice': 4,
  'reading-skills': 7.5, 'reading-2': 7.3, 'reading-stories': 7.3, 'word-work-2': 6.6, 'grammar-2': 6, 'grammar-ideas': 3.8, 'writing-2': 9,
  'science-2': 8.1, 'science-practice': 5.2, 'social-2': 5.7, 'social-practice': 5.8, 'mind-quest': 5.9, 'typing-1': 2.6,
}
const OTHER_MINUTES = 5
const REVIEW_MINUTES = 4 // a practice set; only on days a skill is due
const minutesOf = slug => LESSON_MINUTES[slug] ?? OTHER_MINUTES
const mean = list => list.reduce((sum, n) => sum + n, 0) / (list.length || 1)

// [{ minutes, review }] for Monday to Friday: a usual day's app minutes, and
// what a review adds when one is due. A slot that runs once (the check-up) and
// off-screen cards are not counted. existing(slug): does the course have
// lessons. A paired course and a group count as the average of their courses.
export function weekMinutes(slots = [], existing = () => true) {
  return [1, 2, 3, 4, 5].map(day => {
    let minutes = 0, review = 0
    for (const slot of slots) {
      if (!onPlanDay(slot, day)) continue
      const { kind, config: c = {} } = slot
      if (c.once === true || kind === 'offline') continue
      if (kind === 'review') { review += REVIEW_MINUTES; continue }
      if (kind !== 'rotate') { if (existing(c.course)) minutes += minutesOf(c.course); continue }
      const withPartner = slug => mean([slug, c.pairs?.[slug]].filter(s => s && existing(s)).map(minutesOf))
      if (c.mode === 'round_robin') {
        const open = (c.courses || []).map(entry => [entry].flat().filter(existing)).filter(entry => entry.length)
        if (open.length) minutes += mean(open.map(entry => mean(entry.map(withPartner))))
        continue
      }
      const pick = rotationPick(c.courses || [], day, existing)
      if (pick) minutes += isGroup(pick) ? mean(pick.map(withPartner)) : withPartner(pick)
    }
    return { minutes: Math.round(minutes), review }
  })
}

// ---- Skills by the end of the semester ----
const TIMES = 'times-tables' // waits until he is ready; a parent adds it

// The Progress section's courses as another template would use them.
export function coursesFor(courses, slots) {
  const how = planCourses(slots)
  return courses.map(c => ({ ...c, planned: how.get(c.slug) || null, mine: c.mine || how.has(c.slug) }))
}

// One row per skill a course can teach:
//   { skill, idea, practice, missing: [{ role, slug }], waiting }
// idea and practice are the day the first one comes up ('done' when it
// already has, null when never before `end`, undefined when no course has
// one). missing names the course that would have brought it. waiting: its only
// practice is Times Tables and the plan has no Times Tables step.
export function skillReach({ courses, slots, map, from, end, readingStart = 0 }) {
  const all = coursesFor(courses, slots)
  const { served } = forecastCourses(createForecast(all.filter(c => c.planned), { readingStart }), slots, from)
  const when = new Map()
  for (const c of all) for (const l of c.lessons) if (l.done) when.set(`${c.slug}:${l.number}`, 'done')
  for (const [slug, list] of Object.entries(served)) for (const s of list) if (s.day <= end) when.set(`${slug}:${s.lesson.number}`, s.day)
  const bySlug = new Map(all.map(c => [c.slug, c]))
  const first = days => (days.includes('done') ? 'done' : days.sort()[0] || null)
  return (map?.skills || []).map(skill => {
    const lessons = role => (skill.sources || []).filter(s => s.role === role && bySlug.get(s.course)?.lessons.some(l => l.number === s.lesson_number))
    const row = { skill, idea: undefined, practice: undefined, missing: [], waiting: false }
    for (const [key, role] of [['idea', 'concept'], ['practice', 'practice']]) {
      const list = lessons(role)
      if (!list.length) continue
      row[key] = first(list.map(s => when.get(`${s.course}:${s.lesson_number}`)).filter(Boolean))
      if (row[key]) continue
      if (list.every(s => s.course === TIMES) && !bySlug.get(TIMES).planned) row.waiting = true
      else row.missing.push({ role: key, slug: (list.find(s => bySlug.get(s.course).planned) || list[0]).course })
    }
    return row
  }).filter(row => row.idea !== undefined || row.practice !== undefined)
}

const names = (list, max = 3) => (list.length > max ? `${list.slice(0, max).join(', ')} and ${list.length - max} more`
  : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0])

// One plain line on the whole template: { ok, line, short: [{ slug, title, planned, skills }] }.
// null when there is nothing to judge (the semester is over, or no map).
export function planVerdict({ courses, slots, map, semester, today, readingStart = 0, todayBuilt = false }) {
  if (!map?.skills || !semester || today > semester.end) return null
  const next = todayBuilt || !isSchoolDay(today) ? nextSchoolDay(today) : today
  const from = schoolDayOnOrAfter(semester.start > next ? semester.start : next)
  const rows = skillReach({ courses, slots, map, from, end: semester.end, readingStart })
  if (!rows.length) return null
  const by = shortDate(semester.end), how = planCourses(slots)
  const short = new Map()
  for (const row of rows) for (const { slug } of row.missing) {
    if (!short.has(slug)) short.set(slug, { slug, title: courses.find(c => c.slug === slug)?.title || slug, planned: how.has(slug), skills: [] })
    const { skills } = short.get(slug)
    if (!skills.includes(row.skill.name)) skills.push(row.skill.name)
  }
  const list = [...short.values()].sort((a, b) => b.skills.length - a.skills.length)
  if (!list.length) return { ok: true, short: [], line: `With this plan every skill is reached by ${by}.${rows.some(r => r.waiting) ? ' Times tables are not counted: they wait until you add them.' : ''}` }
  const say = c => (c.planned ? `${c.title} falls short: ${names(c.skills)} would not come up in time.` : `${c.title} is not in the plan: ${names(c.skills)} would be missed.`)
  return { ok: false, short: list, line: `By ${by}, ${list.slice(0, 2).map(say).join(' ')}${list.length > 2 ? ` ${names(list.slice(2).map(c => c.title))} would fall short too.` : ''}` }
}
