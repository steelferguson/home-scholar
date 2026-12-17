// Lesson summaries -> skill results (src/lib/skillResults.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  tallyFirstTries, skillPracticeResults, wordWorkSkillFor, wordWorkSkillResults, quizSkillResults, kidLessonSkillResults,
} from '../src/lib/skillResults.js'
import { buildSkillSet, createSkillSession } from '../src/lib/mathgen/session.js'
import { createTracker } from '../src/lib/wordWork.js'
import { expandResults, sanitizeResults } from '../src/lib/skills.js'

const content = path => JSON.parse(readFileSync(new URL(`../public/content/${path}`, import.meta.url), 'utf8'))
const map = content('skills/grade2.json')

test('tallyFirstTries: one entry per skill, first try only, no skill reports nothing', () => {
  assert.deepEqual(tallyFirstTries([
    { skill: 'gram.nouns', firstTry: true }, { skill: 'gram.verbs', firstTry: false }, { skill: 'gram.nouns', firstTry: false },
    { skill: null, firstTry: true }, { firstTry: true }, null, { skill: '', firstTry: true }, { skill: 'gram.nouns', firstTry: 'yes' },
  ]), [{ skill: 'gram.nouns', correct: 1, attempts: 3 }, { skill: 'gram.verbs', correct: 0, attempts: 1 }])
  assert.deepEqual(tallyFirstTries(undefined), [])
})

test('skill_practice: summary bySkill -> results', () => {
  assert.deepEqual(skillPracticeResults({ bySkill: { 'pv.read': { total: 6, firstTry: 5, misses: 1 }, 'pv.compare': { total: 4, firstTry: 4, misses: 0 }, 'x.y': { total: 0, firstTry: 0 } } }),
    [{ skill: 'pv.read', correct: 5, attempts: 6 }, { skill: 'pv.compare', correct: 4, attempts: 4 }])
  assert.deepEqual(skillPracticeResults(null), [])
  // A real session: one miss that comes back counts once, wrong first time.
  const session = createSkillSession(buildSkillSet(content('math-practice/lesson_20.json'), 3))
  let missed = false
  while (!session.done) {
    const item = session.current
    session.answer(!missed ? '__wrong__' : item.answer)
    missed = true
  }
  const results = skillPracticeResults(session.summary())
  assert.equal(results.reduce((n, r) => n + r.attempts, 0), session.total)
  assert.equal(results.reduce((n, r) => n + r.correct, 0), session.total - 1)
  assert.equal(sanitizeResults(expandResults(map, results)).length, results.length, 'generator ids are map ids')
})

test('word_work: per-word skill wins over the activity skill', () => {
  const lesson = content('word-work-2/lesson_02.json')
  const spell = lesson.activities[0]
  assert.equal(wordWorkSkillFor(spell, 'rain'), 'spell.pattern')
  assert.equal(wordWorkSkillFor(spell, 'because'), 'spell.hfw')
  assert.equal(wordWorkSkillFor(lesson.activities[1], 'paint: Dad will paint the fence white.'), 'vocab.context')
  assert.equal(wordWorkSkillFor({}, 'x'), null)
  const t = createTracker()
  const rec = (key, activity, word, correct) => t.record(key, { kind: activity.kind, word, correct, skill: wordWorkSkillFor(activity, word) })
  rec('0:spell:rain', spell, 'rain', false); rec('0:spell:rain', spell, 'rain', true)
  rec('0:spell:wait', spell, 'wait', true)
  rec('0:spell:because', spell, 'because', true)
  rec('1:context:a', lesson.activities[1], 'a', true)
  t.record('2:match:z', { kind: 'match', word: 'z', correct: true })
  assert.deepEqual(wordWorkSkillResults(t.summary()), [
    { skill: 'spell.pattern', correct: 1, attempts: 2 }, { skill: 'spell.hfw', correct: 1, attempts: 1 }, { skill: 'vocab.context', correct: 1, attempts: 1 },
  ])
  assert.deepEqual(wordWorkSkillResults({}), [])
})

test('quiz_game: grammar questions report per skill, Spanish questions report nothing', () => {
  const grammar = content('grammar-2/lesson_18.json').questions
  const answers = grammar.map((q, i) => ({ skill: q.skill ?? null, firstTry: i !== 0 }))
  const results = quizSkillResults(answers)
  assert.equal(results.reduce((n, r) => n + r.attempts, 0), grammar.length)
  assert.equal(results.reduce((n, r) => n + r.correct, 0), grammar.length - 1)
  assert.equal(sanitizeResults(expandResults(map, results)).length, results.length)
  const spanish = content('spanish-kids-1/lesson_01.json').questions
  assert.deepEqual(quizSkillResults(spanish.map(q => ({ skill: q.skill ?? null, firstTry: true }))), [])
})

test('kid visual lessons: first answer on quiz and number steps with a skill', () => {
  const steps = [
    { type: 'text' }, { type: 'quiz', skill: 'money.earn' }, { type: 'number', skill: 'money.earn' }, { type: 'quiz' },
    { type: 'widget', skill: 'money.earn' }, { type: 'quiz', skill: 'sci.matter.heat-cool' }, { type: 'quiz', skill: 'money.earn' },
  ]
  assert.deepEqual(kidLessonSkillResults(steps, { 1: true, 2: false, 3: true, 4: true, 5: true, 9: true }), [
    { skill: 'money.earn', correct: 1, attempts: 2 }, { skill: 'sci.matter.heat-cool', correct: 1, attempts: 1 },
  ], 'step 6 was never answered (resumed past it); unknown steps and steps without a skill are skipped')
  // Content ids reach canonical map ids through aliases.
  assert.deepEqual(sanitizeResults(expandResults(map, kidLessonSkillResults(steps, { 1: true, 5: false }))), [
    { skill: 'fin.earn', correct: 1, attempts: 1 }, { skill: 'sci.matter.heat_cool', correct: 0, attempts: 1 },
  ])
  // A whole science lesson answered right first time.
  const lesson = content('science-2/lesson_05.json')
  const all = Object.fromEntries(lesson.steps.map((s, i) => [i, true]).filter(([i]) => ['quiz', 'number'].includes(lesson.steps[i].type)))
  assert.deepEqual(sanitizeResults(expandResults(map, kidLessonSkillResults(lesson.steps, all))).map(r => r.skill),
    ['sci.earth.resources', 'sci.matter.combine', 'sci.matter.properties'])
})
