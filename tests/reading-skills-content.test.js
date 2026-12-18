import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { goalSupported, isGated, validateWidget, checkGoal } from '../src/components/visual/widgets/kids/goals.js'
import * as pf from '../src/components/visual/widgets/kids/reading/proofFinder.js'
import * as ck from '../src/components/visual/widgets/kids/reading/clueAndKnow.js'
import * as ld from '../src/components/visual/widgets/kids/science/labelDiagram.js'
import { indexes } from '../src/components/visual/widgets/kids/reading/text.js'

// Reading Detective (reading-skills): short kid lessons that teach the
// comprehension moves the reading-2 passages practice. These are reading
// lessons, so nothing reads aloud (no "say" anywhere, and only widgets that
// never speak), every lesson shows a worked example before practice, and
// every widget goal can be reached by a child who gets it right.
const dir = new URL('../public/content/reading-skills/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') })).map(l => ({ ...l, lesson: JSON.parse(l.raw) }))
const map = JSON.parse(readFileSync(new URL('../public/content/skills/grade2.json', import.meta.url), 'utf8'))
const mapIds = new Set(map.skills.map(s => s.id))
const seed = readFileSync(new URL('../scripts/seed_reading_skills.sql', import.meta.url), 'utf8')
const widgetsIndex = readFileSync(new URL('../src/components/visual/widgets/index.js', import.meta.url), 'utf8')
const goalsFile = readFileSync(new URL('../src/components/visual/widgets/kids/goals.js', import.meta.url), 'utf8')
const STEP_TYPES = new Set(['text', 'quiz', 'widget'])
const SILENT_WIDGETS = new Set(['proof-finder', 'clue-and-know', 'label-diagram'])
const SKILL_PREFIX = /^(comp|lit|info|craft|vocab)\./
const EM_DASH = '\u2014'

test('twelve or more lessons, numbered in order, each in the seed with its title', () => {
  assert.ok(files.length >= 12 && files.length <= 14, `${files.length} lessons`)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  const urls = [...seed.matchAll(/'\/content\/reading-skills\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls, files)
  assert.match(seed, /VALUES \('reading-skills', 'Reading Detective', .*, 'English', 'English', 13, 'kids', \d+\)/)
  assert.equal(Number(seed.match(/'English', 'English', (\d+), 'kids'/)[1]), files.length, 'lesson_count matches')
  assert.match(seed, /public\.is_planned_child\(p\.id\)/)
  assert.match(seed, /ON CONFLICT/)
  for (const { file, lesson } of lessons) assert.ok(seed.includes(`'${lesson.title.replace(/'/g, "''")}', '/content/reading-skills/${file}'`), `${file} title in seed`)
  assert.equal(new Set(lessons.map(l => l.lesson.title)).size, lessons.length, 'titles differ')
})

test('every lesson is a silent kid lesson: no say, only widgets that never speak', () => {
  for (const { file, lesson } of lessons) {
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.ok(lesson.steps.length >= 8 && lesson.steps.length <= 12, `${file} has ${lesson.steps.length} steps`)
    for (const step of lesson.steps) {
      assert.ok(STEP_TYPES.has(step.type), `${file}: step type ${step.type}`)
      assert.equal(step.say, undefined, `${file}: reading lessons never read aloud`)
      if (step.type === 'widget') assert.ok(SILENT_WIDGETS.has(step.widget), `${file}: ${step.widget} may speak`)
    }
  }
})

test('every lesson teaches, shows a worked example, then practices', () => {
  for (const { file, lesson } of lessons) {
    const firstPractice = lesson.steps.findIndex(s => s.type === 'quiz' || s.type === 'widget')
    assert.ok(firstPractice >= 1, `${file}: teaching comes first`)
    assert.ok(lesson.steps.slice(0, firstPractice + 1).some(s => /(^|\n)> /.test(s.md || '') && /detective/i.test(s.md || '')) ||
      lesson.steps.slice(0, firstPractice).some(s => /Watch a detective/.test(s.md || '')) ||
      lesson.steps.slice(0, firstPractice).some(s => s.type === 'text' && /(^|\n)> /.test(s.md || '')),
    `${file}: a worked example with a tiny text comes before practice`)
    const quizzes = lesson.steps.filter(s => s.type === 'quiz').length
    const widgets = lesson.steps.filter(s => s.type === 'widget').length
    assert.ok(quizzes >= 3 && quizzes <= 6, `${file}: ${quizzes} quiz questions`)
    assert.ok(widgets >= 1, `${file}: needs hands-on practice`)
    assert.equal(lesson.steps.at(-1).type, 'text', `${file}: ends with a recap`)
  }
})

test('quiz questions: answers in range, distinct choices, a map skill the lesson lists', () => {
  const used = new Set()
  for (const { file, lesson } of lessons) {
    for (const s of lesson.skills) assert.ok(mapIds.has(s) && SKILL_PREFIX.test(s), `${file}: skill ${s}`)
    for (const step of lesson.steps.filter(s => s.type === 'quiz')) {
      const where = `${file}: ${step.question}`
      assert.ok(Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.length <= 4, where)
      assert.equal(new Set(step.choices).size, step.choices.length, `${where} repeats a choice`)
      assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length, where)
      assert.ok(mapIds.has(step.skill) && SKILL_PREFIX.test(step.skill), `${where} skill ${step.skill}`)
      assert.ok(lesson.skills.includes(step.skill), `${where}: ${step.skill} not in the lesson's skills`)
      assert.ok(step.explain, `${where} explain`)
      used.add(step.skill)
    }
  }
  for (const skill of ['comp.evidence', 'comp.inference', 'comp.predict', 'lit.setting', 'craft.point_of_view', 'info.text_features', 'info.central_idea', 'vocab.context'])
    assert.ok(used.has(skill), `some quiz practices ${skill}`)
})

test('right answers move around', () => {
  const spots = lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.type === 'quiz').map(s => s.answer))
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 8, `answer position ${i}: ${spots.filter(a => a === i).length}`)
  assert.ok(spots.filter(a => a === 0).length <= spots.length * 0.5)
  assert.ok(spots.filter(a => a === 1).length <= spots.length * 0.5)
})

