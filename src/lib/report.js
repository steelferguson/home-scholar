// Parent report logic (SECOND_GRADE_PLAN.md 8.1). Pure functions, tested in
// tests/report.test.js. The weekly numbers come from child_week_report() in
// scripts/setup_reports.sql; this file shapes them for the page, works out
// week navigation, rolls the skill map up into a coverage checklist, and
// builds the records CSV.
import { chicagoDate, addDays, skillIndex, SUBJECTS } from './skills.js'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const SUBJECT_NAMES = {
  math: 'Math', reading: 'Reading', words: 'Word work', grammar: 'Grammar', writing: 'Writing', science: 'Science',
  social: 'Social studies', spanish: 'Spanish', enrichment: 'Enrichment', checkup: 'Check-ups', offline: 'Off screen', other: 'Other',
}
export const subjectName = id => SUBJECT_NAMES[id] || (id ? id[0].toUpperCase() + id.slice(1) : 'Other')
const SUBJECT_ORDER = ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social', 'spanish', 'enrichment', 'checkup', 'other', 'offline']

// Subject of a plan step or lesson from its course slug: the same rules, in
// the same order, as report_subject() in scripts/setup_reports.sql (the
// report's subject totals and the records export come from the SQL one;
// tests/reports-db.mjs checks the two agree for every course slug).
export const SUBJECT_RULES = [
  ['checkup', /^(checkups?|placement)/],
  ['enrichment', /^(mind-quest|cog|reasoning|typing|keyboard|money-smart)/],
  ['math', /^(math|times-tables|easy-math|money|clocks?|place-value|fractions|geometry|measurement)/],
  ['reading', /^reading/],
  ['words', /^(sight-words|words?-|word-work|spelling|phonics|vocab)/],
  ['grammar', /^grammar/],
  ['writing', /^writing/],
  ['science', /^science/],
  ['social', /^social/],
  ['spanish', /^spanish/],
]
export function subjectForCourse(slug, kind = null) {
  if (kind === 'offline') return 'offline'
  if (slug == null) return 'other'
  return SUBJECT_RULES.find(([, pattern]) => pattern.test(slug))?.[0] || 'other'
}

// ---- Weeks (Monday start, Chicago dates as 'YYYY-MM-DD') ----
const weekday = day => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7 // 0 = Monday
export const weekStart = day => addDays(day, -weekday(day))
export const currentWeekStart = (now = new Date()) => weekStart(chicagoDate(now))
export const shiftWeek = (start, weeks) => addDays(weekStart(start), 7 * weeks)
export const weekDays = start => Array.from({ length: 7 }, (_, i) => addDays(weekStart(start), i))

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parts = day => day.split('-').map(Number)
export const shortDate = day => { const [, m, d] = parts(day); return `${MONTHS[m - 1]} ${d}` }
// "Nov 30 to Dec 4, 2026": the school days of the week.
export function weekLabel(start) {
  const from = weekStart(start), to = addDays(from, 4)
  const [y1, m1, d1] = parts(from), [y2, m2, d2] = parts(to)
  if (y1 !== y2) return `${MONTHS[m1 - 1]} ${d1}, ${y1} to ${MONTHS[m2 - 1]} ${d2}, ${y2}`
  return m1 === m2 ? `${MONTHS[m1 - 1]} ${d1} to ${d2}, ${y1}` : `${MONTHS[m1 - 1]} ${d1} to ${MONTHS[m2 - 1]} ${d2}, ${y1}`
}
// Can the page go to the next week? Not past the current one.
export const canGoForward = (start, now = new Date()) => weekStart(start) < currentWeekStart(now)

// ---- Times (Chicago clock) ----
export function clockTime(iso) {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }).format(d)
}
// "9:05 AM to 11:10 AM", or one time, or ''.
export function timeSpan(first, last) {
  const a = clockTime(first), b = clockTime(last)
  if (!a) return ''
  return !b || a === b ? a : `${a} to ${b}`
}

// ---- Rates and sentences ----
export const pct = (correct, total) => (total > 0 ? Math.round((correct * 100) / total) : null)
// "6 times out of 10": counts as they are up to 10, otherwise scaled to 10.
export function outOfTen(correct, total) {
  if (!total) return null
  if (total <= 10) return `${correct} ${correct === 1 ? 'time' : 'times'} out of ${total}`
  return `about ${Math.round((correct * 10) / total)} times out of 10`
}
export function evidenceSentence(evidence) {
  const phrase = outOfTen(evidence?.correct || 0, evidence?.total || 0)
  return phrase ? `Finds the proof on the first try ${phrase}.` : 'No proof-it questions this week.'
}
export const centsText = cents => (Math.abs(cents) >= 100 ? `$${(cents / 100).toFixed(2)}` : `${cents} cents`)

