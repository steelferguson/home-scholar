// Offline mirror of scripts/setup_engagement.sql for the browser fixtures:
// child_engagement (streak, weekly quest, badges), the fluency check RPCs, and
// a small work_items table (reading logs and the review queue) with
// review_work_item and rate_work_item (scripts/setup_review_rating.sql: the
// first rating records one skill result; the fixture does not replay a
// changed rating, it only stores it). Rules come from src/lib/engagement.js and
// src/lib/fluency.js, the same rules the database runs.
// Opt-in sample data, so other browser tests see the fixture as before:
//   localStorage 'fixture:engagement' = 'sample'    Rush has a streak history, book
//     logs (one with a parent note), passages read, past badges and fluency checks
//   localStorage 'fixture:engagement' = 'complete'  as sample, with this week's quest done
//   localStorage 'fixture:engagement' = 'missing'   the RPCs fail (SQL not run yet)
import { streakFrom, questProgress, countBookLogs, weekStart, addDays, isWeekend, chicagoDate } from '../../src/lib/engagement'
import { scoreCheck } from '../../src/lib/fluency'
import { sampleProgress, skillRpc } from './skills'
import { RATINGS, RATING_ATTEMPTS } from '../../src/lib/workItems'

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))
const mode = () => localStorage.getItem('fixture:engagement')
const sample = id => id === 'rush' && ['sample', 'complete'].includes(mode())
const hoursAgo = h => new Date(Date.now() - h * 3600e3).toISOString()

// Plan days from the daily plan fixture, plus a believable history for the sample.
function planDays(id, today) {
  const days = {}
  if (sample(id)) {
    let weekdays = 0
    for (let back = 1; back <= 40; back++) {
      const day = addDays(today, -back)
      if (isWeekend(day)) continue
      weekdays++
      days[day] = weekdays === 3 ? { total: 9, done: 0, skipped: 9 } // a sick day
        : weekdays === 12 ? { total: 9, done: 5, skipped: 0 } // an unfinished day long ago
          : { total: 9, done: 9, skipped: 0 }
    }
  }
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(`fixture:plan:${id}:`)) continue
    const steps = read(key, []).filter(step => step && typeof step === 'object' && step.slot)
    if (!steps.length) continue
    days[key.split(':').pop()] = { total: steps.length, done: steps.filter(s => s.completed).length, skipped: steps.filter(s => s.skipped && !s.completed).length }
  }
  return days
}

function workItems() {
  let rows = read('fixture:work_items', null)
  if (!rows) {
    rows = mode() === 'sample' || mode() === 'complete' ? [
      { id: 'log-1', profile_id: 'rush', lesson_id: null, kind: 'reading_log', mode: 'typed', title: 'Frog and Toad Are Friends', prompt: null,
        body: 'Toad lost his button and Frog helped him look.', planner: { minutes: 20, stars: 5 }, checklist: [], created_at: hoursAgo(26),
        reviewed_at: hoursAgo(20), sticker: '🌟', parent_note: 'I love that you read to Biscuit!', source_id: null },
      { id: 'log-2', profile_id: 'rush', lesson_id: null, kind: 'reading_log', mode: 'typed', title: 'Magic Tree House: Dinosaurs Before Dark', prompt: null,
        body: '', planner: { minutes: 15, stars: 4 }, checklist: [], created_at: hoursAgo(50), reviewed_at: null, sticker: null, parent_note: null, source_id: null },
      { id: 'log-3', profile_id: 'rush', lesson_id: null, kind: 'reading_log', mode: 'typed', title: 'Dog Man', prompt: null,
        body: 'It was so funny.', planner: { minutes: 30, stars: 5 }, checklist: [], created_at: hoursAgo(24 * 9), reviewed_at: hoursAgo(24 * 8), sticker: '😂', parent_note: null, source_id: null },
    ] : []
    write('fixture:work_items', rows)
  }
  return rows
}

