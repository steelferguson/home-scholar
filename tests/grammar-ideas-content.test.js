import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { isGated, validateWidget, checkGoal } from '../src/components/visual/widgets/kids/goals.js'
import { initSort, select, drop } from '../src/components/visual/widgets/kids/science/sortBins.js'
import { GRAMMAR_SKILLS } from '../src/lib/grammar.js'

// Grammar Ideas (grammar-ideas): one short kid concept lesson per grammar
// skill, so the path's Learn list has a concept source for every gram.* skill.
// Every lesson must load, teach before it asks, tag its questions with its
// skill, use only sort-bins (a perfect run must unlock it), be heard, and be
// in the seed.
const dir = new URL('../public/content/grammar-ideas/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') })).map(l => ({ ...l, json: JSON.parse(l.raw) }))
const seed = readFileSync(new URL('../scripts/seed_grammar_writing_2.sql', import.meta.url), 'utf8')
const map = JSON.parse(readFileSync(new URL('../public/content/skills/grade2.json', import.meta.url), 'utf8'))
const STEP_TYPES = new Set(['text', 'quiz', 'widget'])

test('one lesson per grammar skill, in path order, each in the seed with its title', () => {
  const order = map.units.filter(u => u.subject === 'grammar').flatMap(u => u.skills)
  assert.deepEqual([...order].sort(), [...GRAMMAR_SKILLS].sort())
  assert.equal(files.length, order.length)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  assert.deepEqual(lessons.map(l => l.json.skills[0]), order)
  const rows = [...seed.matchAll(/\((\d+), '((?:[^']|'')+)', '\/content\/grammar-ideas\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(m => m[3]), files)
  rows.forEach((m, i) => assert.equal(m[2].replace(/''/g, "'"), lessons[i].json.title))
  assert.match(seed, /\('grammar-ideas', 'Grammar Ideas', .*, 17, 'kids', \d+\)/)
})

test('every lesson: a kid visual lesson of 6 to 8 steps, teaches first, 2 to 3 questions on its own skill', () => {
  for (const { file, raw, json } of lessons) {
    assert.equal(json.type, 'visual'); assert.equal(json.theme, 'kid'); assert.equal(json.schema_version, 1)
    assert.ok(json.steps.length >= 6 && json.steps.length <= 8, `${file}: ${json.steps.length} steps`)
    assert.equal(json.steps[0].type, 'text', `${file} teaches before it asks`)
    assert.ok(!raw.includes('\u2014'), `${file}: no em dash`)
    assert.equal(json.skills.length, 1)
    const quizzes = json.steps.filter(s => s.type === 'quiz')
    assert.ok(quizzes.length >= 2 && quizzes.length <= 3, file)
    for (const step of json.steps) {
      assert.ok(STEP_TYPES.has(step.type), `${file}: ${step.type}`)
      assert.ok(typeof step.say === 'string' && step.say.length > 3 && !/[*#_]/.test(step.say), `${file}: say`)
    }
    for (const q of quizzes) {
      assert.equal(q.skill, json.skills[0], `${file}: ${q.question}`)
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length, `${file}: ${q.question}`)
      assert.equal(new Set(q.choices).size, q.choices.length, `${file}: duplicate choices`)
      assert.ok(q.explain, `${file}: explain`)
      for (const c of q.choices) assert.ok(q.say.includes(c), `${file}: say reads ${c}`)
    }
  }
  const answers = lessons.flatMap(l => l.json.steps.filter(s => s.type === 'quiz').map(s => s.answer))
  assert.ok(answers.filter(a => a === 0).length < answers.length * 0.6, 'the right choice moves around')
})

test('widgets: valid sort-bins with a goal, and a perfect run sorts every card and unlocks Next', () => {
  for (const { file, json } of lessons) {
    for (const step of json.steps.filter(s => s.type === 'widget')) {
      assert.equal(step.widget, 'sort-bins', file)
      assert.deepEqual(validateWidget(step.widget, step.props), [], file)
      assert.ok(isGated(step), `${file}: the goal is known`)
      let state = initSort(step.props)
      step.props.cards.forEach((card, i) => { state = drop(select(state, i), card.bin, step.props.cards) })
      assert.ok(checkGoal(step.widget, step.goal, state), `${file}: perfect run`)
    }
  }
})
