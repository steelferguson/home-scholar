// The first ten school days of the default plan (scripts/first_weeks.mjs):
// what they serve, and rules for the lessons a new child meets first.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { firstWeeks, lessonList } from '../scripts/first_weeks.mjs'
import { evidenceAnswers, sentenceText } from '../src/lib/reading.js'

const plan = await firstWeeks(10)
const lessons = lessonList(plan).map(l => ({ ...l, name: `${l.slug} ${l.lesson}`,
  content: JSON.parse(readFileSync(new URL(`../public/content/${l.slug}/lesson_${String(l.lesson).padStart(2, '0')}.json`, import.meta.url), 'utf8')) }))

test('ten school days: the check-up once, four paid Math Facts sets a day, a new lesson everywhere else', () => {
  assert.equal(plan.length, 10)
  const count = {}
  for (const day of plan) {
    assert.deepEqual(day.steps.filter(s => s.paid).map(s => `${s.slug} ${s.lesson}`), ['math-facts 1', 'math-facts 2', 'math-facts 3', 'math-facts 3'])
    for (const s of day.steps) if (s.slug && s.slug !== 'math-facts') count[`${s.slug} ${s.lesson}`] = (count[`${s.slug} ${s.lesson}`] || 0) + 1
  }
  assert.ok(Object.values(count).every(n => n === 1), JSON.stringify(count))
  assert.equal(count['checkups 1'], 1)
})

test('a wrong answer in a first lesson always gets a hint', () => {
  for (const l of lessons.filter(l => l.type === 'visual')) {
    for (const [i, step] of l.content.steps.entries()) {
      if (step.type !== 'quiz' && step.type !== 'number') continue
      assert.ok(step.hint?.length > 8, `${l.name} step ${i + 1} needs a hint`)
      if (step.type === 'quiz') assert.ok(!step.hint.toLowerCase().includes(String(step.choices[step.answer]).toLowerCase()) || String(step.choices[step.answer]).length < 3, `${l.name} step ${i + 1}: the hint gives the answer away`)
    }
  }
})

test('a Reading Detective question about a text shows that text', () => {
  for (const l of lessons.filter(l => l.slug === 'reading-skills')) for (const [i, step] of l.content.steps.entries()) {
    if (step.type === 'quiz' && /the text say|cactus|Pablo/i.test(step.question)) assert.match(step.md || '', /^> /, `${l.name} step ${i + 1}`)
  }
})

test('every accepted proof sentence is in its passage', () => {
  for (const l of lessons.filter(l => l.type === 'reading_passage')) for (const q of l.content.questions) {
    if (q.type === 'find_evidence') for (const id of evidenceAnswers(q)) assert.ok(sentenceText(l.content.passage, id), `${l.name} ${q.id} ${id}`)
  }
})
