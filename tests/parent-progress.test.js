import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEFAULT_PLAN } from '../src/lib/dailyPlan.js'
import { createForecast, forecastCourses, forecastDay, finishDay, nextSchoolDay, schoolDaysBetween } from '../src/lib/planForecast.js'
import {
  childCourses, coursePaces, paceText, defaultSemester, semesterFor, semesterProblem, semesterStatus, planCourses, tomorrowPlan, skillGroups, skillDetail,
  weekChanges, filterLibrary, bySubject,
} from '../src/lib/parentProgress.js'
import { hasGuide, skillGuide } from '../src/lib/skillGuide.js'
import { GRADE2_COURSES } from './fixtures/grade2.js'
import { sampleWeekReport } from './fixtures/report.js'

const map = JSON.parse(readFileSync(new URL('../public/content/skills/grade2.json', import.meta.url), 'utf8'))
const tables = (list, doneIds = {}, extra = {}) => childCourses({
  courses: list.map(c => ({ id: `c-${c.slug}`, slug: c.slug, title: c.title, audience: 'kids' })),
  lessons: list.flatMap(c => c.lessons.map(([n, title, type]) => ({ id: `${c.slug}-${n}`, course_id: `c-${c.slug}`, lesson_number: n, title, lesson_type: type }))),
  progress: Object.entries(doneIds).map(([lesson_id, day]) => ({ lesson_id, status: 'completed', completed_at: `${day}T18:00:00Z` })), slots: DEFAULT_PLAN, ...extra,
})
const small = (slug, n) => ({ slug, title: slug, lessons: Array.from({ length: n }, (_, i) => [i + 1, `${slug} ${i + 1}`, 'visual']) })
const FULL = [...GRADE2_COURSES, small('math-facts', 6), small('spanish-kids-1', 3)]
const semester = { start: '2027-01-04', end: '2027-05-07' }

test('school days', () => {
  assert.equal(nextSchoolDay('2026-12-18'), '2026-12-21') // Friday to Monday
  assert.equal(nextSchoolDay('2026-12-19'), '2026-12-21')
  assert.equal(schoolDaysBetween('2027-01-04', '2027-05-07'), 90)
  assert.equal(schoolDaysBetween('2027-01-08', '2027-01-11'), 2)
  assert.equal(schoolDaysBetween('2027-01-09', '2027-01-10'), 0)
  assert.equal(schoolDaysBetween('2027-01-11', '2027-01-08'), 0)
})

test('semester dates: defaults, saved, refused', () => {
  assert.deepEqual(defaultSemester('2026-12-22'), semester)
  assert.deepEqual(defaultSemester('2027-03-01'), semester)
  assert.deepEqual(defaultSemester('2027-07-01'), { start: '2028-01-10', end: '2028-05-12' })
  assert.equal(semesterFor({ semester_start: '2027-01-11', semester_end: '2027-05-28' }).isDefault, false)
  assert.equal(semesterFor({ semester_start: '2027-01-11', semester_end: null }, '2026-12-22').isDefault, true)
  assert.match(semesterProblem({ start: '2027-02-30', end: '2027-05-01' }), /Pick/)
  assert.match(semesterProblem({ start: '2027-05-01', end: '2027-05-01' }), /after/)
  assert.equal(semesterProblem(semester), null)
  assert.equal(semesterStatus(semester, '2026-12-22'), 'Starts Jan 4. 18 school weeks.')
  assert.equal(semesterStatus(semester, '2027-02-03'), 'Week 5 of 18.')
  assert.equal(semesterStatus(semester, '2027-05-08'), 'Ended May 7.')
})

// The same cases as section 5 of tests/plan-order-db.mjs, which runs the SQL.
test('the forecast walks a rotation like plan_slot_lesson()', () => {
  const run = (list, slot, days, done) => {
    const state = createForecast(tables(list, done))
    const out = []
    for (let i = 0, day = '2027-01-04'; i < days; i++, day = nextSchoolDay(day)) {
      const steps = forecastDay(state, [slot], day)
      out.push(steps[0] ? steps[0].slug[0] + steps[0].lesson.number : '-')
      finishDay(state, steps, day)
    }
    return out.join(' ')
  }
  const pair = { kind: 'rotate', config: { courses: ['concept'], pairs: { concept: 'practice' } } }
  assert.equal(run([small('concept', 3), small('practice', 5)], pair, 10), 'c1 p1 c2 p2 c3 p3 p4 p5 c1 c2')
  assert.equal(run([small('concept', 3), small('practice', 5)], pair, 4, { 'concept-1': '2027-01-01', 'concept-2': '2027-01-01' }), 'p1 p2 c3 p3')
  assert.equal(run([small('a', 2), small('b', 9)], { kind: 'rotate', config: { courses: ['a', 'b'], mode: 'weekday' } }, 5), 'a1 b1 a2 b2 a1')
  assert.equal(run([small('a', 2), small('b', 9)], { kind: 'rotate', config: { courses: ['a', 'b'], mode: 'weekday', drop_finished: true } }, 6), 'a1 b1 a2 b2 b3 b4')
  assert.equal(run([small('a', 1), small('b', 3), small('c', 3)], { kind: 'rotate', config: { courses: [['a', 'b', 'c']] } }, 6), 'a1 b1 c1 b2 c2 b3', 'a group takes turns; a finished course leaves')
  assert.equal(run([small('a', 2)], { kind: 'course_lesson', config: { course: 'a', lesson_number: 1, once: true } }, 2), 'a1 -')
})