test('the reading widgets are registered and used', () => {
  assert.match(widgetsIndex, /^import \{ READING_WIDGETS \} from '\.\/kids\/reading'$/m)
  assert.match(widgetsIndex, /^\s+\.\.\.READING_WIDGETS,$/m)
  assert.match(goalsFile, /^\s+\.\.\.READING_LOGIC,$/m)
  const used = new Set(lessons.flatMap(({ lesson }) => lesson.steps.filter(s => s.type === 'widget').map(s => `${s.widget}/${s.props.mode || ''}`)))
  for (const kind of ['proof-finder/', 'proof-finder/sort', 'clue-and-know/']) assert.ok(used.has(kind), kind)
})

// Play each widget the way a child who gets everything right would.
function perfectRun(widget, props) {
  if (widget === 'proof-finder') {
    let s = pf.initProof(props)
    for (const item of pf.itemsFor(props)) {
      s = props.mode === 'sort' ? pf.sortStatement(s, item.inText ? 'in' : 'out', props) : pf.tapSentence(s, indexes(item.proof)[0], props)
    }
    return s
  }
  if (widget === 'clue-and-know') {
    let s = ck.initClues(props)
    for (const p of props.puzzles) {
      s = ck.tapClue(s, indexes(p.clue)[0], props)
      if (p.know) s = ck.pickKnow(s, p.know.answer, props)
      s = ck.pickSo(s, p.so.answer, props)
    }
    return s
  }
  if (widget === 'label-diagram') {
    let s = ld.initLabels()
    for (const spot of ld.spotsInPlay(props)) {
      s = ld.tapSpot(s, spot.id, props)
      if ((props.mode ?? 'label') === 'label') s = ld.chooseLabel(s, spot.label, props)
    }
    return { ...s, n: ld.spotsInPlay(props).length }
  }
  return null
}

// A child who taps every wrong thing first still gets through.
function stubbornRun(widget, props) {
  if (widget === 'proof-finder') {
    let s = pf.initProof(props)
    for (const item of pf.itemsFor(props)) {
      if (props.mode === 'sort') {
        s = pf.sortStatement(s, item.inText ? 'out' : 'in', props)
        s = pf.sortStatement(s, item.inText ? 'in' : 'out', props)
      } else {
        for (let i = 0; i < props.sentences.length && !indexes(item.proof).includes(i); i++) s = pf.tapSentence(s, i, props)
        assert.ok(pf.revealing(s) || s.misses < 2)
        s = pf.tapSentence(s, indexes(item.proof)[0], props)
      }
    }
    return s
  }
  if (widget === 'clue-and-know') {
    let s = ck.initClues(props)
    for (const p of props.puzzles) {
      for (let i = 0; i < props.sentences.length; i++) if (!indexes(p.clue).includes(i)) s = ck.tapClue(s, i, props)
      s = ck.tapClue(s, indexes(p.clue)[0], props)
      if (p.know) { p.know.choices.forEach((_, c) => { if (c !== p.know.answer) s = ck.pickKnow(s, c, props) }); s = ck.pickKnow(s, p.know.answer, props) }
      p.so.choices.forEach((_, c) => { if (c !== p.so.answer) s = ck.pickSo(s, c, props) })
      s = ck.pickSo(s, p.so.answer, props)
    }
    return s
  }
  return perfectRun(widget, props)
}

test('every widget has valid props and a hinted goal a child can always reach', () => {
  for (const { file, lesson } of lessons) {
    lesson.steps.filter(s => s.type === 'widget').forEach((step, i) => {
      const where = `${file} widget ${i + 1} (${step.widget})`
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      assert.ok(goalSupported(step.widget, step.goal), `${where}: goal`)
      assert.ok(isGated(step))
      assert.ok(step.goal.hint, `${where}: hint`)
      // The hint is spoken when a locked Next is tapped: it must not read the text for him.
      for (const sentence of step.props.sentences || []) assert.ok(!step.goal.hint.includes(sentence), `${where}: the hint quotes the text`)
      assert.ok(checkGoal(step.widget, step.goal, perfectRun(step.widget, step.props)), `${where}: perfect run`)
      assert.ok(checkGoal(step.widget, step.goal, stubbornRun(step.widget, step.props)), `${where}: every wrong answer first`)
      assert.equal(checkGoal(step.widget, step.goal, {}), false, `${where}: an empty state must not pass`)
    })
  }
})

test('sort widgets always include a plausible made-up statement', () => {
  for (const { file, lesson } of lessons) for (const step of lesson.steps.filter(s => s.widget === 'proof-finder' && s.props.mode === 'sort')) {
    assert.ok(step.props.statements.filter(s => !s.inText).length >= 2, `${file}: made-up statements`)
    assert.ok(step.props.statements.filter(s => !s.inText).every(s => s.why), `${file}: each made-up statement says why`)
  }
})

test('no em dash in the lessons, the reading widgets or the seed', () => {
  const widgetDir = new URL('../src/components/visual/widgets/kids/reading/', import.meta.url)
  const texts = [
    ...lessons.map(l => [l.file, l.raw]),
    ...readdirSync(widgetDir).map(f => [f, readFileSync(new URL(f, widgetDir), 'utf8')]),
    ['seed', seed],
  ]
  for (const [name, text] of texts) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})
