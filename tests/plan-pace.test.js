// The default plan's pace (src/lib/dailyPlan.js DEFAULT_PLAN with the order in
// src/lib/planOrder.js), by the parent Progress section's own forecast over
// the real content: every second grade skill comes up, idea lesson and
// practice, before the 18 week semester ends, in about 40 to 50 minutes a day.
import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PLAN } from '../src/lib/dailyPlan.js'
import { coursePaces } from '../src/lib/parentProgress.js'
import { planVerdict, skillReach, weekMinutes, coursesFor } from '../src/lib/planPace.js'
import { schoolDaysBetween } from '../src/lib/planForecast.js'
import { addDays } from '../src/lib/skills.js'
import { MAP, SEMESTER, semesterCourses } from './fixtures/semester.js'

const slots = DEFAULT_PLAN
const reach = (courses, more) => skillReach({ courses, slots, map: MAP, from: SEMESTER.start, end: SEMESTER.end, ...more })
const missed = rows => rows.filter(r => r.missing.length).map(r => r.skill.id)
// With and without the chapter stories (their content may not be there yet).
const CASES = [['no chapter stories', semesterCourses(slots, { skip: ['reading-stories'] })], ['with chapter stories', semesterCourses(slots, { stories: true })]]

for (const [name, courses] of CASES) test(`every course is on pace or has enough: ${name}`, () => {
  const paces = coursePaces({ courses, slots, semester: SEMESTER, today: SEMESTER.start, map: MAP })
  const by = Object.fromEntries(paces.map(p => [p.course.slug, p.status]))
  assert.deepEqual(by, {
    checkups: 'not_in_plan', 'math-facts': 'daily', 'math-strategies': 'on_pace', 'math-ideas': 'on_pace', 'money-smart': 'on_pace', 'math-practice': 'on_pace',
    'reading-skills': 'on_pace', 'reading-2': 'enough', ...(name.startsWith('with') ? { 'reading-stories': 'on_pace' } : {}),
    'word-work-2': 'on_pace', 'grammar-2': 'enough', 'grammar-ideas': 'on_pace', 'writing-2': 'enough',
    'science-2': 'on_pace', 'science-practice': 'enough', 'social-2': 'on_pace', 'social-practice': 'enough',
    'mind-quest': 'enough', 'typing-1': 'enough', 'spanish-kids-1': 'on_pace',
  })
  assert.deepEqual(paces.flatMap(p => p.missing), [])
})

for (const [name, courses] of CASES) test(`every skill gets its idea lesson and practice by May 7: ${name}`, () => {
  const rows = reach(courses)
  assert.deepEqual(missed(rows), [])
  // The only skills without practice are the ones only Times Tables practices:
  // a parent adds that course when he is ready. Reading fluency has no lesson
  // (the parent's one minute check).
  assert.deepEqual(rows.filter(r => r.waiting).map(r => r.skill.id).filter(id => !/^facts\.(mult|div)\./.test(id)), ['mult.concept.arrays', 'div.concept.share', 'div.concept.group', 'div.concept.inverse'])
  for (const r of rows.filter(r => r.waiting && r.idea === undefined)) assert.match(r.skill.id, /^facts\.(mult\.[346789]|div\.)/)
  assert.deepEqual(MAP.skills.filter(s => !rows.some(r => r.skill.id === s.id)).map(s => s.id), ['flu.rate'])
  // Practice never comes before the idea lesson, except the daily Math Facts
  // sets and reading, where every passage practices many skills.
  for (const r of rows) if (r.idea && r.practice && r.skill.subject !== 'reading' && !r.skill.id.startsWith('facts.')) assert.ok(r.practice >= r.idea, `${r.skill.id}: practice ${r.practice}, idea ${r.idea}`)
})

test('math skills first come up no later than the weeks of the scope and sequence', () => {
  const week = day => Math.ceil(schoolDaysBetween(SEMESTER.start, day) / 5)
  for (const r of reach(CASES[0][1])) {
    const unit = MAP.units.find(u => u.skills.includes(r.skill.id))
    const first = [r.idea, r.practice].filter(Boolean).sort()[0]
    if (unit.subject !== 'math' || !first) continue
    assert.ok(week(first) <= Number(unit.weeks.split('-').at(-1)), `${r.skill.id}: week ${week(first)} of ${unit.weeks}`)
  }
})

test('a week lost to sickness or a holiday, or a later reading start, still reaches every skill', () => {
  const [, courses] = CASES[1]
  assert.deepEqual(missed(reach(courses, { end: addDays(SEMESTER.end, -7) })), [])
  for (const readingStart of [19, 31, 51]) for (const [, list] of CASES) assert.deepEqual(missed(reach(list, { readingStart })), [], `reading start ${readingStart}`)
})

test('a day stays under an hour in the app', () => {
  const week = weekMinutes(slots)
  for (const { minutes, review } of week) assert.ok(minutes >= 35 && minutes + review <= 55, JSON.stringify(week))
  assert.equal(weekMinutes([{ kind: 'rotate', config: { courses: ['math-ideas', ['mind-quest', 'typing-1']] } }]).map(d => d.minutes).join(' '), '5 4 5 4 5')
  assert.equal(weekMinutes([{ kind: 'next_lesson', config: { course: 'nope' } }, { kind: 'offline', config: { title: 'x' } }], () => false)[0].minutes, 0)
  // Once the idea lessons are done their days bring a second practice set, which is shorter.
  assert.ok(weekMinutes(slots, slug => slug !== 'math-ideas' && slug !== 'money-smart').every((d, i) => d.minutes <= week[i].minutes))
})

test('the editor verdict: fine, falling short, a course taken out, over', () => {
  const [, courses] = CASES[0]
  const say = (list, today = SEMESTER.start, more) => planVerdict({ courses, slots: list, map: MAP, semester: SEMESTER, today, ...more })
  assert.deepEqual([say(slots).ok, say(slots).short], [true, []])
  assert.match(say(slots).line, /^With this plan every skill is reached by May 7\. Times tables are not counted/)
  const times = slots.map((s, i) => (i === 4 ? { kind: 'next_lesson', config: { course: 'times-tables' }, paid: true } : s))
  assert.equal(say(times).line, 'With this plan every skill is reached by May 7.', 'with Times Tables in the plan every one counts')
  const thin = slots.filter(s => !(s.kind === 'rotate' && s.config.courses[0] === 'math-practice'))
  assert.equal(say(thin).ok, false)
  assert.match(say(thin).line, /^By May 7, Math Practice falls short: .* would not come up in time\./)
  const noScience = slots.map(s => (s.config.pairs?.['science-2'] ? { ...s, config: { courses: ['social-2'], pairs: { 'social-2': 'social-practice' } } } : s))
  assert.ok(say(noScience).short.some(c => c.slug === 'science-2' && !c.planned))
  assert.match(say(noScience).line, /Science is not in the plan: .* would be missed\./)
  assert.equal(say(slots, '2027-05-10'), null, 'the semester is over')
  assert.equal(planVerdict({ courses, slots, map: null, semester: SEMESTER, today: SEMESTER.start }), null)
  assert.equal(say(slots, '2027-04-26').ok, false, 'starting two weeks before the end is not enough')
  assert.equal(coursesFor(courses, []).every(c => c.planned === null), true)
})
