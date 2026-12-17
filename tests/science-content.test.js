import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { goalSupported, isGated, validateWidget, checkGoal } from '../src/components/visual/widgets/kids/goals.js'
import * as sb from '../src/components/visual/widgets/kids/science/sortBins.js'
import * as fc from '../src/components/visual/widgets/kids/science/foodChain.js'
import * as lc from '../src/components/visual/widgets/kids/science/lifeCycle.js'
import * as wc from '../src/components/visual/widgets/kids/science/weatherChart.js'
import * as ld from '../src/components/visual/widgets/kids/science/labelDiagram.js'
import * as cm from '../src/components/visual/widgets/kids/science/changeMatter.js'
import { DIAGRAMS } from '../src/components/visual/widgets/kids/science/diagrams.js'
import { lessonSteps, validActivity } from '../src/components/visual/activity.js'

// Science (science-2): twenty kid-theme lessons in four units of five. Every
// lesson must load, use only registered widgets with valid props and goals a
// child can actually reach, carry tap-to-hear text, and end with a hands-on
// activity for a parent.
const dir = new URL('../public/content/science-2/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') })).map(l => ({ ...l, lesson: JSON.parse(l.raw) }))
const widgetsIndex = readFileSync(new URL('../src/components/visual/widgets/index.js', import.meta.url), 'utf8')
const scienceIndex = readFileSync(new URL('../src/components/visual/widgets/kids/science/index.js', import.meta.url), 'utf8')
const scienceIds = new Set([...scienceIndex.matchAll(/^\s+'([a-z][a-z0-9-]*)':\s*[A-Z]\w*,/gm)].map(m => m[1]))
const seed = readFileSync(new URL('../scripts/seed_science.sql', import.meta.url), 'utf8')
const STEP_TYPES = new Set(['text', 'image', 'quiz', 'number', 'widget'])
const UNITS = ['Matter', 'Force, Motion and Sound', 'Earth and Space', 'Living Things']
const UNIT_PREFIX = ['sci.matter.', 'sci.force.', 'sci.earth.', 'sci.life.']
const SKILLS = new Set([
  'sci.matter.properties', 'sci.matter.states', 'sci.matter.heat-cool', 'sci.matter.shape-change', 'sci.matter.combine',
  'sci.force.push-pull', 'sci.force.strength', 'sci.force.motion', 'sci.force.sound', 'sci.force.pitch-volume',
  'sci.earth.sun', 'sci.earth.moon-stars', 'sci.earth.rocks', 'sci.earth.water-land', 'sci.earth.weather', 'sci.earth.resources',
  'sci.life.needs', 'sci.life.seasons', 'sci.life.food-chains', 'sci.life.plant-parts', 'sci.life.animal-parts', 'sci.life.life-cycles',
])
const EM_DASH = '\u2014'

