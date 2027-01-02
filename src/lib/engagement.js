import { worksheetUrl } from './printables/worksheet.js'

// Streaks, the weekly quest and weekly badges (SECOND_GRADE_PLAN.md 6.2).
// The database (scripts/setup_engagement.sql, child_engagement()) is the real
// rule; this file is the same rule in JavaScript so it can be unit tested, so
// the offline fixture behaves like production, and so tests/engagement-db.mjs
// can check the two agree. Change both together.
//
// Streak: school days (Monday to Friday, Chicago dates) on which the daily plan
// was finished (every step that was not skipped is done).
//   - a finished day counts +1 (a finished weekend day counts too, as a bonus)
//   - a weekend day that was not finished never breaks the streak
//   - a "rest day" (a parent skipped every step: a sick day) never breaks it
//     and does not count
//   - today never breaks it while it is still going
//   - any other weekday (no plan at all, or a plan left unfinished) ends it
// Days before the child's first plan day are not looked at.
//
// Weekly quest (Monday to Sunday, Chicago dates). All four parts done earns
// that week's badge. No money: the wallet rules do not change.

export const QUEST = [
  { id: 'plan_days', label: 'Finish your plan 4 days', target: 4, icon: '📅' },
  { id: 'passages', label: 'Read 5 passages', target: 5, icon: '📖' },
  { id: 'books', label: 'Log 3 real books', target: 3, icon: '📚' },
  { id: 'skills', label: 'Master 1 new skill', target: 1, icon: '⭐' },
]

export function chicagoDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

