import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { goalSupported, isGated, validateWidget } from '../src/components/visual/widgets/kids/goals.js'
import { choices as worldChoices } from '../src/components/visual/widgets/kids/social/worldMap.js'
import { sortSetup } from '../src/components/visual/widgets/kids/social/goodsServices.js'
import { resolve as whoResolve } from '../src/components/visual/widgets/kids/social/whoDoesIt.js'
import { cardInfo } from '../src/components/visual/widgets/kids/social/symbols.js'

// Social Studies (social-2): 20 kid-theme lessons in four units of five.
// Every lesson must load, use only registered widgets with valid props and
// goals a child can reach, carry skill ids, end with a "Try it at home"
// step, and never use an em dash.
const dir = new URL('../public/content/social-2/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') })).map(l => ({ ...l, json: JSON.parse(l.raw) }))
const registryText = ['../src/components/visual/widgets/index.js', '../src/components/visual/widgets/kids/social/index.js']
  .map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
const registered = new Set([...registryText.matchAll(/^\s+'?([a-z][a-z0-9-]*)'?:\s*[A-Z]\w*,/gm)].map(m => m[1]))
const mainRegistry = readFileSync(new URL('../src/components/visual/widgets/index.js', import.meta.url), 'utf8')
const seed = readFileSync(new URL('../scripts/seed_social.sql', import.meta.url), 'utf8')
const STEP_TYPES = new Set(['text', 'image', 'math', 'quiz', 'number', 'widget', 'video'])
const SKILL = /^soc\.(geo|civ|hist|econ)\.[a-z0-9-]+$/
const UNIT_AREA = ['geo', 'civ', 'hist', 'econ']
const EM_DASH = '\u2014'
const questions = step => step.type === 'quiz' || step.type === 'number'

test('twenty lessons, numbered in order, each listed in the seed with its title', () => {
  assert.equal(files.length, 20)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  const rows = [...seed.matchAll(/\((\d+), '((?:[^']|'')+)', '\/content\/social-2\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(m => m[3]), files)
  rows.forEach((m, i) => {
    assert.equal(Number(m[1]), i + 1)
    assert.equal(m[2].replace(/''/g, "'"), lessons[i].json.title)
  })
  assert.match(seed, /VALUES \('social-2', 'Social Studies', .*, 20, 'kids', \d+\)/)
  assert.match(seed, /'visual'/)
})

test('every lesson is a kid visual lesson of 9 to 13 steps with 3 to 5 questions', () => {
  for (const { file, json: lesson } of lessons) {
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.ok(lesson.title, file)
    assert.ok(lesson.steps.length >= 9 && lesson.steps.length <= 13, `${file} has ${lesson.steps.length} steps`)
    assert.ok(lesson.steps.some(s => s.type === 'widget'), `${file} needs a widget step`)
    const q = lesson.steps.filter(questions).length
    assert.ok(q >= 3 && q <= 5, `${file} has ${q} questions`)
    assert.ok(!questions(lesson.steps[0]), `${file} should teach before it asks`)
    for (const step of lesson.steps) assert.ok(STEP_TYPES.has(step.type), `${file}: unknown step type ${step.type}`)
  }
})

test('skills: each lesson lists skills from its unit, and every question uses one of them', () => {
  lessons.forEach(({ file, json: lesson }, i) => {
    const area = UNIT_AREA[Math.floor(i / 5)]
    assert.ok(Array.isArray(lesson.skills) && lesson.skills.length > 0, file)
    for (const s of lesson.skills) {
      assert.match(s, SKILL, `${file} skill ${s}`)
      assert.equal(s.split('.')[1], area, `${file} skill ${s} is outside unit ${area}`)
    }
    for (const step of lesson.steps.filter(questions)) {
      assert.match(step.skill, SKILL, `${file}: ${step.question}`)
      assert.ok(lesson.skills.includes(step.skill), `${file}: ${step.skill} is not in the lesson's skills`)
    }
  })
})