test('twenty lessons, numbered in order, each listed in the seed', () => {
  assert.equal(files.length, 20)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  const urls = [...seed.matchAll(/'\/content\/science-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls, files)
  assert.match(seed, /VALUES \('science-2', 'Science',/)
  assert.match(seed, /'kids'/)
  assert.match(seed, /ON CONFLICT/)
  for (const { file, lesson } of lessons) assert.ok(seed.includes(`'${lesson.title.replace(/'/g, "''")}', '/content/science-2/${file}'`), `${file} title in seed`)
})

test('every lesson is a kid visual lesson of 9 to 13 steps in its unit', () => {
  lessons.forEach(({ file, lesson }, i) => {
    const unit = Math.floor(i / 5)
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.ok(lesson.title, file)
    assert.equal(lesson.unit, UNITS[unit], file)
    assert.ok(lesson.steps.length >= 9 && lesson.steps.length <= 13, `${file} has ${lesson.steps.length} steps`)
    assert.ok(Array.isArray(lesson.skills) && lesson.skills.length > 0, `${file} skills`)
    for (const s of lesson.skills) assert.ok(SKILLS.has(s), `${file}: unknown skill ${s}`)
    assert.ok(lesson.skills[0].startsWith(UNIT_PREFIX[unit]), `${file}: first skill belongs to its unit`)
    assert.ok(lesson.steps.some(s => s.type === 'widget'), `${file} needs a widget step`)
    const quizzes = lesson.steps.filter(s => s.type === 'quiz').length
    assert.ok(quizzes >= 3 && quizzes <= 5, `${file} has ${quizzes} quiz questions`)
    for (const step of lesson.steps) {
      assert.ok(STEP_TYPES.has(step.type), `${file}: unknown step type ${step.type}`)
      assert.ok(typeof step.say === 'string' && step.say.length > 3, `${file}: every step can be heard`)
      assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(step.say), `${file}: say text has no emoji: ${step.say}`)
    }
  })
})

test('every widget is a registered science widget with valid props and a supported goal', () => {
  assert.match(widgetsIndex, /^import \{ SCIENCE_WIDGETS \} from '\.\/kids\/science'$/m)
  assert.match(widgetsIndex, /^\s+\.\.\.SCIENCE_WIDGETS,$/m)
  assert.deepEqual([...scienceIds].sort(), ['change-matter', 'food-chain', 'label-diagram', 'life-cycle', 'sort-bins', 'weather-chart'])
  const used = new Set()
  for (const { file, lesson } of lessons) {
    lesson.steps.filter(s => s.type === 'widget').forEach((step, i) => {
      const where = `${file} widget ${i + 1} (${step.widget})`
      used.add(step.widget)
      assert.ok(scienceIds.has(step.widget), `${where}: not registered`)
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      assert.ok(step.goal, `${where}: science widgets always have a goal`)
      assert.ok(goalSupported(step.widget, step.goal), `${where}: goal ${step.goal.type} not supported`)
      assert.ok(isGated(step))
      assert.ok(step.goal.hint, `${where}: a goal needs a hint for the locked Next button`)
    })
  }
  assert.deepEqual([...used].sort(), [...scienceIds].sort(), 'every science widget is used somewhere')
  const diagrams = new Set(lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.widget === 'label-diagram').map(s => s.props.diagram)))
  assert.deepEqual([...diagrams].sort(), Object.keys(DIAGRAMS).sort(), 'every diagram is used somewhere')
})

// Play each widget the way a child who gets everything right would, and
// check that the goal is met: no step can lock a child out.
function perfectRun(widget, props) {
  if (widget === 'sort-bins') {
    let s = sb.initSort(props)
    props.cards.forEach((c, i) => { s = sb.drop(sb.select(s, i), c.bin, props.cards) })
    return s
  }
  if (widget === 'food-chain') {
    let s = fc.initChain(props)
    props.chain.forEach((_, i) => { s = fc.placeLink(s, i, props.chain) })
    let next
    while ((next = fc.nextToLabel(s, props.chain, props.labelRoles ?? true)) !== null) s = fc.labelRole(s, next, props.chain[next].role, props.chain)
    return { ...s, n: props.chain.length, toLabel: props.labelRoles === false ? [] : fc.needsLabel(props.chain) }
  }
  if (widget === 'life-cycle') {
    let s = lc.initCycle(props)
    props.stages.forEach((_, i) => { s = lc.placeStage(s, i, props.stages) })
    return { ...s, n: props.stages.length }
  }
  if (widget === 'label-diagram') {
    let s = ld.initLabels()
    for (const spot of ld.spotsInPlay(props)) {
      s = ld.tapSpot(s, spot.id, props)
      if ((props.mode ?? 'label') === 'label') s = ld.chooseLabel(s, spot.label, props)
    }
    return { ...s, n: ld.spotsInPlay(props).length }
  }
  if (widget === 'change-matter') {
    let s = cm.initChange()
    for (const a of cm.actionsFor(props)) {
      s = cm.doAction(s, a, props)
      let q
      while ((q = cm.nextQuestion(s, props))) s = cm.answer(s, q === 'same' ? cm.OBJECTS[props.object].actions[a].same : cm.OBJECTS[props.object].actions[a].back, props)
    }
    return { ...s, allDone: cm.allDone(s, props), doneCount: cm.actionsFor(props).length }
  }
  return null
}

