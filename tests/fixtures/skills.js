// Offline skills fixture for the browser tests: the skill RPCs from
// scripts/setup_skills.sql, run with the same rule (src/lib/skills.js) on
// localStorage. Opt-in extras, so the other browser tests see the fixture as
// before:
//   localStorage 'fixture:skill-courses' = '1'  adds the second grade kids
//     courses the skill map points at (reading-2, math-strategies,
//     times-tables, math-ideas, more Math Facts sets)
//   localStorage 'fixture:skills' = 'sample'    seeds mixed progress for Rush
//   localStorage 'fixture:skills' = 'missing'   skill RPCs fail (tables not set up)
import { courses, lessons } from './supabase'
import { chicagoDate, addDays, recordResults } from '../../src/lib/skills'

const READING = ['The Pancake Surprise', 'Armadillos: Little Armored Ones', 'The Lion and the Mouse', 'The Blanket Fort', 'Where Does Rain Come From?',
  'Snow in Texas', 'How to Plant a Bean Seed', 'Stone Soup', 'How a Bike Moves', 'The Wiggly Tooth']
const STRATEGIES = ['Plus 0 and Plus 1', 'Doubles', 'Near Doubles', 'Make Ten', 'Plus 9', 'Plus 10', 'Fact Families']
const TABLES = ['Times 2', 'Times 5', 'Times 10', 'Mixed 2, 5 and 10', 'Times 3', 'Times 4', 'Times 6', 'Times 7', 'Times 8', 'Times 9',
  'All Times Tables', 'Divide by 2, 5 and 10', 'All Division', 'Multiply and Divide']
const IDEAS = ['What Adding Means', 'Make Ten', 'Adding on a Number Line', 'Adding Tens and Ones', 'Regrouping: Trade Ten Ones for a Ten',
  'What Subtracting Means', 'Subtracting on a Number Line', 'Subtracting as Comparing', 'Breaking a Ten to Subtract', 'Fact Families',
  'Equal Groups', 'Arrays', 'Skip Counting', 'Multiplying by 2, 5 and 10', 'Sharing Fairly', 'Making Groups', 'Multiplication and Division Are Partners']
const pad = n => String(n).padStart(2, '0')

if (typeof localStorage !== 'undefined' && localStorage.getItem('fixture:skill-courses')) {
  const add = (id, slug, title, type, titles) => {
    courses.push({ id, slug, title, description: `${title} for second grade.`, audience: 'kids' })
    titles.forEach((t, i) => lessons.push({ id: `${id}-${i + 1}`, course_id: id, lesson_number: i + 1, title: t, lesson_type: type, content_url: `/content/${slug}/lesson_${pad(i + 1)}.json` }))
  }
  add('reading', 'reading-2', 'Reading', 'reading_passage', READING)
  add('ideas', 'math-ideas', 'Math Ideas', 'visual', IDEAS)
  add('strategies', 'math-strategies', 'Math Strategies', 'math_practice', STRATEGIES)
  add('tables', 'times-tables', 'Times Tables', 'math_practice', TABLES)
  ;['Adding to 20', 'Subtracting from 20', 'Missing Numbers'].forEach((title, i) => lessons.push({
    id: `math-${i + 4}`, course_id: 'math', lesson_number: i + 4, title, lesson_type: 'math_practice', content_url: `/content/math-facts/lesson_0${i + 4}.json`,
  }))
}

// Mixed progress as of today: some mastered (one due for review), some
// practicing, the rest untouched.
export function sampleProgress(today = chicagoDate()) {
  const good = (back, attempts = 10) => ({ day: addDays(today, -back), correct: attempts, attempts })
  const mastered = (back, review) => ({ state: 'mastered', sessions: [good(back + 2), good(back + 1), good(back)], correct_count: 30, attempt_count: 30,
    mastered_at: addDays(today, -back), last_practiced: addDays(today, -back), next_review: addDays(today, review), review_step: 0, review_correct: 0, review_attempts: 0 })
  const practicing = (days, attempts = 10) => ({ state: 'practicing', sessions: Array.from({ length: days }, (_, i) => good(days - i, attempts)),
    correct_count: days * attempts, attempt_count: days * attempts, mastered_at: null, last_practiced: addDays(today, -1), next_review: null, review_step: 0, review_correct: 0, review_attempts: 0 })
  return {
    'facts.add.within10': mastered(9, 2),
    'facts.sub.within10': mastered(5, -1),
    'facts.strategy.plus0and1': mastered(4, 3),
    'facts.strategy.doubles': practicing(2),
    'facts.strategy.plus10': practicing(1),
    'comp.evidence': mastered(3, 0),
    'lit.character': practicing(2, 2),
    'vocab.context': practicing(1, 2),
    'comp.inference': { ...practicing(1, 1), state: 'learning', sessions: [{ day: addDays(today, -1), correct: 0, attempts: 1 }] },
  }
}

const key = id => `fixture:skill_progress:${id}`
const load = id => {
  const stored = localStorage.getItem(key(id))
  if (stored) return JSON.parse(stored)
  return localStorage.getItem('fixture:skills') === 'sample' && id === 'rush' ? sampleProgress() : {}
}

// Returns { data } or { error } like supabase.rpc, or undefined when not a skill RPC.
export function skillRpc(name, args) {
  if (!['skill_progress_for', 'record_skill_results'].includes(name)) return undefined
  if (localStorage.getItem('fixture:skills') === 'missing') return { error: { message: 'fixture: function does not exist' } }
  const profiles = JSON.parse(localStorage.getItem('fixture:profiles') || 'null')
  const child = profiles ? profiles.some(p => p.id === args.p_profile_id && p.role === 'child') : ['rush', 'zinc'].includes(args.p_profile_id)
  if (!child) return { error: { message: 'Child profile unavailable' } }
  const progress = load(args.p_profile_id)
  if (name === 'skill_progress_for') return { data: Object.entries(progress).map(([skill_id, rec]) => ({ skill_id, ...rec })) }
  const before = progress
  const after = recordResults(progress, args.p_results, chicagoDate())
  localStorage.setItem(key(args.p_profile_id), JSON.stringify(after))
  const events = JSON.parse(localStorage.getItem('fixture:skill_events') || '[]')
  for (const r of args.p_results) events.push({ profile_id: args.p_profile_id, lesson_id: args.p_lesson_id, ...r })
  localStorage.setItem('fixture:skill_events', JSON.stringify(events))
  return { data: args.p_results.map(r => ({ skill_id: r.skill, state: after[r.skill].state, mastered_at: after[r.skill].mastered_at,
    next_review: after[r.skill].next_review, newly_mastered: after[r.skill].state === 'mastered' && before[r.skill]?.state !== 'mastered' })) }
}
