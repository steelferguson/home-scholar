// Data for the weekly summary, composed from the RPCs and tables the parent
// page already uses (no SQL of its own). Only child_week_report() is needed
// (scripts/setup_reports.sql); every other part fails soft and its section
// is left out. The Supabase client is passed in, as in report/reportApi.js.
import { loadSkillMap } from '../../../lib/skillMap'
import { shapeReport, currentWeekStart, shiftWeek } from '../../../lib/report'
import { chicagoDate, addDays } from '../../../lib/skills'
import { loadReviewQueue } from '../../../lib/workItems'
import { DEFAULT_PLAN, rotationCourses } from '../../../lib/dailyPlan'
import { buildSummary } from '../../../lib/weeklySummary'
import { loadWeek, loadRecords } from '../report/reportApi'

const HISTORY_DAYS = 60 // plan history read for whose turn it is in a rotation
const PASSAGES = 3 // passages read this week to look for a question in
const defaultFetchJson = url => fetch(url).then(res => (res.ok ? res.json() : null))
// Rows of a query or RPC, or null when it failed (script not run, offline).
const rowsOf = query => Promise.resolve(query).then(r => (r?.error || !Array.isArray(r?.data) ? null : r.data), () => null)

async function lessonsOf(client, courseId) {
  const read = columns => rowsOf(client.from('lessons').select(columns).eq('course_id', courseId).order('lesson_number'))
  // plan_order comes with daily_plan_v2.sql; without it planOrder.js is used.
  return await read('id,course_id,lesson_number,title,lesson_type,content_url,plan_order') || await read('id,course_id,lesson_number,title,lesson_type,content_url') || []
}

// What the preview of next week needs: the template, its courses with their
// lessons, and what is finished. null when the courses cannot be read.
async function loadPlan(client, profileId, today, map, runs, reports) {
  const [template, courseRows, progress, records, skills] = await Promise.all([
    rowsOf(client.rpc('plan_template', { p_profile_id: profileId })),
    rowsOf(client.from('courses').select('id,slug,title')),
    rowsOf(client.from('user_progress').select('lesson_id,status,completed_at').eq('profile_id', profileId)),
    loadRecords(client, profileId, addDays(today, -HISTORY_DAYS), today).then(r => r.data || [], () => []),
    rowsOf(client.rpc('skill_progress_for', { p_profile_id: profileId })),
  ])
  if (!template || !courseRows || !progress) return { courses: [], plan: null }
  const slots = template.length ? template.map(({ kind, config, label }) => ({ kind, config, label })) : DEFAULT_PLAN
  const wanted = new Set(['reading-2', ...slots.flatMap(({ config: c = {} }) => [c.course, ...rotationCourses(Array.isArray(c.courses) ? c.courses : []), ...Object.values(c.pairs || {})])])
  const courses = await Promise.all(courseRows.filter(c => wanted.has(c.slug)).map(async c => ({ slug: c.slug, title: c.title, lessons: await lessonsOf(client, c.id) })))

  const done = {}, planned = {}, retired = []
  const later = (into, key, day) => { if (key && (into[key] === undefined || into[key] < day)) into[key] = day }
  for (const row of progress) if (row.status === 'completed') later(done, row.lesson_id, row.completed_at ? chicagoDate(new Date(row.completed_at)) : '')
  const byTitle = new Map(courses.map(c => [c.title, c]))
  for (const r of records) {
    const course = r.kind === 'Plan lesson' ? byTitle.get(r.course) : null
    if (!course) continue
    later(planned, course.slug, r.day)
    const lesson = course.lessons.find(l => l.title === r.lesson_title)
    if (!lesson) continue
    if (r.result !== 'Skipped') later(done, lesson.id, r.day)
    else if (r.day < today) retired.push(lesson.id)
  }
  for (const d of reports.flatMap(r => r?.days || [])) for (const s of d.steps) {
    later(planned, s.course_slug, d.day)
    if (s.completed) later(done, s.lesson_id, d.day)
  }
  // A "once" lesson missing from every recent plan was skipped before the
  // history read here starts, so it is not coming back.
  const built = reports.flatMap(r => r?.days || []).filter(d => d.steps.length)
  if (new Set(built.map(d => d.day)).size >= 5) for (const { config: c = {} } of slots.filter(s => s.config?.once === true && s.kind === 'course_lesson')) {
    const lesson = courses.find(x => x.slug === c.course)?.lessons.find(l => l.lesson_number === Number(c.lesson_number))
    if (lesson && !built.some(d => d.steps.some(s => s.course_slug === c.course))) retired.push(lesson.id)
  }
  const names = new Map((map?.skills || []).map(s => [s.id, s.name]))
  const reviews = (skills || []).filter(s => s.state === 'mastered' && s.next_review).map(s => ({ name: names.get(s.skill_id) || s.skill_id, due: s.next_review }))
  // Applied check-ups set the reading start (apply_placement()); the newest one counts.
  const applied = (runs || []).filter(r => r.applied && Number(r.outcome?.reading?.start_lesson) > 0).sort((a, b) => String(b.applied_at).localeCompare(String(a.applied_at)))[0]
  return { courses, plan: { slots, courses, done, planned, retired, reviews, readingStart: Number(applied?.outcome.reading.start_lesson) || 0 } }
}

// The passages read in the week, newest first, with their content.
async function loadPassages(report, courses, fetchJson) {
  const lessons = courses.filter(c => ['reading-2', 'reading-stories'].includes(c.slug)).flatMap(c => c.lessons)
  const read = [...report.days].reverse().flatMap(d => [...d.steps.filter(s => s.completed), ...d.extraLessons]).filter(s => s.lesson_type === 'reading_passage')
  const picked = [...new Set(read.map(s => lessons.find(l => l.id === s.lesson_id) || lessons.find(l => l.title === s.title)).filter(l => l?.content_url))].slice(0, PASSAGES)
  return Promise.all(picked.map(async l => ({ title: l.title, content: await Promise.resolve(fetchJson(l.content_url)).catch(() => null) })))
}

// { data: buildSummary() } or { missing: true } when the report RPC is not there.
export async function loadSummary(client, child, start, fetchJson = defaultFetchJson) {
  const today = chicagoDate(), thisWeek = currentWeekStart()
  const soft = promise => promise.then(r => r?.data || null, () => null)
  const [week, prevRaw, currentRaw, map, queue, fluency, runs] = await Promise.all([
    loadWeek(client, child.id, start),
    soft(loadWeek(client, child.id, shiftWeek(start, -1))),
    start === thisWeek ? null : soft(loadWeek(client, child.id, thisWeek)),
    loadSkillMap().catch(() => null),
    loadReviewQueue(client, [child.id], fetchJson).catch(() => ({ items: [] })),
    rowsOf(client.rpc('fluency_checks_for', { p_profile_id: child.id })),
    rowsOf(client.rpc('checkpoint_runs_for', { p_profile_id: child.id })),
  ])
  if (week.missing) return week
  const report = shapeReport(week.data, map)
  const prev = prevRaw && shapeReport(prevRaw, map)
  const current = start === thisWeek ? report : currentRaw && shapeReport(currentRaw, map)
  const { courses, plan } = await loadPlan(client, child.id, today, map, runs, [prev, report, current]).catch(() => ({ courses: [], plan: null }))
  const passages = await loadPassages(report, courses, fetchJson)
  return { data: buildSummary({ name: child.name, start, today, report, prev, current, items: queue.items, runs, fluency, plan, passages, map }) }
}