// The new default plan's own paces: tests/plan-pace.test.js. Here a plan that
// falls short (Math Practice Tue and Thu, Writing Thu, as before round 4).
const THIN = [
  { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 } },
  { kind: 'rotate', config: { courses: ['math-ideas', 'math-practice'], mode: 'weekday' } },
  { kind: 'rotate', config: { courses: ['word-work-2', 'grammar-2', 'word-work-2', 'writing-2', 'grammar-2'], pairs: { 'grammar-2': 'grammar-ideas' } } },
  { kind: 'rotate', config: { courses: ['science-2', 'science-2', 'mind-quest'] } },
]
test('a plan that is too thin: which courses fall short, and what would fix them', () => {
  const paces = coursePaces({ courses: tables(FULL, {}, { slots: THIN }), slots: THIN, semester, today: '2026-12-22', map })
  const by = Object.fromEntries(paces.map(p => [p.course.slug, p]))
  assert.equal(by['math-ideas'].status, 'on_pace')
  assert.equal(by['grammar-2'].status, 'enough')
  assert.equal(by['mind-quest'].status, 'on_pace')
  assert.equal(by['math-facts'].status, 'daily')
  assert.equal(by['times-tables'], undefined, 'not assigned and not in the plan')
  const practice = by['math-practice']
  assert.equal(practice.status, 'late')
  assert.equal(practice.reach, 36, 'two a week for 18 weeks')
  assert.ok(practice.extraPerWeek >= 2)
  assert.ok(practice.missing.includes('add2.multi'))
  assert.equal(Math.round(practice.perWeek * 10) / 10, 2)
  const text = paceText(practice, { name: 'Rush', end: semester.end })
  assert.match(text.line, /about 2 lessons a week\. At this pace Rush finishes around Oct 26/)
  assert.match(text.fix, /Add \d more Math Practice days a week/)
  assert.match(paceText(by['grammar-2'], { end: semester.end }).fix, /more lessons than the semester needs, and that is fine/)
  for (const p of paces) assert.ok(paceText(p, {}).line, p.course.slug)
})

test('the practice days the fix asks for really do bring every skill in', () => {
  const short = coursePaces({ courses: tables(FULL, {}, { slots: THIN }), slots: THIN, semester, today: '2026-12-22', map }).find(p => p.course.slug === 'math-practice')
  const slots = THIN.concat({ kind: 'rotate', config: { courses: Array.from({ length: 5 }, (_, i) => (i < short.extraPerWeek ? 'math-practice' : 'mind-quest')) } })
  const pace = coursePaces({ courses: tables(FULL, {}, { slots }), slots, semester, today: '2026-12-22', map }).find(p => p.course.slug === 'math-practice')
  assert.ok(['enough', 'on_pace'].includes(pace.status), pace.status)
})

test('pace edges: done, over, today counted once', () => {
  const list = [small('math-ideas', 4)]
  const slots = [{ kind: 'next_lesson', config: { course: 'math-ideas' } }]
  const pace = (done, over = {}) => coursePaces({ courses: tables(list, done, { slots }), slots, semester, today: '2027-01-05', map, ...over })[0]
  assert.equal(pace({}).finishDay, '2027-01-08', 'today, then three more days')
  const todaySteps = [{ lesson_id: 'math-ideas-1', course_slug: 'math-ideas', title: 'x' }]
  assert.equal(pace({}, { todaySteps }).finishDay, '2027-01-08', 'today’s open lesson is the first of the four')
  assert.equal(pace({}, { todaySteps }).next.number, 1, 'still the next lesson until it is done')
  assert.equal(pace({ 'math-ideas-1': '2027-01-05' }, { todaySteps }).finishDay, '2027-01-08', 'and not counted twice once it is done')
  assert.equal(pace({ 'math-ideas-1': '2027-01-04', 'math-ideas-2': '2027-01-04', 'math-ideas-3': '2027-01-04', 'math-ideas-4': '2027-01-05' }).status, 'done')
  assert.equal(pace({}, { today: '2027-05-10' }).status, 'over')
  assert.equal(pace({}, { semester: { start: '2027-01-04', end: '2027-01-06' } }).status, 'late', 'a concept course has to finish')
})

test('reading starts where the placement put it, earlier passages last', () => {
  const state = createForecast(tables([small('reading-2', 5)]), { readingStart: 4 })
  const { served } = forecastCourses(state, [{ kind: 'next_lesson', config: { course: 'reading-2' } }], '2027-01-04')
  assert.deepEqual(served['reading-2'].map(s => s.lesson.number), [4, 5, 1, 2, 3])
})

