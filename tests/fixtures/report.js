// Offline fixture for the parent report RPCs (scripts/setup_reports.sql):
// child_week_report, child_records, child_settings_get/set and
// child_screen_time_today, with believable sample weeks for Rush. Pure at
// import, so tests/report.test.js can use sampleWeekReport() under node.
//   localStorage 'fixture:report' = 'missing'  every report RPC fails (script not run)
//   localStorage 'fixture:report' = 'live'     Rush's report holds only the days in the plan
//     fixture (tests/fixtures/daily-plan.js), so it follows what he does; nothing is sampled
//   localStorage 'fixture:semester' = 'missing'  semester dates are refused (scripts/setup_semester.sql not run)
import { addDays, chicagoDate } from '../../src/lib/skills.js'

const IDEAS = ['What Adding Means', 'Make Ten', 'Adding on a Number Line', 'Adding Tens and Ones', 'Regrouping: Trade Ten Ones for a Ten',
  'What Subtracting Means', 'Subtracting on a Number Line', 'Subtracting as Comparing', 'Breaking a Ten to Subtract', 'Fact Families']
const READING = ['The Pancake Surprise', 'Armadillos: Little Armored Ones', 'The Lion and the Mouse', 'The Blanket Fort', 'Where Does Rain Come From?',
  'Snow in Texas', 'How to Plant a Bean Seed', 'Stone Soup', 'How a Bike Moves', 'The Wiggly Tooth']
const ROTATE = [['spanish-kids-1', 'Spanish Quest', 'Colors and Shapes', 'spanish'], ['math-strategies', 'Math Strategies', 'Doubles', 'math'],
  ['times-tables', 'Times Tables', 'Times 2', 'math'], ['spanish-kids-1', 'Spanish Quest', 'At the Park', 'spanish'], ['math-strategies', 'Math Strategies', 'Make Ten', 'math']]
// The sample starts three weeks before the current one; earlier weeks are empty.
const FIRST_WEEKS_BACK = 3

const iso = (day, minutes) => new Date(Date.parse(`${day}T15:00:00Z`) + minutes * 60000).toISOString()
const dayIndex = day => Math.round(Date.parse(`${day}T12:00:00Z`) / 864e5)

function sampleDay(day, today, n) {
  if (day > today) return []
  const seed = dayIndex(day)
  const isToday = day === today
  const steps = []
  const add = (s, minutes) => {
    const slot = steps.length + 1
    const done = !s.skipped && (!isToday || slot <= 5)
    steps.push({ slot, paid: false, cents: 0, skipped: false, correct: null, attempts: null, lesson_type: null, ...s,
      completed: done, completed_at: done ? iso(day, minutes) : null, ...(done ? {} : { correct: null, attempts: null, cents: 0 }) })
  }
  for (let i = 0; i < 4; i++) {
    const miss = (seed + i) % 4 === 0 ? 2 : (seed + i) % 3 === 0 ? 1 : 0
    add({ kind: 'course_lesson', label: 'Math Facts', course_slug: 'math-facts', course_title: 'Math Facts', title: ['Addition', 'Subtraction', 'Mixed', 'Mixed'][i],
      lesson_type: 'math_practice', subject: 'math', paid: true, cents: 10, correct: 20 - miss, attempts: 20 }, i * 4)
  }
  add({ kind: 'next_lesson', label: 'Math Ideas', course_slug: 'math-ideas', course_title: 'Math Ideas', title: IDEAS[n % IDEAS.length], lesson_type: 'visual', subject: 'math', correct: 3, attempts: 4 }, 24)
  add({ kind: 'next_lesson', label: 'Reading', course_slug: 'reading-2', course_title: 'Reading', title: READING[n % READING.length], lesson_type: 'reading_passage', subject: 'reading',
    correct: [4, 5, 3, 6, 4][seed % 5], attempts: 6 }, 38)
  const [slug, title, lesson, subject] = ROTATE[seed % ROTATE.length]
  add({ kind: 'rotate', label: title, course_slug: slug, course_title: title, title: lesson, lesson_type: slug === 'spanish-kids-1' ? 'quiz_game' : 'math_practice', subject,
    ...(subject === 'math' ? { correct: 18, attempts: 20 } : {}) }, 50)
  add({ kind: 'offline', label: 'Reading time', course_slug: null, course_title: null, title: 'Read a real book for 20 minutes', subject: 'offline' }, 80)
  add({ kind: 'offline', label: 'Writing', course_slug: null, course_title: null, title: 'Writing on paper', subject: 'offline', skipped: seed % 5 === 2 }, 100)
  return steps.map(s => (s.completed ? s : { ...s, correct: null, attempts: null }))
}