test('everything can be heard: text, widget and question steps carry say', () => {
  for (const { file, json: lesson } of lessons) {
    for (const step of lesson.steps) {
      if (['text', 'widget', 'quiz', 'number'].includes(step.type)) assert.ok(typeof step.say === 'string' && step.say.length > 3, `${file}: a ${step.type} step has no say`)
      if (step.type === 'quiz') for (const c of step.choices) assert.ok(step.say.includes(c), `${file}: say should read the choice ${c}`)
      if (step.say) assert.ok(!/[*#]/.test(step.say), `${file}: say has markdown in it: ${step.say}`)
    }
  }
})

test('each lesson ends with a Try it at home step', () => {
  for (const { file, json: lesson } of lessons) {
    const last = lesson.steps.at(-1)
    assert.equal(last.type, 'text', file)
    assert.match(last.md, /^## Try it at home\n\n\S/, file)
    assert.ok(last.md.length > 60, `${file}: the home activity is too short`)
  }
})

test('every widget is registered, its props are valid, its goal is supported', () => {
  assert.ok(registered.has('map-explorer') && registered.has('ten-frame'), 'registry parse')
  assert.match(mainRegistry, /\.\.\.SOCIAL_WIDGETS,/)
  for (const { file, json } of lessons) {
    json.steps.filter(s => s.type === 'widget').forEach((step, i) => {
      const where = `${file} widget ${i + 1} (${step.widget})`
      assert.ok(registered.has(step.widget), `${where}: not registered`)
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      assert.ok(step.goal, `${where}: kid social widgets should have a goal`)
      assert.ok(goalSupported(step.widget, step.goal), `${where}: goal ${step.goal.type} not supported`)
      assert.ok(isGated(step))
      assert.ok(step.goal.hint, `${where}: a goal needs a hint for the locked Next button`)
    })
  }
})

test('widget goals can be reached', () => {
  for (const { file, json } of lessons) {
    for (const step of json.steps.filter(s => s.type === 'widget')) {
      const p = step.props || {}, g = step.goal
      const where = `${file} ${step.widget} ${g.type}`
      if (step.widget === 'world-map') {
        if (g.type === 'found') assert.equal(p.mode, 'find', where)
        if (g.type === 'tapped') {
          const ids = new Set(worldChoices(p.view || 'world', p.show || 'all').map(r => r.id))
          if (g.ids) g.ids.forEach(id => assert.ok(ids.has(id), `${where}: ${id} cannot be tapped`))
          else assert.ok((g.value ?? 1) <= ids.size, where)
        }
      }
      if (step.widget === 'map-explorer') {
        if (g.type === 'done') assert.ok(Array.isArray(p.tasks) && p.tasks.length > 0, where)
        if (g.type === 'tapped') assert.ok(!p.tasks, `${where}: tapped is for explore mode`)
      }
      if (step.widget === 'timeline') {
        if (g.type === 'ordered') assert.notEqual(p.mode, 'show', where)
        if (g.type === 'heard') assert.equal(p.mode, 'show', where)
      }
      if (step.widget === 'goods-services') {
        if (g.type === 'sorted') assert.notEqual(p.mode, 'shop', where)
        if (g.type === 'bought') {
          assert.equal(p.mode, 'shop', where)
          if (g.item) assert.ok(p.items.find(it => it.id === g.item).price <= p.budget, where)
          else assert.ok(p.items.map(it => it.price).sort((a, b) => a - b).slice(0, g.count ?? 1).reduce((a, b) => a + b, 0) <= p.budget, where)
        }
        if (g.type === 'saved') assert.ok(p.jar && g.value <= p.budget + (p.jarStart || 0), where)
        if (g.type === 'withdrew') assert.ok(p.jar && (p.budget > 0 || p.jarStart > 0), where)
        if (p.mode !== 'shop') assert.ok(sortSetup(p).items.length >= 3, where)
      }
      if (step.widget === 'who-does-it') assert.ok(whoResolve(p).pairs.length >= 2, where)
      if (step.widget === 'symbols') {
        assert.ok(p.cards.every(c => cardInfo(c)), where)
        if (g.type === 'flipped') assert.ok(g.value <= p.cards.length, where)
      }
    }
  }
})

test('questions: answers in range, choices differ, answer spots vary', () => {
  const spots = []
  for (const { file, json } of lessons) {
    for (const step of json.steps) {
      if (step.type === 'quiz') {
        assert.ok(Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.length <= 4, `${file}: ${step.question}`)
        assert.equal(new Set(step.choices).size, step.choices.length, `${file}: repeated choice`)
        assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length, `${file}: ${step.question}`)
        assert.ok(step.explain, `${file}: ${step.question} needs an explain`)
        spots.push(step.answer)
      }
      if (step.type === 'number') assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer <= 99, `${file}: ${step.question}`)
    }
  }
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 10, `answer position ${i} used ${spots.filter(a => a === i).length} times`)
})

test('no em dash in the lessons, the social widgets, the docs or the seed', () => {
  const socialDir = new URL('../src/components/visual/widgets/kids/social/', import.meta.url)
  const texts = [
    ...lessons.map(l => [l.file, l.raw]),
    ...readdirSync(socialDir).map(f => [f, readFileSync(new URL(f, socialDir), 'utf8')]),
    ...['../docs/KID_WIDGETS.md', '../scripts/seed_social.sql', './social-widgets.test.js', './social-content.test.js']
      .map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]),
  ]
  for (const [name, text] of texts) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})

test('no current politicians by name: leaders are taught by job, not by who holds it now', () => {
  const all = lessons.map(l => l.raw).join('\n')
  for (const name of ['Trump', 'Biden', 'Obama', 'Harris', 'Vance', 'Abbott', 'Patrick', 'Paxton', 'Cruz', 'Cornyn']) assert.ok(!all.includes(name), name)
})