test('how the plan uses each course', () => {
  const how = planCourses(DEFAULT_PLAN)
  assert.equal(how.get('checkups'), 'once'); assert.equal(how.get('math-facts'), 'fixed')
  assert.equal(how.get('grammar-ideas'), 'next', 'pair partners'); assert.equal(how.get('typing-1'), 'next', 'group members')
})

test('tomorrow: after today’s plan, with a review that is due', () => {
  const courses = tables(FULL, { 'checkups-1': '2026-12-01', 'math-strategies-2': '2026-12-02' })
  const progress = { 'facts.strategy.doubles': { state: 'mastered', next_review: '2026-12-20', sessions: [] } }
  const plan = tomorrowPlan({ courses, slots: DEFAULT_PLAN, today: '2027-01-08', map, progress, todaySteps: [{ course_slug: 'math-ideas', lesson_id: 'math-ideas-1' }] })
  assert.equal(plan.day, '2027-01-11')
  assert.deepEqual(plan.steps.map(s => s.lesson?.id || s.title), ['math-facts-1', 'math-facts-2', 'math-facts-3', 'math-ideas-18', 'math-strategies-1', 'reading-skills-1', 'math-strategies-2', 'word-work-2-1', 'science-2-1',
    'Read a real book for 20 minutes', 'Handwriting on paper'].flatMap(x => (x === 'math-facts-3' ? [x, x] : [x])))
  assert.equal(plan.steps.find(s => s.kind === 'review').skill, 'facts.strategy.doubles')
})

test('skills: states, numbers and the detail panel', () => {
  const today = '2026-12-22'
  const progress = {
    'facts.add.within10': { state: 'mastered', correct_count: 30, attempt_count: 30, last_practiced: '2026-12-10', next_review: '2026-12-20', sessions: [] },
    'facts.strategy.doubles': { state: 'practicing', correct_count: 17, attempt_count: 20, last_practiced: '2026-12-21', next_review: null,
      sessions: [{ day: '2026-12-20', correct: 8, attempts: 10 }, { day: '2026-12-21', correct: 9, attempts: 10 }] },
  }
  const groups = skillGroups(map, progress, () => true, today)
  assert.equal(groups.reduce((n, g) => n + g.total, 0), map.skills.length)
  const math = groups.find(g => g.subject === 'math')
  assert.deepEqual([math.counts.due, math.counts.mastered, math.counts.practicing], [1, 0, 1])
  assert.equal(Object.values(math.counts).reduce((a, b) => a + b), math.total)
  const detail = skillDetail({ map, progress, id: 'facts.strategy.doubles', courses: tables(FULL, { 'math-strategies-2': '2026-12-20' }), today })
  assert.equal(detail.accuracy, 85); assert.equal(detail.teks, '2.4A')
  assert.deepEqual(detail.sessions.map(s => s.pct), [90, 80], 'newest first')
  assert.ok(detail.practice.some(l => l.id === 'math-strategies-2' && l.done))
  assert.equal(skillDetail({ map, id: 'no.such', courses: [] }), null)
})

test('every skill has a parent sentence and a home idea', () => {
  for (const skill of map.skills) {
    assert.ok(hasGuide(skill.id), skill.id)
    const { means, home } = skillGuide(skill)
    assert.ok(means.length > 15 && home.length > 15, skill.id)
    assert.doesNotMatch(means + home, /\u2014/, skill.id)
  }
  assert.equal(skillGuide({ id: 'new.skill', description: 'Something new.' }).means, 'Something new.')
})

test('what changed this week, with and without the report', () => {
  const full = weekChanges(sampleWeekReport('2026-12-14', '2026-12-18'), map)
  assert.deepEqual(full.stuck.map(s => s.name), ['Figure it out', 'Plus 9'])
  const rows = { 'comp.evidence': { state: 'mastered', mastered_at: '2026-12-15' }, 'lit.plot': { state: 'mastered', mastered_at: '2026-12-01' } }
  const partial = weekChanges(null, map, rows, '2026-12-18')
  assert.equal(partial.partial, true); assert.deepEqual(partial.mastered.map(s => s.id), ['comp.evidence'])
})

test('library filters and subjects', () => {
  const courses = tables(FULL, { 'math-ideas-1': '2026-12-01' })
  assert.equal(filterLibrary(courses).some(c => c.slug === 'times-tables'), false)
  assert.equal(filterLibrary(courses, { all: true }).some(c => c.slug === 'times-tables'), true)
  assert.deepEqual(filterLibrary(courses, { text: 'pancake surp' }).flatMap(c => c.shown.map(l => l.id)), ['reading-2-1'])
  assert.equal(filterLibrary(courses, { todo: true, subject: 'math' }).find(c => c.slug === 'math-ideas').shown.length, 51)
  assert.deepEqual(bySubject(filterLibrary(courses)).slice(0, 3).map(g => g.name), ['Math', 'Reading', 'Word work'])
})