test('widget goals can be reached', () => {
  for (const { file, lesson } of lessons) {
    for (const step of lesson.steps.filter(s => s.type === 'widget')) {
      const where = `${file} ${step.widget} ${step.goal.type}`
      if (step.widget === 'weather-chart') {
        const { days, mode = 'tally' } = step.props
        let s = wc.initWeather(step.props)
        if (step.goal.type === 'tallied') {
          assert.equal(mode, 'tally', where)
          days.forEach((_, i) => { s = wc.tapDay(s, i, mode) })
        } else if (step.goal.type === 'picked') s = wc.tapDay(s, days.findIndex(d => d.day === step.goal.day), mode)
        else s = wc.tapDay(s, step.goal.type === 'warmest' ? wc.warmest(days) : wc.coldest(days), mode)
        assert.ok(checkGoal(step.widget, step.goal, { ...s, days }), where)
        continue
      }
      assert.ok(checkGoal(step.widget, step.goal, perfectRun(step.widget, step.props)), where)
      assert.equal(checkGoal(step.widget, step.goal, perfectRun(step.widget, step.props) && {}), false, `${where}: an empty state must not pass`)
    }
  }
})

test('weather questions match the chart they follow', () => {
  for (const { file, lesson } of lessons) {
    const chart = lesson.steps.find(s => s.widget === 'weather-chart')
    if (!chart) continue
    const days = chart.props.days
    for (const q of lesson.steps.filter(s => s.type === 'quiz')) {
      const many = q.question.match(/How many (\w+) days/)
      if (many) assert.equal(q.choices[q.answer], String(days.filter(d => d.weather === many[1]).length), `${file}: ${q.question}`)
      if (/warmest/.test(q.question)) assert.ok(q.choices[q.answer].startsWith(days[wc.warmest(days)].day), `${file}: ${q.question}`)
    }
  }
})

test('questions: answers in range, choices distinct, a known skill on each', () => {
  for (const { file, lesson } of lessons) {
    for (const step of lesson.steps.filter(s => s.type === 'quiz')) {
      assert.ok(Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.length <= 4, `${file}: ${step.question}`)
      assert.equal(new Set(step.choices).size, step.choices.length, `${file}: repeated choice`)
      assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length, `${file}: ${step.question}`)
      assert.ok(SKILLS.has(step.skill), `${file}: ${step.question} skill ${step.skill}`)
      assert.ok(lesson.skills.includes(step.skill), `${file}: ${step.skill} missing from the lesson's skills`)
      assert.ok(step.explain, `${file}: ${step.question} explain`)
    }
  }
})

test('multiple choice answers do not always sit in the same place', () => {
  const spots = lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.type === 'quiz').map(s => s.answer))
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 10, `answer position ${i}`)
})

test('every lesson ends with a Try it at home activity', () => {
  for (const { file, lesson } of lessons) {
    const a = lesson.activity
    assert.ok(validActivity(a), `${file} activity`)
    assert.ok(a.materials.length >= 1 && a.materials.every(m => typeof m === 'string' && m), `${file} materials`)
    assert.ok(a.steps.length >= 2 && a.steps.every(s => typeof s === 'string' && s), `${file} activity steps`)
    assert.ok(typeof a.talk === 'string' && a.talk.endsWith('?'), `${file} talk question`)
    assert.ok(a.safety === undefined || (typeof a.safety === 'string' && a.safety), `${file} safety`)
    const steps = lessonSteps(lesson)
    assert.equal(steps.length, lesson.steps.length + 1, `${file}: the player adds the activity card`)
    assert.equal(steps.at(-1).type, 'activity')
    assert.equal(isGated(steps.at(-1)), false, 'the activity card never locks Next')
  }
  assert.equal(lessonSteps({ steps: [{ type: 'text' }], activity: lessons[0].lesson.activity }).length, 1, 'adult lessons are left alone')
  assert.equal(lessonSteps({ theme: 'kid', steps: [{ type: 'text' }], activity: { title: 'x' } }).length, 1, 'a broken activity is skipped')
})

test('no em dash in the lessons, the science widgets, the docs or the seed', () => {
  const sciDir = new URL('../src/components/visual/widgets/kids/science/', import.meta.url)
  const texts = [
    ...lessons.map(l => [l.file, l.raw]),
    ...readdirSync(sciDir).map(f => [f, readFileSync(new URL(f, sciDir), 'utf8')]),
    ...['../src/components/visual/activity.js', '../src/components/visual/ActivityCard.jsx', '../docs/KID_WIDGETS.md', '../scripts/seed_science.sql', './science-widgets.test.js']
      .map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]),
  ]
  for (const [name, text] of texts) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})
