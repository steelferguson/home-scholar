import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { goalSupported, isGated, validateWidget } from '../src/components/visual/widgets/kids/goals.js'
import { STRAND_LOGIC } from '../src/components/visual/widgets/kids/strands/logic.js'

// Math Ideas lessons 18 on: the rest of second grade math with the strand
// widgets (docs/KID_WIDGETS.md, More math).
const dir = new URL('../public/content/math-ideas/', import.meta.url)
const files = readdirSync(dir).filter(f => /^lesson_\d+\.json$/.test(f) && Number(f.match(/\d+/)[0]) >= 18).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8'), lesson: JSON.parse(readFileSync(new URL(file, dir), 'utf8')) }))
const seed = readFileSync(new URL('../scripts/seed_math_ideas_2.sql', import.meta.url), 'utf8')
const SKILLS = new Set(['pv.read', 'pv.compare', 'pv.order', 'pv.more_less', 'pv.number_line', 'alg.even_odd', 'time.read', 'money.count',
  'meas.length', 'meas.area', 'geo.shapes', 'geo.solids', 'geo.compose', 'frac.name', 'frac.equal_parts', 'data.graph', 'wp.add_sub', 'wp.two_step'])
const EM_DASH = '\u2014'

test('lessons 18 on are numbered in order and the second seed lists each with its title', () => {
  assert.ok(files.length >= 34, `${files.length} lessons`)
  files.forEach((f, i) => assert.equal(f, `lesson_${i + 18}.json`))
  const rows = [...seed.matchAll(/\((\d+), '((?:[^']|'')+)', '\/content\/math-ideas\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(r => r[3]), files)
  rows.forEach((r, i) => {
    assert.equal(Number(r[1]), i + 18)
    assert.equal(r[2].replace(/''/g, "'"), lessons[i].lesson.title)
  })
  assert.match(seed, new RegExp(`GREATEST\\(public\\.courses\\.lesson_count, EXCLUDED\\.lesson_count\\)`))
  assert.match(seed, new RegExp(`'English', 'English', ${files.length + 17}, 'kids'`))
})

test('each lesson: kid theme, 9 to 13 steps, known skills, something to do and something to answer', () => {
  for (const { file, lesson } of lessons) {
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.ok(lesson.steps.length >= 9 && lesson.steps.length <= 13, `${file}: ${lesson.steps.length} steps`)
    assert.ok(lesson.skills.length && lesson.skills.every(s => SKILLS.has(s)), `${file} skills ${lesson.skills}`)
    assert.ok(lesson.steps.some(s => s.type === 'widget' && s.goal), `${file}: needs a widget with a goal`)
    assert.ok(lesson.steps.filter(s => s.type === 'quiz' || s.type === 'number' || s.goal?.type === 'answered').length >= 3, `${file}: needs questions`)
    for (const step of lesson.steps) {
      assert.ok(typeof step.say === 'string' && step.say.length > 3, `${file}: every step can be heard`)
      assert.ok(!/[*#]/.test(step.say), `${file}: say has markdown: ${step.say}`)
      if (step.type === 'quiz' || step.type === 'number') {
        assert.ok(SKILLS.has(step.skill), `${file}: ${step.question} skill ${step.skill}`)
        assert.ok(lesson.skills.includes(step.skill), `${file}: ${step.skill} not in the lesson skills`)
        assert.ok(step.explain, `${file}: ${step.question} needs an explanation`)
      }
      if (step.type === 'number') assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer <= 99, `${file}: ${step.question}`)
    }
  }
})

test('strand widgets: valid props, supported goals a child can reach, a hint on each', () => {
  for (const { file, lesson } of lessons) {
    lesson.steps.filter(s => s.type === 'widget').forEach((step, i) => {
      const where = `${file} widget ${i + 1} (${step.widget})`
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      if (!step.goal) return
      assert.ok(goalSupported(step.widget, step.goal), `${where}: goal ${step.goal.type}`)
      assert.ok(isGated(step), where)
      assert.ok(step.goal.hint, `${where}: goal hint`)
      const logic = STRAND_LOGIC[step.widget]
      if (logic) assert.ok(logic.goalReachable(step.goal, step.props || {}), `${where}: goal ${JSON.stringify(step.goal)} cannot be reached`)
    })
  }
})

test('every strand widget is used, and every second grade strand has lessons', () => {
  const used = new Set(lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.type === 'widget').map(s => s.widget)))
  for (const id of Object.keys(STRAND_LOGIC)) assert.ok(used.has(id), `${id} is never used`)
  const skills = new Set(lessons.flatMap(({ lesson }) => lesson.skills))
  for (const s of SKILLS) assert.ok(skills.has(s), `no lesson for ${s}`)
})

test('graph questions that ask "How many X?" match the graph', () => {
  for (const { file, lesson } of lessons) {
    for (const step of lesson.steps.filter(s => s.widget === 'graph-builder' && s.props.questions)) {
      for (const q of step.props.questions) {
        const m = q.question.match(/^How many (\w+)\?$/i)
        if (!m) continue
        const cat = step.props.categories.find(c => c.label.toLowerCase() === m[1].toLowerCase())
        if (!cat) continue
        const value = step.props.story ? step.props.story.filter(s => s === cat.label).length : cat.start
        assert.equal(Number(q.choices[q.answer]), value, `${file}: ${q.question}`)
      }
    }
  }
})

test('quiz answers move around and choices are not repeated', () => {
  const spots = lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.type === 'quiz').map(s => s.answer))
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 8, `answer position ${i}`)
  for (const { file, lesson } of lessons) {
    for (const s of lesson.steps.filter(x => x.type === 'quiz')) assert.equal(new Set(s.choices).size, s.choices.length, `${file}: ${s.question}`)
  }
})

test('no em dash in the new lessons, the strand widgets, the docs or the seed', () => {
  const strands = new URL('../src/components/visual/widgets/kids/strands/', import.meta.url)
  const texts = [
    ...lessons.map(l => [l.file, l.raw]),
    ...readdirSync(strands).map(f => [f, readFileSync(new URL(f, strands), 'utf8')]),
    ['seed_math_ideas_2.sql', seed],
    ['KID_WIDGETS.md', readFileSync(new URL('../docs/KID_WIDGETS.md', import.meta.url), 'utf8')],
    ['strand-widgets.test.js', readFileSync(new URL('./strand-widgets.test.js', import.meta.url), 'utf8')],
  ]
  for (const [name, text] of texts) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})
