import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { goalSupported, isGated, validateWidget } from '../src/components/visual/widgets/kids/goals.js'
import { initBaseTen, value as blockValue } from '../src/components/visual/widgets/kids/baseTen.js'

// Math Ideas: kid-theme concept lessons. Every lesson must load, use only
// registered widgets with valid props and goals a child can reach, and keep
// answers in range for the kid keypad (two digits).
const dir = new URL('../public/content/math-ideas/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') }))
// Widgets registered in widgets/index.js, plus registries spread into it from kids/<strand>/index.js.
const kidsDir = new URL('../src/components/visual/widgets/kids/', import.meta.url)
const registry = [new URL('../src/components/visual/widgets/index.js', import.meta.url),
  ...readdirSync(kidsDir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => new URL(`${d.name}/index.js`, kidsDir))]
  .filter(u => existsSync(u)).map(u => readFileSync(u, 'utf8')).join('\n')
const registered = new Set([...registry.matchAll(/^\s+'?([a-z][a-z0-9-]*)'?:\s*[A-Z]\w*,/gm)].map(m => m[1]))
const scriptsDir = new URL('../scripts/', import.meta.url)
const seed = readdirSync(scriptsDir).filter(f => /^seed_math_ideas.*\.sql$/.test(f)).sort()
  .map(f => readFileSync(new URL(f, scriptsDir), 'utf8')).join('\n')
const STEP_TYPES = new Set(['text', 'image', 'math', 'quiz', 'number', 'widget', 'video'])
const SKILL = /^[a-z0-9]+(\.[a-z0-9_-]+)+$/ // practice generator ids use _ (pv.more_less)
const EM_DASH = '\u2014'

test('at least seventeen lessons, numbered in order, each listed in a seed', () => {
  assert.ok(files.length >= 17)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  const urls = [...seed.matchAll(/'\/content\/math-ideas\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls, files)
})

test('every lesson parses as a kid visual lesson of 8 to 14 steps', () => {
  for (const { file, raw } of lessons) {
    const lesson = JSON.parse(raw)
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.ok(lesson.title, file)
    assert.ok(lesson.steps.length >= 8 && lesson.steps.length <= 14, `${file} has ${lesson.steps.length} steps`)
    assert.ok(Array.isArray(lesson.skills) && lesson.skills.every(s => SKILL.test(s)), `${file} skills`)
    assert.ok(lesson.steps.some(s => s.type === 'widget'), `${file} needs a widget step`)
    assert.ok(lesson.steps.some(s => s.type === 'quiz' || s.type === 'number'), `${file} needs a question`)
    for (const step of lesson.steps) assert.ok(STEP_TYPES.has(step.type), `${file}: unknown step type ${step.type}`)
  }
})

test('every widget is registered, its props are valid, its goal is supported', () => {
  assert.ok(registered.has('ten-frame') && registered.has('counters') && registered.has('tokenizer-playground'), 'registry parse')
  for (const { file, raw } of lessons) {
    JSON.parse(raw).steps.filter(s => s.type === 'widget').forEach((step, i) => {
      const where = `${file} widget ${i + 1} (${step.widget})`
      assert.ok(registered.has(step.widget), `${where}: not registered`)
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      if (step.goal) {
        assert.ok(goalSupported(step.widget, step.goal), `${where}: goal ${step.goal.type} not supported`)
        assert.ok(isGated(step))
        assert.ok(step.goal.hint, `${where}: a goal needs a hint for the locked Next button`)
      }
    })
  }
})

test('widget goals can be reached', () => {
  for (const { file, raw } of lessons) {
    for (const step of JSON.parse(raw).steps.filter(s => s.type === 'widget' && s.goal)) {
      const p = step.props || {}, g = step.goal
      const where = `${file} ${step.widget} ${g.type}`
      if (step.widget === 'number-line' && g.type === 'land-on') {
        assert.ok(g.value >= (p.min ?? 0) && g.value <= (p.max ?? 20), where)
        if (p.mode === 'count-up') assert.equal(g.value, p.target, where)
        if (p.direction === 'back') assert.ok(g.value < p.start, where)
        else assert.ok(g.value > (p.start ?? 0), where)
      }
      if (step.widget === 'base-ten-blocks' && g.type === 'taken') {
        assert.ok(g.value <= blockValue(initBaseTen(p)), where)
        assert.equal(p.mode, 'subtract', where)
      }
      if (step.widget === 'base-ten-blocks' && g.type === 'regrouped') {
        const ones = (p.groups || [p.start]).reduce((n, x) => n + (x.ones || 0), 0)
        assert.ok(ones >= 10, `${where}: needs 10 or more ones to trade`)
      }
      if (step.widget === 'array-grid' && g.type === 'size') assert.ok(Math.max(g.rows, g.cols) <= (p.max ?? 10) && p.editable !== false, where)
      if (step.widget === 'array-grid' && g.type === 'total') {
        const max = p.max ?? 10
        assert.ok([...Array(max)].some((_, r) => g.value % (r + 1) === 0 && g.value / (r + 1) <= max), where)
      }
      if (step.widget === 'array-grid' && g.type === 'rotated') assert.notEqual(p.rotatable, false, where)
      if (step.widget === 'equal-groups' && g.type === 'groups') assert.ok(g.value <= (p.max ?? 6) && p.editable !== false, where)
      if (step.widget === 'ten-frame') assert.notEqual(p.add, 'none', where)
      if (step.widget === 'hundred-chart' && g.type === 'pattern') {
        assert.equal(g.step, p.step, where)
        assert.ok((g.to ?? 100) <= (p.to ?? 100), where)
      }
    }
  }
})

test('questions: answers in range, a skill on each, keypad answers fit two digits', () => {
  for (const { file, raw } of lessons) {
    for (const step of JSON.parse(raw).steps) {
      if (step.type === 'quiz') {
        assert.ok(Array.isArray(step.choices) && step.choices.length >= 2, `${file}: ${step.question}`)
        assert.equal(new Set(step.choices).size, step.choices.length, `${file}: repeated choice`)
        assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length, `${file}: ${step.question}`)
        assert.ok(SKILL.test(step.skill), `${file}: ${step.question} skill`)
      }
      if (step.type === 'number') {
        assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer <= 99, `${file}: ${step.question}`)
        assert.ok(SKILL.test(step.skill), `${file}: ${step.question} skill`)
      }
    }
  }
})

test('multiple choice answers do not always sit in the same place', () => {
  const spots = lessons.flatMap(({ raw }) => JSON.parse(raw).steps.filter(s => s.type === 'quiz').map(s => s.answer))
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 4, `answer position ${i}`)
})

test('no em dash in the lessons, the widgets, the kid player, the docs or the seed', () => {
  const kidDir = new URL('../src/components/visual/widgets/kids/', import.meta.url)
  const texts = [
    ...lessons.map(l => [l.file, l.raw]),
    ...readdirSync(kidDir, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name).map(f => [f, readFileSync(new URL(f, kidDir), 'utf8')]),
    ...['../src/components/visual/KidStep.jsx', '../src/components/visual/KidLessonPlayer.jsx', '../docs/KID_WIDGETS.md', '../scripts/seed_math_ideas.sql', './kid-widgets.test.js']
      .map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]),
  ]
  for (const [name, text] of texts) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})
