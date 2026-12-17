import test from 'node:test'
import assert from 'node:assert/strict'
import { planState, canStart, stepForLesson, practiceCourses, canPay, slotProblem, changeKind, moveSlot, toTemplateJson, describeSlot, newSlot } from '../src/lib/dailyPlan.js'

const step = (slot, extra = {}) => ({ slot, school_day: '2026-12-17', slug: 'math-facts', lesson_number: slot, completed: false, skipped: false, any_order: false, ...extra })

test('progress counts every step except skipped ones', () => {
  const steps = [step(1, { completed: true }), step(2, { skipped: true }), step(3), step(4, { kind: 'offline', slug: null, lesson_number: null })]
  const state = planState(steps)
  assert.deepEqual([state.done, state.total, state.next.slot, state.complete], [1, 3, 3, false])
  assert.equal(planState([step(1, { completed: true }), step(2, { skipped: true })]).complete, true)
  assert.equal(planState([]).complete, false, 'an empty plan is not a finished plan')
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

test('extra practice lists plan courses then assigned ones, once each', () => {
  const courses = [{ id: 'a', slug: 'math-facts', title: 'Math Facts' }, { id: 'b', slug: 'spanish-kids-1', title: 'Spanish Quest' }, { id: 'c', slug: 'harmony', title: 'Harmony' }]
  const steps = [step(1), step(2, { slug: 'spanish-kids-1' }), step(3, { slug: null })]
  assert.deepEqual(practiceCourses(steps, courses, ['c', 'a']).map(c => c.slug), ['math-facts', 'spanish-kids-1', 'harmony'])
})

test('only Math Facts slots may pay, as in plan_slot_payable()', () => {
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
