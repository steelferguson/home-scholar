import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  planState, canStart, stepForLesson, practiceCourses, canPay, slotProblem, changeKind, moveSlot, toTemplateJson, describeSlot, newSlot,
  DEFAULT_PLAN, rotationPick, weekdayRotation, PRACTICE_PARTNERS, rotationCourses, entryName, PAID_COURSES,
} from '../src/lib/dailyPlan.js'

const step = (slot, extra = {}) => ({ slot, school_day: '2026-12-17', slug: 'math-facts', lesson_number: slot, completed: false, skipped: false, any_order: false, ...extra })

test('progress counts every step except skipped ones', () => {
  const steps = [step(1, { completed: true }), step(2, { skipped: true }), step(3), step(4, { kind: 'offline', slug: null, lesson_number: null })]
  const state = planState(steps)
  assert.deepEqual([state.done, state.total, state.next.slot, state.complete], [1, 3, 3, false])
  assert.equal(planState([step(1, { completed: true }), step(2, { skipped: true })]).complete, true)
  assert.equal(planState([]).complete, false, 'an empty plan is not a finished plan')
})

test('pending offline work unlocks the next lesson without earning progress or completing the plan', () => {
  const pending = step(1, { kind: 'offline', slug: null, review_state: 'pending' })
  const lesson = step(2)
  const state = planState([pending, lesson])
  assert.deepEqual([state.done, state.total, state.next], [0, 2, lesson])
  assert.equal(stepForLesson([pending, lesson], 'math-facts', 2), lesson)
  assert.equal(canStart({ ...pending, free: true }, { ...state, anyOrder: true }), false)
  const waiting = planState([pending, { ...lesson, completed: true }])
  assert.deepEqual([waiting.done, waiting.complete, waiting.next], [1, false, null])
  assert.equal(planState([{ ...pending, skipped: true }]).total, 0)
  const fix = { ...pending, review_state: 'correction' }
  assert.equal(planState([fix, lesson]).next, fix)
  assert.equal(canStart(fix, planState([fix])), true)
  assert.equal(planState([{ ...pending, review_state: 'approved', completed: true }]).complete, true)
})

test('in order only the next step starts; any order opens every unfinished step', () => {
  const steps = [step(1), step(2), step(3, { completed: true })]
  const state = planState(steps)
  assert.deepEqual(steps.map(s => canStart(s, state)), [true, false, false])
  const loose = steps.map(s => ({ ...s, any_order: true }))
  assert.deepEqual(loose.map(s => canStart(s, planState(loose))), [true, true, false])
  assert.equal(stepForLesson(steps, 'math-facts', '2'), null)
  assert.equal(stepForLesson(loose, 'math-facts', '2').slot, 2)
  assert.equal(stepForLesson(steps, 'math-facts', '1').slot, 1)
  assert.equal(stepForLesson(steps, 'reading-2', '1'), null)
})

test('a free step starts any time and holds nothing up, as in finish_daily_step()', () => {
  const steps = [step(1, { free: true, slug: 'checkups' }), step(2), step(3), step(4, { free: true })]
  const starts = list => { const state = planState(list); return list.map(s => canStart(s, state)) }
  assert.deepEqual(starts(steps), [true, true, false, true])
  assert.equal(planState(steps).next.slot, 2, 'the step to do now is the first one that is not free')
  assert.equal(stepForLesson(steps, 'checkups', '1').slot, 1)
  const left = steps.map(s => (s.free ? s : { ...s, completed: true })), state = planState(left)
  assert.deepEqual([state.onlyFree, state.complete, state.next.slot], [true, false, 1], 'the day is complete once the free steps are done or skipped too')
  assert.equal(planState([step(1, { free: true }), step(2)]).onlyFree, false)
  assert.equal(planState(left.map(s => (s.free ? { ...s, skipped: true } : s))).complete, true)
})

test('extra practice lists plan courses then assigned ones, once each', () => {
  const courses = [{ id: 'a', slug: 'math-facts', title: 'Math Facts' }, { id: 'b', slug: 'spanish-kids-1', title: 'Spanish Quest' }, { id: 'c', slug: 'harmony', title: 'Harmony' }]
  const steps = [step(1), step(2, { slug: 'spanish-kids-1' }), step(3, { slug: null })]
  assert.deepEqual(practiceCourses(steps, courses, ['c', 'a']).map(c => c.slug), ['math-facts', 'spanish-kids-1', 'harmony'])
})