// The jsonb child_week_report() returns, for the week holding `start`.
export function sampleWeekReport(start, today = chicagoDate()) {
  const monday = addDays(start, -((new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7))
  const thisMonday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7))
  const weeksBack = Math.round((dayIndex(thisMonday) - dayIndex(monday)) / 7)
  const active = weeksBack >= 0 && weeksBack <= FIRST_WEEKS_BACK
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i)
    const weekday = i + 1
    const steps = active && weekday < 6 ? sampleDay(day, today, (FIRST_WEEKS_BACK - weeksBack) * 5 + i) : []
    const extra = active && weekday === 3 && day < today
      ? [{ lesson_id: 'tables-1', title: 'Times 2', course_slug: 'times-tables', course_title: 'Times Tables', lesson_type: 'math_practice', subject: 'math', at: iso(day, 300), correct: 17, attempts: 20 }]
      : []
    const done = steps.filter(s => s.completed).map(s => s.completed_at).sort()
    return {
      day, weekday, school_day: weekday < 6, is_today: day === today, future: day > today,
      planned: steps.length, completed: steps.filter(s => s.completed).length, skipped: steps.filter(s => s.skipped).length, extra: extra.length,
      cents: steps.reduce((n, s) => n + (s.completed ? s.cents : 0), 0),
      first_done_at: done[0] || null, last_done_at: done.at(-1) || null, steps, lessons_outside_plan: extra,
    }
  })
  const all = days.flatMap(d => d.steps), extras = days.flatMap(d => d.lessons_outside_plan)
  const subjects = {}
  for (const s of all) {
    const t = subjects[s.subject] ||= { subject: s.subject, planned: 0, completed: 0, skipped: 0, extra: 0 }
    t.planned++; if (s.completed) t.completed++; if (s.skipped) t.skipped++
  }
  for (const s of extras) (subjects[s.subject] ||= { subject: s.subject, planned: 0, completed: 0, skipped: 0, extra: 0 }).extra++
  const schoolDaysDone = days.filter(d => d.planned && !d.future && !d.is_today).length
  const thisWeek = weeksBack === 0
  return {
    profile_id: 'rush', week_start: monday, week_end: addDays(monday, 6), today, days,
    subjects: Object.values(subjects).sort((a, b) => a.subject.localeCompare(b.subject)),
    totals: { planned: all.length, completed: all.filter(s => s.completed).length, skipped: all.filter(s => s.skipped).length, extra: extras.length,
      cents: days.reduce((n, d) => n + d.cents, 0) },
    skills: active ? {
      mastered: [['facts.strategy.plus0and1', 1], ['facts.sub.within10', 3], ['comp.evidence', 4]].slice(0, Math.max(1, 3 - weeksBack))
        .filter(([, i]) => addDays(monday, i) < today).map(([skill_id, i]) => ({ skill_id, day: addDays(monday, i) })),
      slipped: weeksBack === 1 ? [{ skill_id: 'facts.add.within10', day: addDays(monday, 2) }] : [],
      stuck: [{ skill_id: 'comp.inference', correct: 6, attempts: 13, pct: 46, state: 'learning' }, { skill_id: 'facts.strategy.plus9', correct: 9, attempts: 15, pct: 60, state: 'practicing' }]
        .slice(0, thisWeek ? 2 : 1),
      practiced: 9 - weeksBack, mastered_total: 6 - weeksBack,
    } : { mastered: [], slipped: [], stuck: [], practiced: 0, mastered_total: 0 },
    reading: { source: 'responses', passages: days.filter(d => d.steps.some(s => s.subject === 'reading' && s.completed)).length,
      first_try: { correct: Math.max(0, 6 * schoolDaysDone - 4), total: 7 * schoolDaysDone },
      evidence: { correct: active ? Math.max(0, 2 * schoolDaysDone - 3 + (FIRST_WEEKS_BACK - weeksBack)) : 0, total: active ? 3 * schoolDaysDone : 0 },
      by_skill: { 'comp.evidence': { correct: active ? schoolDaysDone : 0, total: active ? 2 * schoolDaysDone : 0 },
        'comp.inference': { correct: active ? Math.max(0, schoolDaysDone - 3) : 0, total: active ? schoolDaysDone : 0 } } },
    streak: { days: active ? (thisWeek ? 12 : Math.max(0, 15 - 5 * weeksBack)) : 0, through: addDays(monday, 6) },
    missing: [],
  }
}

