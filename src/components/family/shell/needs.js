// What is waiting on the parent, and today at a glance. Pure functions, tested
// in tests/parent-shell.test.js; the data comes from todayData.js.
import { addDays, isoWeekday } from '../../../lib/engagement.js'
import { minutesUsed } from '../../../lib/timeBudget.js'
import { hasTimesTables, timesTablesReady } from '../../../lib/timesTables.js'

export const FLUENCY_DUE_DAYS = 21
// How many school days back an unopened or unfinished plan is worth a mention.
export const LOOK_BACK_DAYS = 3

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayName = day => { const [, m, d] = day.split('-').map(Number); return `${MONTHS[m - 1]} ${d}` }
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const joinNames = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

// Past school days whose plan was never opened, or was left unfinished, from
// shaped report days (src/lib/report.js), oldest first. Days before the first
// plan in view do not count (the child had not started, or was on a break),
// and neither does a day the parent skipped completely.
export function missedDays(days, today, lookBack = LOOK_BACK_DAYS) {
  const past = days.filter(d => d.schoolDay && d.day < today).sort((a, b) => a.day.localeCompare(b.day))
  const first = past.findIndex(d => d.planned > 0)
  if (first < 0) return { unopened: [], unfinished: [] }
  const recent = past.slice(Math.max(first, past.length - lookBack))
  return {
    unopened: recent.filter(d => !d.planned),
    unfinished: recent.filter(d => d.planned > 0 && d.completed + d.skipped < d.planned),
  }
}

// The newest finished check-up, when its starting points are still waiting.
export function waitingCheckup(runs = []) {
  const latest = runs.filter(run => run.finished_at && run.outcome).sort((a, b) => String(b.finished_at).localeCompare(String(a.finished_at)))[0]
  return latest && !latest.applied ? latest : null
}

// { due, last } where last is the newest check's day, or null when there is none.
export function fluencyDue(checks = [], today) {
  const last = checks.map(check => String(check.school_day || '')).sort().pop() || null
  return { due: !last || last < addDays(today, -FLUENCY_DUE_DAYS), last }
}

// today: 'YYYY-MM-DD'. waiting: { [childId]: count } from the review queue, or
// null when it could not be read. children: [{ child, planned, runs, checks,
// week, lastWeek, facts, template }]; week and lastWeek are shaped reports,
// facts are skill progress rows and template the plan template rows. A part that could
// not be read is null and adds nothing.
// Returns [{ id, section, hash, childId, title, detail }], most pressing first.
export function needsYou({ today, waiting = null, children = [] }) {
  const items = []
  const planned = children.filter(c => c.planned)

  if (isoWeekday(today) >= 5) {
    const ready = planned.filter(c => c.week && !c.week.empty)
    if (ready.length) items.push({ id: 'summary', section: 'week', title: 'This week’s summary is ready', detail: `A one page look back for ${joinNames(ready.map(c => c.child.name))}.` })
  }

  for (const { child, runs } of children) {
    const run = waitingCheckup(runs || [])
    if (run) items.push({ id: `checkup-${child.id}`, section: 'checkups', title: `Apply ${child.name}’s starting points`,
      detail: `${run.lesson_title || run.outcome.title || 'A check-up'} is finished. Lessons start in the right place once you apply it.` })
  }

  const counts = children.map(({ child }) => ({ name: child.name, n: waiting?.[child.id] || 0 })).filter(c => c.n > 0)
  const total = counts.reduce((sum, c) => sum + c.n, 0)
  if (total) items.push({ id: 'review', section: 'review', title: `${plural(total, 'piece')} of work to review`,
    detail: counts.length > 1 ? counts.map(c => `${c.name} ${c.n}`).join(', ') : `From ${counts[0].name}. A sticker or a short note is enough.` })

  for (const { child, week, lastWeek } of planned) {
    const { unopened, unfinished } = missedDays([...(lastWeek?.days || []), ...(week?.days || [])], today)
    const names = days => joinNames(days.map(d => `${d.label} ${d.date}`))
    const bits = [unopened.length && `Not opened: ${names(unopened)}.`, unfinished.length && `Left unfinished: ${names(unfinished)}.`].filter(Boolean)
    if (bits.length) items.push({ id: `missed-${child.id}`, section: 'reports', childId: child.id, title: `${child.name} has ${plural(unopened.length + unfinished.length, 'school day')} to catch up on`, detail: bits.join(' ') })
  }

  for (const { child, week } of planned) {
    const stuck = week?.skills?.stuck || []
    if (stuck.length) items.push({ id: `stuck-${child.id}`, section: 'reports', childId: child.id, title: `${child.name} could use help with ${plural(stuck.length, 'skill')}`,
      detail: stuck.length > 3 ? `${stuck.slice(0, 3).map(s => s.name).join(', ')} and ${stuck.length - 3} more.` : `${joinNames(stuck.map(s => s.name))}.` })
  }

  for (const { child, checks } of planned) {
    if (!checks) continue
    const { due, last } = fluencyDue(checks, today)
    if (due) items.push({ id: `fluency-${child.id}`, section: 'checkups', hash: '#fluency', childId: child.id, title: `Time for a reading fluency check with ${child.name}`,
      detail: last ? `The last one was ${dayName(last)}. It takes one minute of reading.` : 'There is none yet. It takes one minute of reading.' })
  }

  for (const { child, facts, template } of planned) if (template?.length && timesTablesReady(facts) && !hasTimesTables(template)) items.push({
    id: `times-${child.id}`, section: 'plan', hash: '#times-tables', childId: child.id, title: `${child.name} is ready for times tables`,
    detail: 'Adding and taking away to 20 are mastered. One tap in Plan swaps a Math Facts set for them.' })
  return items
}

// Today's plan from the week report: status 'none' (nothing planned yet),
// 'rest' (every step skipped), 'done' or 'open', with steps marked
// 'done' | 'skipped' | 'todo'.
export function todayPlan(week, today) {
  const day = week?.days?.find(d => d.day === today)
  const steps = (day?.steps || []).map(step => ({ ...step, status: step.completed ? 'done' : step.skipped ? 'skipped' : 'todo' }))
  const done = steps.filter(step => step.status === 'done').length
  const total = steps.filter(step => step.status !== 'skipped').length
  return { steps, done, total, schoolDay: isoWeekday(today) <= 5, extra: day?.extraLessons || [],
    status: !steps.length ? 'none' : !total ? 'rest' : done === total ? 'done' : 'open' }
}

export function appTime(screen) {
  const budget = Number(screen?.daily_minutes_budget)
  return { used: minutesUsed(screen?.completed_at || []), budget: budget > 0 ? budget : null }
}

const QUEST_NAMES = { plan_days: 'Plan days', passages: 'Passages read', books: 'Books logged', skills: 'New skills mastered' }
export const questParts = quest => (quest?.parts || []).map(part => ({ ...part, name: QUEST_NAMES[part.id] || part.label, count: Math.min(part.count, part.target) }))