test('only Math Facts and Times Tables slots may pay, as in plan_slot_payable()', () => {
  assert.equal(canPay({ kind: 'next_lesson', config: { course: 'times-tables' } }), true)
  assert.equal(canPay({ kind: 'next_lesson', config: { course: 'math-strategies' } }), false)
  const sql = readFileSync(new URL('../scripts/daily_plan_v2.sql', import.meta.url), 'utf8')
  const rule = /FUNCTION public\.plan_slot_payable[\s\S]*?IN \(('[^)]*)\)\n\$\$/.exec(sql)[1]
  assert.deepEqual(rule.split(', ').map(s => s.slice(1, -1)), PAID_COURSES)
  assert.equal(canPay({ kind: 'course_lesson', config: { course: 'math-facts' } }), true)
  assert.equal(canPay({ kind: 'next_lesson', config: { course: 'reading-2' } }), false)
  assert.equal(canPay({ kind: 'rotate', config: { courses: ['math-facts'] } }), false)
  assert.match(slotProblem({ kind: 'next_lesson', config: { course: 'reading-2' }, paid: true }), /Math Facts/)
  assert.equal(changeKind({ kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 2 }, paid: true }, 'rotate', []).paid, false)
  assert.deepEqual(toTemplateJson([{ kind: 'next_lesson', config: { course: 'reading-2' }, paid: true, label: ' ' }]), [{ kind: 'next_lesson', config: { course: 'reading-2' }, paid: false, label: null }])
})

test('editor validation and helpers match save_plan_template()', () => {
  assert.match(slotProblem(newSlot('offline')), /title/)
  assert.match(slotProblem({ kind: 'course_lesson', config: { course: 'x', lesson_number: 0 } }), /lesson number/)
  assert.match(slotProblem({ kind: 'rotate', config: { courses: [] } }), /one to ten/)
  assert.equal(slotProblem({ kind: 'review', config: {} }), null)
  assert.deepEqual(moveSlot([1, 2, 3], 0, -1), [1, 2, 3])
  assert.deepEqual(moveSlot([1, 2, 3], 2, -1), [1, 3, 2])
  assert.equal(toTemplateJson([{ kind: 'course_lesson', config: { course: 'math-facts', lesson_number: '3' }, paid: true, label: '' }])[0].config.lesson_number, 3)
  assert.equal(describeSlot({ kind: 'rotate', config: { courses: ['a', 'b'] } }, [{ slug: 'a', title: 'A' }]), 'Rotate by weekday: A, b')
})

// default_plan_template() rows from the SQL, as { kind, config, paid, label }.
const sqlDefault = () => {
  const sql = readFileSync(new URL('../scripts/daily_plan_v2.sql', import.meta.url), 'utf8')
  const body = sql.slice(sql.indexOf('FUNCTION public.default_plan_template()'), sql.indexOf('$$;', sql.indexOf('FUNCTION public.default_plan_template()')))
  return [...body.matchAll(/^\s*\((\d+), '(\w+)', '(.*?)'::jsonb, (true|false), (NULL|'[^']*')\),?$/gm)].map(m => ({
    pos: Number(m[1]), kind: m[2], config: JSON.parse(m[3]), paid: m[4] === 'true', label: m[5] === 'NULL' ? null : m[5].slice(1, -1),
  }))
}

test('the JS default plan is the SQL default plan, slot for slot', () => {
  const rows = sqlDefault()
  assert.equal(rows.length, DEFAULT_PLAN.length)
  assert.deepEqual(rows.map(r => r.pos), rows.map((_, i) => i + 1))
  assert.deepEqual(rows.map(row => ({ kind: row.kind, config: row.config, paid: row.paid, label: row.label })), DEFAULT_PLAN)
})

test('the default second grade day: only the four Math Facts sets pay, every slot is valid', () => {
  assert.deepEqual(DEFAULT_PLAN.filter(s => s.paid).map(s => [s.kind, s.config.course, s.config.lesson_number]),
    [['course_lesson', 'math-facts', 1], ['course_lesson', 'math-facts', 2], ['course_lesson', 'math-facts', 3], ['course_lesson', 'math-facts', 3]])
  for (const slot of DEFAULT_PLAN) assert.equal(slotProblem(slot), null, JSON.stringify(slot))
  // Every second grade course is in the day somewhere.
  const courses = new Set(DEFAULT_PLAN.flatMap(s => [s.config.course, ...rotationCourses(s.config.courses)]).filter(Boolean))
  const partners = new Set(DEFAULT_PLAN.flatMap(s => Object.values(s.config.pairs || {})))
  for (const slug of ['math-facts', 'math-ideas', 'math-practice', 'reading-2', 'reading-skills', 'word-work-2', 'grammar-2', 'writing-2', 'science-2',
    'social-2', 'mind-quest', 'typing-1', 'spanish-kids-1', 'checkups']) assert.ok(courses.has(slug), slug)
  for (const slug of ['grammar-ideas', 'science-practice', 'social-practice', 'money-smart', 'math-strategies', 'reading-stories']) assert.ok(partners.has(slug), slug)
  // Every default pair is one the editor offers.
  for (const slot of DEFAULT_PLAN) for (const [key, value] of Object.entries(slot.config.pairs || {})) assert.equal(PRACTICE_PARTNERS[key], value)
  assert.ok(!courses.has('times-tables') && !partners.has('times-tables'), 'a parent adds Times Tables')
  // The placement check is offered once, first, unpaid, and holds nothing up; the reading card opens the reading log by config.
  assert.deepEqual(DEFAULT_PLAN[0], { ...DEFAULT_PLAN[0], kind: 'course_lesson', paid: false, config: { ...DEFAULT_PLAN[0].config, course: 'checkups', lesson_number: 1, once: true, free: true } })
  assert.equal(DEFAULT_PLAN.filter(s => s.config.free).length, 1)
  const reading = DEFAULT_PLAN.find(s => s.kind === 'offline' && s.config.form === 'reading_log')
  assert.ok(reading && /Log my book/.test(reading.config.note) && !/[Tt]ick/.test(reading.config.note))
  assert.equal(DEFAULT_PLAN.filter(s => s.kind === 'review').length, 1)
  // App lessons per school day (Math Facts sets, then the rest) stay a sane count.
  assert.equal(DEFAULT_PLAN.filter(s => s.kind !== 'offline' && s.kind !== 'review' && !s.config.once).length, 9)
})

test('weekday rotations: each subject on the right days, missing courses dropped first', () => {
  const [math, practice, reading, words, explore] = DEFAULT_PLAN.filter(s => s.kind === 'rotate').map(s => s.config.courses)
  const week = list => [1, 2, 3, 4, 5].map(d => rotationPick(list, d))
  assert.deepEqual(week(math), ['math-ideas', 'math-practice', 'math-ideas', 'math-ideas', 'math-ideas'])
  assert.deepEqual(week(practice), ['math-practice', 'writing-2', 'math-practice', 'math-practice', 'math-practice'])
  // Practice every day, never twice, until the idea lessons are done; then their days are practice too.
  assert.deepEqual(week(math).map((slug, i) => [slug, week(practice)[i]].filter(s => s === 'math-practice').length), [1, 1, 1, 1, 1])
  assert.deepEqual(week(math.filter(s => s !== 'math-ideas')), Array(5).fill('math-practice'))
  // Reading Detective Mon, Wed, Fri until it is finished; then (dropped) a passage every day.
  assert.deepEqual(week(reading), ['reading-skills', 'reading-2', 'reading-skills', 'reading-2', 'reading-skills'])
  assert.deepEqual(week(reading.filter(s => s !== 'reading-skills')), Array(5).fill('reading-2'))
  assert.equal(DEFAULT_PLAN.find(s => s.config.courses === reading).config.drop_finished, true)
  // Core subjects first (Texas: reading, spelling, grammar, math, good citizenship).
  assert.deepEqual(week(words), ['word-work-2', 'grammar-2', 'word-work-2', 'writing-2', 'grammar-2'])
  const enrichment = ['mind-quest', 'typing-1', 'spanish-kids-1']
  assert.deepEqual(week(explore), ['science-2', 'science-2', 'social-2', 'social-2', enrichment])
  // Slots over an 18 week semester: 72 for 52 math ideas and 6 Money Smart, 36
  // for 36 word work, 36 grammar days, 36 writing days (in two slots), 36
  // science and 36 social studies days, 18 enrichment Fridays. What they reach:
  // tests/plan-pace.test.js.
  const perWeek = (list, entry) => week(list).filter(x => JSON.stringify(x) === JSON.stringify(entry)).length
  assert.deepEqual([perWeek(math, 'math-ideas') * 18, perWeek(words, 'word-work-2') * 18, perWeek(words, 'grammar-2') * 18, (perWeek(words, 'writing-2') + perWeek(practice, 'writing-2')) * 18,
    perWeek(explore, 'science-2') * 18, perWeek(explore, 'social-2') * 18, perWeek(explore, enrichment) * 18], [72, 36, 36, 36, 36, 36, 18])
  // Only Spanish set up: its group every day. Nothing set up: nothing.
  assert.deepEqual(week(explore).map((_, i) => rotationPick(explore, i + 1, slug => slug === 'spanish-kids-1')), Array(5).fill(['spanish-kids-1']))
  assert.deepEqual(week(explore).map((_, i) => rotationPick(explore, i + 1, slug => slug !== 'typing-1'))[4], ['mind-quest', 'spanish-kids-1'], 'a missing course leaves the group')
  assert.equal(rotationPick(explore, 1, () => false), null)
  const titles = [{ slug: 'word-work-2', title: 'Word Work' }, { slug: 'writing-2', title: 'Writing' }, { slug: 'grammar-2', title: 'Grammar' }]
  assert.equal(weekdayRotation(DEFAULT_PLAN[9], titles), 'Mon Word Work, Tue Grammar, Wed Word Work, Thu Writing, Fri Grammar')
  assert.equal(weekdayRotation(DEFAULT_PLAN[9], [...titles, { slug: 'grammar-ideas', title: 'Grammar Ideas' }]),
    'Mon Word Work, Tue Grammar or Grammar Ideas, Wed Word Work, Thu Writing, Fri Grammar or Grammar Ideas')
  const explorers = [{ slug: 'science-2', title: 'Science' }, { slug: 'social-2', title: 'Social Studies' }, { slug: 'mind-quest', title: 'Mind Quest' },
    { slug: 'typing-1', title: 'Typing' }, { slug: 'spanish-kids-1', title: 'Spanish Quest' }]
  assert.equal(weekdayRotation(DEFAULT_PLAN[10], explorers),
    'Mon Science, Tue Science, Wed Social Studies, Thu Social Studies, Fri Mind Quest, Typing or Spanish Quest in turn')
  assert.equal(entryName(['a'], s => s.toUpperCase()), 'A')
  assert.equal(weekdayRotation(DEFAULT_PLAN[9], titles.slice(0, 1)), 'Mon Word Work, Tue Word Work, Wed Word Work, Thu Word Work, Fri Word Work')
  assert.equal(weekdayRotation(DEFAULT_PLAN[9], []), '')
  assert.equal(weekdayRotation({ kind: 'rotate', config: { courses: ['grammar-2'], mode: 'round_robin' } }, titles), '')
})

test('once and form are checked like save_plan_template()', () => {
  assert.equal(slotProblem({ kind: 'course_lesson', config: { course: 'checkups', lesson_number: 1, once: true }, paid: false, label: '' }), null)
  assert.match(slotProblem({ kind: 'course_lesson', config: { course: 'checkups', lesson_number: 1, once: 'yes' }, paid: false, label: '' }), /Once/)
  assert.match(slotProblem({ kind: 'offline', config: { title: 'Card', once: true }, paid: false, label: '' }), /Once/)
  assert.equal(slotProblem({ kind: 'offline', config: { title: 'Card', free: true }, paid: false, label: '' }), null)
  assert.match(slotProblem({ kind: 'offline', config: { title: 'Card', free: 'yes' }, paid: false, label: '' }), /Any time/)
  assert.equal(slotProblem({ kind: 'offline', config: { title: 'Read', form: 'reading_log' }, paid: false, label: '' }), null)
  assert.match(slotProblem({ kind: 'offline', config: { title: 'Read', form: 'quiz' }, paid: false, label: '' }), /reading log/)
  assert.match(slotProblem({ kind: 'next_lesson', config: { course: 'reading-2', form: 'reading_log' }, paid: false, label: '' }), /reading log/)
  assert.equal(toTemplateJson([DEFAULT_PLAN[11]])[0].config.form, 'reading_log', 'saving keeps the form')
})

test('drop_finished and pairs are checked like save_plan_template()', () => {
  const rotate = config => ({ kind: 'rotate', config: { courses: ['science-2', 'mind-quest'], mode: 'weekday', ...config }, paid: false, label: '' })
  assert.equal(slotProblem(rotate({ drop_finished: true, pairs: { 'science-2': 'science-practice' } })), null)
  assert.match(slotProblem(rotate({ drop_finished: 'yes' })), /finished/)
  assert.match(slotProblem({ kind: 'next_lesson', config: { course: 'reading-2', drop_finished: true }, paid: false, label: '' }), /finished/)
  assert.match(slotProblem(rotate({ pairs: { 'social-2': 'social-practice' } })), /Pair/, 'the paired course must be in the rotation')
  assert.match(slotProblem(rotate({ pairs: { 'science-2': 'science-2' } })), /Pair/)
  assert.match(slotProblem(rotate({ pairs: { 'science-2': 3 } })), /Pair/)
  assert.match(slotProblem(rotate({ pairs: ['science-practice'] })), /Pair/)
  assert.match(slotProblem({ kind: 'next_lesson', config: { course: 'science-2', pairs: { 'science-2': 'science-practice' } }, paid: false, label: '' }), /Pair/)
  const courses = [{ slug: 'science-2', title: 'Science' }, { slug: 'science-practice', title: 'Science Practice' }, { slug: 'mind-quest', title: 'Mind Quest' }]
  assert.equal(describeSlot(rotate({ drop_finished: true, pairs: { 'science-2': 'science-practice' } }), courses),
    'Rotate by weekday: Science with Science Practice, Mind Quest (a finished course drops out)')
  assert.deepEqual(toTemplateJson([rotate({ pairs: { 'science-2': 'science-practice' } })])[0].config.pairs, { 'science-2': 'science-practice' }, 'saving keeps pairs')
  assert.equal(changeKind(rotate({ pairs: { 'science-2': 'science-practice' } }), 'next_lesson', courses).config.pairs, undefined)
})

test('a rotation entry may be a group that takes turns, checked like save_plan_template()', () => {
  const rotate = courses => ({ kind: 'rotate', config: { courses, mode: 'weekday' }, paid: false, label: '' })
  assert.equal(slotProblem(rotate(['science-2', ['mind-quest', 'typing-1']])), null)
  assert.match(slotProblem(rotate(['science-2', []])), /one to ten/)
  assert.match(slotProblem(rotate([['mind-quest', 7]])), /one to ten/)
  assert.match(slotProblem(rotate([['mind-quest', ['typing-1']]])), /one to ten/)
  assert.match(slotProblem(rotate([Array(11).fill('typing-1')])), /one to ten/)
  assert.match(slotProblem({ ...rotate([['science-2', 'mind-quest']]), config: { courses: [['science-2', 'mind-quest']], pairs: { 'science-2': 'science-practice' } } }), /Pair/,
    'pairs key on single-course entries only')
  const courses = [{ slug: 'science-2', title: 'Science' }, { slug: 'mind-quest', title: 'Mind Quest' }, { slug: 'typing-1', title: 'Typing' }]
  assert.equal(describeSlot(rotate(['science-2', ['mind-quest', 'typing-1']]), courses), 'Rotate by weekday: Science, Mind Quest or Typing in turn')
  assert.equal(changeKind(rotate([['mind-quest', 'typing-1']]), 'next_lesson', courses).config.course, 'mind-quest')
  assert.deepEqual(rotationCourses(['a', ['b', 'a'], 'c']), ['a', 'b', 'c'])
  assert.deepEqual(toTemplateJson([rotate(['a', ['b', 'c']])])[0].config.courses, ['a', ['b', 'c']], 'saving keeps groups')
})