// ---- Shaping the report jsonb ----
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)
const list = v => (Array.isArray(v) ? v : [])

// The page's view of child_week_report(): defaults filled, weekends only when
// something happened, skills named from the map, subjects in a fixed order.
export function shapeReport(raw, map) {
  const index = skillIndex(map)
  const skill = id => {
    const s = index.get(id)
    return { id, name: s?.name || id, description: s?.description || '', subject: s?.subject || null, teks: s?.teks || null }
  }
  const days = list(raw?.days).map(d => ({
    day: d.day, label: WEEKDAYS[(num(d.weekday) || 1) - 1], date: shortDate(d.day), schoolDay: Boolean(d.school_day),
    isToday: Boolean(d.is_today), future: Boolean(d.future),
    planned: num(d.planned), completed: num(d.completed), skipped: num(d.skipped), extra: num(d.extra), cents: num(d.cents),
    span: timeSpan(d.first_done_at, d.last_done_at),
    steps: list(d.steps).map(s => ({ ...s, subjectName: subjectName(s.subject), result: stepResult(s) })),
    extraLessons: list(d.lessons_outside_plan).map(s => ({ ...s, subjectName: subjectName(s.subject), result: stepResult({ ...s, completed: true }) })),
  })).map(d => ({ ...d, status: dayStatus(d) }))
  const shown = days.filter(d => d.schoolDay || d.planned || d.extra)
  const subjects = list(raw?.subjects).map(s => ({ ...s, name: subjectName(s.subject), planned: num(s.planned), completed: num(s.completed), skipped: num(s.skipped), extra: num(s.extra) }))
    .sort((a, b) => SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject))
  const sk = raw?.skills
  const reading = raw?.reading ? {
    passages: num(raw.reading.passages),
    firstTry: { correct: num(raw.reading.first_try?.correct), total: num(raw.reading.first_try?.total) },
    evidence: { correct: num(raw.reading.evidence?.correct), total: num(raw.reading.evidence?.total) },
    bySkill: Object.fromEntries(Object.entries(raw.reading.by_skill || {}).map(([id, v]) => [id, { correct: num(v?.correct), total: num(v?.total) }])),
    slips: raw.reading.slips || null, // lib/readingSlips.js
  } : null
  return {
    weekStart: raw?.week_start, weekEnd: raw?.week_end, today: raw?.today,
    days, shownDays: shown, subjects,
    totals: { planned: num(raw?.totals?.planned), completed: num(raw?.totals?.completed), skipped: num(raw?.totals?.skipped), extra: num(raw?.totals?.extra), cents: num(raw?.totals?.cents) },
    skills: sk ? {
      mastered: list(sk.mastered).map(m => ({ ...skill(m.skill_id), day: m.day })),
      slipped: list(sk.slipped).map(m => ({ ...skill(m.skill_id), day: m.day })),
      stuck: list(sk.stuck).map(m => ({ ...skill(m.skill_id), correct: num(m.correct), attempts: num(m.attempts), pct: num(m.pct), state: m.state || null })),
      practiced: num(sk.practiced), masteredTotal: num(sk.mastered_total),
    } : null,
    reading,
    streak: num(raw?.streak?.days),
    missing: list(raw?.missing),
    empty: !num(raw?.totals?.planned) && !num(raw?.totals?.extra),
  }
}

// One step's result: "9 of 10 first try", "Done", "Skipped", "Not done".
export function stepResult(step) {
  if (step.skipped) return 'Skipped'
  if (step.kind === 'offline') {
    if (step.completed && step.review_state === 'approved') return 'Parent verified'
    if (!step.completed && step.review_state === 'pending') return 'Waiting for a parent'
    if (!step.completed && step.review_state === 'correction') return 'Try again'
  }
  if (!step.completed) return 'Not done'
  if (num(step.attempts) > 0) return `${num(step.correct)} of ${num(step.attempts)} first try`
  return 'Done'
}
// 'done' (every step done or skipped, one done), 'partial', 'missed' (a past
// school day with nothing done), 'open' (today, not finished), 'none' (no plan).
export function dayStatus(d) {
  if (d.steps?.some(s => s.kind === 'offline' && !s.completed && !s.skipped
    && ['pending', 'correction'].includes(s.review_state))) return 'review'
  if (!d.planned) return d.extra ? 'partial' : d.future || !d.schoolDay ? 'none' : d.isToday ? 'open' : 'missed'
  if (d.completed && d.completed + d.skipped >= d.planned) return 'done'
  if (d.isToday) return 'open'
  if (d.future) return 'none'
  return d.completed ? 'partial' : 'missed'
}