const toUtc = day => new Date(`${day}T12:00:00Z`)
export function addDays(day, days) {
  const d = toUtc(day)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
// ISO weekday: Monday 1 to Sunday 7.
export const isoWeekday = day => ((toUtc(day).getUTCDay() + 6) % 7) + 1
export const isWeekend = day => isoWeekday(day) >= 6
export const weekStart = day => addDays(day, 1 - isoWeekday(day))

// One day's plan rows, counted: { total, done, skipped } where done counts
// finished steps (a finished step is never skipped).
//   'none'    no plan rows that day
//   'rest'    every step skipped by a parent (a sick day)
//   'done'    every step that was not skipped is finished
//   'partial' anything else
export function dayStatus(counts) {
  const total = Number(counts?.total) || 0
  const done = Number(counts?.done) || 0
  const skipped = Number(counts?.skipped) || 0
  if (total <= 0) return 'none'
  if (total - skipped <= 0) return 'rest'
  return done >= total - skipped ? 'done' : 'partial'
}

// 'count' | 'neutral' | 'break' for one day of the streak.
function dayEffect(day, status, today) {
  if (status === 'done') return 'count'
  if (status === 'rest' || isWeekend(day) || day === today) return 'neutral'
  return 'break'
}

// days: { 'YYYY-MM-DD': { total, done, skipped } }. today: 'YYYY-MM-DD'.
// Returns { current, best, today_done, week } where week is Monday to Friday
// of today's week: [{ day, status }] with status
//   'done' | 'rest' | 'today' (still to do) | 'missed' | 'upcoming' | 'none' (before the first plan day)
export function streakFrom(days = {}, today = chicagoDate()) {
  const known = Object.keys(days).filter(day => day <= today && /^\d{4}-\d{2}-\d{2}$/.test(day)).sort()
  const first = known[0] || null
  const status = day => dayStatus(days[day])
  let current = 0, best = 0, run = 0
  if (first) {
    for (let day = first; day <= today; day = addDays(day, 1)) {
      const effect = dayEffect(day, status(day), today)
      if (effect === 'count') run += 1
      else if (effect === 'break') run = 0
      best = Math.max(best, run)
    }
    current = run
  }
  const monday = weekStart(today)
  const week = [0, 1, 2, 3, 4].map(i => {
    const day = addDays(monday, i)
    const s = status(day)
    return {
      day,
      status: day > today ? 'upcoming' : s === 'done' ? 'done' : s === 'rest' ? 'rest' : day === today ? 'today'
        : !first || day < first ? 'none' : 'missed',
    }
  })
  return { current, best, today_done: status(today) === 'done', week }
}

// counts: { plan_days, passages, books, skills } for one week.
export function questProgress(counts = {}) {
  const parts = QUEST.map(({ id, label, target }) => {
    const count = Math.max(0, Math.floor(Number(counts[id]) || 0))
    return { id, label, count, target, done: count >= target }
  })
  return { parts, complete: parts.every(part => part.done) }
}

// The friendly line under the flame. Never scolds: a streak that ended just
// starts again.
export function streakMessage(streak) {
  const current = streak?.current || 0, best = streak?.best || 0
  if (streak?.today_done) return current > 1 ? `${current} school days in a row. Amazing!` : 'Plan done today. Your streak is lit!'
  if (current > 0) return 'Finish today’s plan to keep your flame going.'
  if (best > 0) return 'A fresh start! Finish today’s plan to light a new flame.'
  return 'Finish today’s plan to light your flame.'
}

// Reading log entries (work_items rows with kind 'reading_log') for "My books".
export const MINUTE_STEP = 5
export const MAX_MINUTES = 180
export const MAX_TITLE = 120
export const MAX_SENTENCE = 300
export function clampMinutes(value) {
  const n = Math.round((Number(value) || 0) / MINUTE_STEP) * MINUTE_STEP
  return Math.min(MAX_MINUTES, Math.max(MINUTE_STEP, n))
}

// Returns a message for the child, or null when the log can be saved.
export function readingLogProblem({ title, minutes, stars }) {
  if (!String(title || '').trim()) return 'Write the name of your book.'
  if (String(title).trim().length > MAX_TITLE) return 'That book name is too long.'
  if (!(Number(minutes) >= MINUTE_STEP && Number(minutes) <= MAX_MINUTES)) return 'How many minutes did you read?'
  if (!(Number.isInteger(Number(stars)) && stars >= 1 && stars <= 5)) return 'Tap the stars to say how much you liked it.'
  return null
}

// The work_items row a reading log saves (see src/lib/workItems.js).
export function readingLogRow(profileId, { title, minutes, stars, sentence }) {
  return {
    profile_id: profileId, lesson_id: null, kind: 'reading_log', mode: 'typed',
    title: String(title || '').trim().slice(0, MAX_TITLE),
    prompt: null,
    body: String(sentence || '').trim().slice(0, MAX_SENTENCE) || null,
    planner: { minutes: clampMinutes(minutes), stars: Math.min(5, Math.max(1, Math.round(Number(stars) || 1))) },
    checklist: [],
  }
}

// planner jsonb of a reading log: { minutes, stars } (older or odd rows may
// hold a list; read what is there).
export function logDetails(row) {
  const planner = row?.planner && !Array.isArray(row.planner) && typeof row.planner === 'object' ? row.planner : {}
  const minutes = Number(planner.minutes) > 0 ? Math.round(Number(planner.minutes)) : 0
  const stars = Number(planner.stars) >= 1 ? Math.min(5, Math.round(Number(planner.stars))) : 0
  return { minutes, stars }
}

// Book log entries this week that count toward the quest: one per book per
// day (logging the same book twice on one day counts once). Mirrors the SQL.
export function countBookLogs(rows = [], today = chicagoDate()) {
  const from = weekStart(today), to = addDays(from, 6)
  const seen = new Set()
  for (const row of rows) {
    if (row.kind && row.kind !== 'reading_log') continue
    const day = row.created_at ? chicagoDate(new Date(row.created_at)) : null
    if (!day || day < from || day > to) continue
    seen.add(`${day}|${String(row.title || '').trim().toLowerCase()}`)
  }
  return seen.size
}

// "My books": newest first, with totals.
export function bookShelf(rows = [], today = chicagoDate()) {
  const logs = rows.filter(row => !row.kind || row.kind === 'reading_log')
    .map(row => ({ id: row.id, title: row.title || 'A book', sentence: row.body || '', createdAt: row.created_at, ...logDetails(row) }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const titles = new Set(logs.map(log => log.title.trim().toLowerCase()))
  return {
    logs,
    totalMinutes: logs.reduce((sum, log) => sum + log.minutes, 0),
    books: titles.size,
    thisWeek: countBookLogs(rows, today),
  }
}

// Offline steps that open the reading log: a slot config may say
// "form": "reading_log"; otherwise an off-screen step about reading a book.
export function stepForm(step) {
  if (!step || step.kind !== 'offline') return null
  if (step.form) return step.form === 'reading_log' ? 'reading_log' : null
  if (worksheetUrl(step.title)) return null
  return /\bread(ing)?\b/i.test(`${step.title || ''} ${step.label || ''}`) ? 'reading_log' : null
}

// Reading log rows (work_items, kind 'reading_log') for one child. [] on any failure.
export async function loadBookLogs(client, profileId) {
  if (!client || !profileId) return []
  try {
    const { data, error } = await client.from('work_items').select('id,kind,title,body,planner,created_at')
      .eq('profile_id', profileId).eq('kind', 'reading_log').order('created_at', { ascending: false }).limit(200)
    return error ? [] : data || []
  } catch { return [] }
}