function questCounts(id, today, days) {
  const from = weekStart(today)
  const planDaysDone = Object.entries(days).filter(([day, c]) => day >= from && day <= today && c.total > 0 && c.done >= c.total - c.skipped && c.total > c.skipped).length
  const passageIds = new Set()
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(`fixture:plan:${id}:`) || key.split(':').pop() < from) continue
    for (const step of read(key, [])) if (step?.completed && step.slug === 'reading-2' && step.lesson_id) passageIds.add(step.lesson_id)
  }
  const progress = read(`fixture:skill_progress:${id}`, null) || (localStorage.getItem('fixture:skills') === 'sample' && id === 'rush' ? sampleProgress() : {})
  const skills = Object.values(progress).filter(p => p.state === 'mastered' && p.mastered_at >= from && p.mastered_at <= today).length
  const counts = {
    plan_days: planDaysDone,
    passages: passageIds.size + (sample(id) ? 3 : 0),
    books: countBookLogs(workItems().filter(r => r.profile_id === id), today),
    skills,
  }
  if (mode() === 'complete' && id === 'rush') return { plan_days: Math.max(4, counts.plan_days), passages: Math.max(5, counts.passages), books: Math.max(3, counts.books), skills: Math.max(1, counts.skills) }
  return counts
}

function badges(id, today, complete) {
  const key = `fixture:engagement_badges:${id}`
  let list = read(key, null)
  if (!list) {
    const monday = weekStart(today)
    list = sample(id) ? [21, 14, 35].map(back => ({ week_start: addDays(monday, -back), earned_at: hoursAgo(24 * (back - 3)) })) : []
  }
  if (complete && !list.some(b => b.week_start === weekStart(today))) list = [{ week_start: weekStart(today), earned_at: new Date().toISOString() }, ...list]
  list.sort((a, b) => b.week_start.localeCompare(a.week_start))
  write(key, list)
  return list
}

function fluency(id) {
  const key = `fixture:fluency_checks:${id}`
  let rows = read(key, null)
  if (!rows) {
    rows = sample(id) ? [[42, 62, 4], [28, 68, 3], [14, 71, 5], [5, 77, 2]].map(([back, wcpm, errors], i) => {
      const s = scoreCheck({ wordsRead: wcpm + errors, errors, seconds: 60 })
      return { id: `fc-${i}`, profile_id: id, lesson_id: `reading-${i + 1}`, passage_ref: `/content/reading-2/lesson_0${i + 1}.json`,
        passage_title: ['The Pancake Surprise', 'Armadillos: Little Armored Ones', 'The Lion and the Mouse', 'The Blanket Fort'][i],
        school_day: addDays(chicagoDate(), -back), seconds: 60, words_read: s.wordsRead, errors: s.errors, wcpm: s.wcpm, accuracy: s.accuracy, created_at: hoursAgo(24 * back) }
    }) : []
    write(key, rows)
  }
  return rows
}

const isChild = id => {
  const profiles = read('fixture:profiles', null)
  return profiles ? profiles.some(p => p.id === id && p.role === 'child') : ['rush', 'zinc'].includes(id)
}