// ---- Coverage: the skill map as a checklist ----
export const COVERAGE_STATES = ['mastered', 'practicing', 'learning', 'not_started', 'coming_soon']
export const COVERAGE_LABELS = { mastered: 'Mastered', practicing: 'Practicing', learning: 'Learning', not_started: 'Not started', coming_soon: 'Coming soon' }

// available(skill): it has a lesson that exists (see sourceAvailability).
export function coverageState(skill, rec, available = () => true) {
  if (rec?.state === 'mastered' || rec?.state === 'practicing' || rec?.state === 'learning') return rec.state
  return available(skill) ? 'not_started' : 'coming_soon'
}

// Builds available(skill) from the course and lesson lists (like the path):
// a source counts when its course has that lesson number.
export function sourceAvailability(courses = [], lessons = []) {
  const bySlug = new Map(courses.map(c => [c.slug, c.id]))
  const have = new Set(lessons.map(l => `${l.course_id}:${l.lesson_number}`))
  return skill => (skill?.sources || []).some(s => s.course && Number.isInteger(s.lesson_number) && have.has(`${bySlug.get(s.course)}:${s.lesson_number}`))
}

const emptyCounts = () => Object.fromEntries(COVERAGE_STATES.map(s => [s, 0]))
// [{ subject, name, counts, total, strands: [{ strand, counts, skills: [{ id, name, description, teks, state }] }] }]
// Subjects and strands in map order (units order the skills within a subject).
export function coverage(map, progress = {}, available = () => true) {
  const names = Object.fromEntries((map?.subjects || []).map(s => [s.id, s.name]))
  const index = skillIndex(map)
  const order = new Map((map?.units || []).flatMap(u => u.skills || []).map((id, i) => [id, i]))
  const subjects = []
  for (const subject of (map?.subjects || []).map(s => s.id).concat(SUBJECTS).filter((s, i, a) => a.indexOf(s) === i)) {
    const skills = [...index.values()].filter(s => s.subject === subject).sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9))
    if (!skills.length) continue
    const strands = []
    const counts = emptyCounts()
    for (const skill of skills) {
      let strand = strands.find(s => s.strand === skill.strand)
      if (!strand) strands.push(strand = { strand: skill.strand, counts: emptyCounts(), skills: [] })
      const state = coverageState(skill, progress[skill.id], available)
      strand.skills.push({ id: skill.id, name: skill.name, description: skill.description, teks: skill.teks || null, state })
      strand.counts[state]++; counts[state]++
    }
    subjects.push({ subject, name: names[subject] || subjectName(subject), counts, total: skills.length, strands })
  }
  return subjects
}
// "12 of 40 mastered, 8 practicing"
export function coverageSummary(counts) {
  const total = COVERAGE_STATES.reduce((n, s) => n + (counts[s] || 0), 0)
  const bits = [`${counts.mastered || 0} of ${total} mastered`]
  if (counts.practicing) bits.push(`${counts.practicing} practicing`)
  if (counts.learning) bits.push(`${counts.learning} learning`)
  return bits.join(', ')
}

// ---- Records CSV ----
export const RECORD_COLUMNS = [
  ['day', 'Date'], ['subject', 'Subject'], ['course', 'Course'], ['lesson_title', 'Lesson'], ['kind', 'Kind'], ['result', 'Result'],
]
// One CSV field: quoted when it holds a comma, quote, or line break; quotes
// doubled. A leading = + - @ is prefixed with ' so spreadsheets do not run it.
export function csvField(value) {
  let text = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
export function buildCsv(rows, columns = RECORD_COLUMNS) {
  const lines = [columns.map(([, label]) => csvField(label)).join(',')]
  for (const row of rows || []) lines.push(columns.map(([key]) => csvField(key === 'subject' ? subjectName(row[key]) : row[key])).join(','))
  return `${lines.join('\r\n')}\r\n`
}
export const recordsFileName = (name, from, to) => `${String(name || 'child').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'child'}-records-${from}-to-${to}.csv`
// Hands the CSV over. The iOS app's web view ignores blob downloads, so a touch
// device that can share files gets the share sheet. A desktop always downloads,
// even where its browser could share. share() must run in the same tap, so
// nothing is awaited before it. No title: iOS would save it as a second file.
// Closing the sheet is not an error.
export async function shareOrDownload({ text, name, nav, touch, download }) {
  const file = new File([text], name, { type: 'text/csv;charset=utf-8' })
  if (!touch || !nav?.canShare?.({ files: [file] })) { download(file); return 'downloaded' }
  try { await nav.share({ files: [file] }) } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled'
    throw err
  }
  return 'shared'
}
// A record's result, shortened for the on-screen preview (the CSV keeps the full text).
export const compactResult = text => String(text || '').replace(/ right first try/g, ' first try').replace(/earned (\d+) cents/g, '$1¢')