// Rows for child_records() between two days, from the sample weeks.
export function sampleRecords(from, to, today = chicagoDate()) {
  const rows = []
  for (let start = from; start <= to; start = addDays(start, 7)) {
    const report = sampleWeekReport(start, today)
    for (const d of report.days) {
      if (d.day < from || d.day > to) continue
      for (const s of d.steps.filter(s => s.completed || s.skipped)) rows.push({
        day: d.day, subject: s.subject, course: s.kind === 'offline' ? s.label : s.course_title, lesson_title: s.title,
        kind: s.kind === 'offline' ? 'Off screen' : 'Plan lesson',
        result: s.skipped ? 'Skipped' : [s.attempts ? `${s.correct} of ${s.attempts} right first try` : 'Done', s.cents ? `earned ${s.cents} cents` : null].filter(Boolean).join(', '),
      })
      for (const x of d.lessons_outside_plan) rows.push({ day: d.day, subject: x.subject, course: x.course_title, lesson_title: x.title, kind: 'Extra practice', result: `${x.correct} of ${x.attempts} right first try` })
      if (d.weekday === 4 && d.planned && !d.future) rows.push({ day: d.day, subject: 'writing', course: 'Writing', lesson_title: 'A letter to Grandma, with commas', kind: 'Writing', result: 'On paper, Reviewed, ⭐, note: Neat letters, great commas' })
    }
    start = addDays(start, -((new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7))
  }
  return rows
}

const SETTINGS = { timer_visible: false, daily_minutes_budget: 60, any_order: false, grade: 2 }
const settingsKey = id => `fixture:child_settings:${id}`
const readSettings = id => {
  const stored = JSON.parse(localStorage.getItem(settingsKey(id)) || '{}')
  return { ...SETTINGS, ...(stored.extra || {}), any_order: Boolean(stored.any_order) }
}

// Finish times of today's finished lesson steps, from the plan fixture's
// localStorage day (tests/fixtures/daily-plan.js), like child_screen_time_today().
const finishTimesToday = id => {
  let steps = []
  try { steps = JSON.parse(localStorage.getItem(`fixture:plan:${id}:${chicagoDate()}`)) || [] } catch { steps = [] }
  return (Array.isArray(steps) ? steps : []).filter(s => s && s.completed && s.completed_at && s.kind !== 'offline').map(s => s.completed_at).sort()
}

// The week as the plan fixture has it, for 'live': an empty sample week with
// each stored day's steps put in.
function liveWeekReport(id, start) {
  const today = chicagoDate()
  const report = sampleWeekReport(addDays(start || today, -7 * 20), today)
  const shift = start ? addDays(start, -((new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7)) : addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7))
  const days = report.days.map((blank, i) => {
    const day = addDays(shift, i)
    let stored = []
    try { stored = JSON.parse(localStorage.getItem(`fixture:plan:${id}:${day}`)) || [] } catch { stored = [] }
    const steps = stored.filter(s => s && typeof s === 'object' && s.slot).map(s => ({ slot: s.slot, kind: s.kind, label: s.label, course_slug: s.slug, course_title: s.course_title, title: s.title,
      lesson_type: s.lesson_type, subject: s.kind === 'offline' ? 'offline' : 'math', paid: s.paid, completed: s.completed, skipped: s.skipped, cents: s.cents, correct: null, attempts: null, completed_at: s.completed_at || null }))
    const done = steps.filter(s => s.completed)
    return { ...blank, day, is_today: day === today, future: day > today, steps, planned: steps.length, completed: done.length, skipped: steps.filter(s => s.skipped).length, cents: done.reduce((n, s) => n + (s.cents || 0), 0) }
  })
  const sum = key => days.reduce((n, d) => n + d[key], 0)
  return { ...report, profile_id: id, week_start: shift, week_end: addDays(shift, 6), days, totals: { planned: sum('planned'), completed: sum('completed'), skipped: sum('skipped'), extra: 0, cents: sum('cents') } }
}

// Returns { data } or { error } like supabase.rpc, or undefined when not a report RPC.
export function reportRpc(name, args) {
  if (!['child_week_report', 'child_records', 'child_settings_get', 'child_settings_set', 'child_screen_time_today'].includes(name)) return undefined
  if (localStorage.getItem('fixture:report') === 'missing') return { error: { message: `fixture: function public.${name} does not exist` } }
  const id = args.p_profile_id
  if (!['rush', 'zinc'].includes(id)) return { error: { message: 'Child profile unavailable' } }
  if (name === 'child_week_report' && localStorage.getItem('fixture:report') === 'live') return { data: liveWeekReport(id, args.p_week_start) }
  if (name === 'child_week_report') return { data: id === 'rush' ? sampleWeekReport(args.p_week_start || chicagoDate()) : { ...sampleWeekReport('2000-01-03'), profile_id: id } }
  if (name === 'child_records') {
    if (args.p_from > args.p_to) return { error: { message: 'Choose a start date on or before the end date' } }
    return { data: id === 'rush' ? sampleRecords(args.p_from, args.p_to) : [] }
  }
  if (name === 'child_settings_get') return { data: readSettings(id) }
  if (name === 'child_settings_set') {
    const patch = args.p_settings || {}
    if ('semester_start' in patch && localStorage.getItem('fixture:semester') === 'missing') return { error: { message: 'Unknown setting semester_start' } }
    const b = patch.daily_minutes_budget
    if (b !== undefined && b !== null && !(Number.isInteger(b) && b >= 10 && b <= 240)) return { error: { message: 'daily_minutes_budget must be 10 to 240 minutes, or none' } }
    const stored = JSON.parse(localStorage.getItem(settingsKey(id)) || '{}')
    const { any_order: anyOrder, ...extra } = patch
    localStorage.setItem(settingsKey(id), JSON.stringify({ ...stored, ...(anyOrder !== undefined ? { any_order: anyOrder } : {}), extra: { ...(stored.extra || {}), ...extra } }))
    return { data: readSettings(id) }
  }
  return { data: { day: chicagoDate(), daily_minutes_budget: readSettings(id).daily_minutes_budget, completed_at: finishTimesToday(id) } }
}