// Returns { data } or { error } like supabase.rpc, or undefined when not ours.
export function engagementRpc(name, args = {}) {
  const ours = ['child_engagement', 'save_fluency_check', 'fluency_checks_for', 'delete_fluency_check']
  if (name === 'review_work_item') {
    const rows = workItems()
    const row = rows.find(r => r.id === args.p_id)
    if (!row) return { error: { message: 'not your work item' } }
    Object.assign(row, { reviewed_at: new Date().toISOString(), sticker: args.p_sticker || null, parent_note: args.p_note?.trim() || null })
    write('fixture:work_items', rows)
    return { data: row }
  }
  if (name === 'rate_work_item') {
    const rows = workItems()
    const row = rows.find(r => r.id === args.p_id)
    if (!row || !isChild(row.profile_id)) return { error: { message: 'not your work item' } }
    if (!row.reviewed_at) return { error: { message: 'Review it first' } }
    const skill = row.rating_skill || row.skill || args.p_skill
    if (!skill) return { error: { message: 'No skill to rate' } }
    const before = read(`fixture:skill_progress:${row.profile_id}`, {})[skill]?.state
    let state = before || 'learning'
    if (args.p_rating && !row.rating_event_id) {
      const { data } = skillRpc('record_skill_results', { p_profile_id: row.profile_id, p_lesson_id: row.lesson_id,
        p_results: [{ skill, correct: RATINGS.find(r => r.id === args.p_rating).correct, attempts: RATING_ATTEMPTS }] })
      state = data?.[0]?.state || state
      row.rating_event_id = 'fixture'
    }
    Object.assign(row, { rating: args.p_rating || null, rating_skill: args.p_rating ? skill : null, rated_at: args.p_rating ? new Date().toISOString() : null })
    write('fixture:work_items', rows)
    return { data: [{ work_item_id: row.id, rating: row.rating, skill_id: skill, state, newly_mastered: state === 'mastered' && before !== 'mastered' }] }
  }
  if (!ours.includes(name)) return undefined
  if (mode() === 'missing') return { error: { message: 'fixture: function does not exist' } }
  const id = args.p_profile_id
  if (!isChild(id)) return { error: { message: 'Child profile unavailable' } }
  if (name === 'child_engagement') {
    const today = chicagoDate()
    const days = planDays(id, today)
    const quest = questProgress(questCounts(id, today, days))
    return { data: { today, streak: streakFrom(days, today), quest: { ...quest, week_start: weekStart(today), week_end: addDays(weekStart(today), 6) }, badges: badges(id, today, quest.complete) } }
  }
  const key = `fixture:fluency_checks:${id}`
  const rows = fluency(id)
  if (name === 'fluency_checks_for') return { data: rows.slice().sort((a, b) => b.school_day.localeCompare(a.school_day) || b.created_at.localeCompare(a.created_at)) }
  if (name === 'delete_fluency_check') { write(key, rows.filter(r => r.id !== args.p_id)); return { data: rows.some(r => r.id === args.p_id) } }
  if (!(args.p_words_read >= 1) || !(args.p_errors >= 0) || args.p_errors > args.p_words_read) return { error: { message: 'Invalid check' } }
  const s = scoreCheck({ wordsRead: args.p_words_read, errors: args.p_errors, seconds: args.p_seconds })
  const row = { id: crypto.randomUUID(), profile_id: id, lesson_id: args.p_lesson_id, passage_ref: args.p_passage_ref, passage_title: args.p_title,
    school_day: chicagoDate(), seconds: s.seconds, words_read: s.wordsRead, errors: s.errors, wcpm: s.wcpm, accuracy: s.accuracy, created_at: new Date().toISOString() }
  write(key, [...rows, row])
  return { data: row }
}

// work_items with the query methods the app uses (select, eq, in, not, order,
// limit, insert). Inserts may not pre-fill a review, as the RLS policy says.
export function workItemsFrom() {
  const filters = []
  let payload = null, ascending = true
  let limit = Infinity
  const query = {
    select: () => query,
    eq: (field, value) => { filters.push(row => row[field] === value); return query },
    in: (field, values) => { filters.push(row => values.includes(row[field])); return query },
    not: (field, op, value) => { filters.push(row => !(op === 'is' && value === null ? row[field] == null : row[field] === value)); return query },
    order: (_field, options = {}) => { ascending = options.ascending !== false; return query },
    limit: n => { limit = n; return query },
    insert: value => { payload = value; return query },
    then: (resolve, reject) => Promise.resolve().then(() => {
      const rows = workItems()
      if (payload) {
        if (payload.reviewed_at || payload.sticker || payload.parent_note || payload.source_id) return { error: { message: 'new row violates row-level security policy' } }
        if (payload.id && rows.some(row => row.id === payload.id)) return { error: { code: '23505', message: 'duplicate key value' } }
        const row = { id: crypto.randomUUID(), photos: [], created_at: new Date().toISOString(), reviewed_at: null, sticker: null, parent_note: null, source_id: null, ...payload }
        write('fixture:work_items', [...rows, row])
        return { data: [row], error: null }
      }
      const data = rows.filter(row => filters.every(f => f(row)))
        .sort((a, b) => (ascending ? 1 : -1) * String(a.created_at).localeCompare(String(b.created_at))).slice(0, limit)
      return { data, error: null }
    }).then(resolve, reject),
  }
  return query
}
