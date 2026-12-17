import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { IMPLEMENTED, generateItem } from '../src/lib/cog/index.js'
import { STAGES, charsAllowed, keyFor } from '../src/lib/typing.js'
import { goalSupported, isGated, validateWidget } from '../src/components/visual/widgets/kids/goals.js'
import { initBaseTen, value as blockValue } from '../src/components/visual/widgets/kids/baseTen.js'

// Enrichment courses: Mind Quest (cog_practice), Typing (typing_practice) and
// Money Smart (kid visual lessons). Every file parses and matches its schema,
// the seed lists every file, and no em dash appears anywhere.
const EM_DASH = '\u2014'
const SKILL = /^[a-z0-9]+(\.[a-z0-9-]+)+$/
const load = slug => {
  const dir = new URL(`../public/content/${slug}/`, import.meta.url)
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(file => { const raw = readFileSync(new URL(file, dir), 'utf8'); return { file, raw, content: JSON.parse(raw) } })
}
const mind = load('mind-quest')
const typing = load('typing-1')
const money = load('money-smart')
const seed = readFileSync(new URL('../scripts/seed_enrichment.sql', import.meta.url), 'utf8')
const registry = readFileSync(new URL('../src/components/visual/widgets/index.js', import.meta.url), 'utf8')
const registered = new Set([...registry.matchAll(/^\s+'?([a-z][a-z0-9-]*)'?:\s*[A-Z]\w*,/gm)].map(m => m[1]))

const numbered = (files, n) => {
  assert.equal(files.length, n)
  files.forEach((f, i) => assert.equal(f.file, `lesson_${String(i + 1).padStart(2, '0')}.json`))
}

test('the seed lists every file of all three courses, in order, with the right lesson type', () => {
  numbered(mind, 12); numbered(typing, 16); numbered(money, 6)
  for (const [slug, files, type] of [['mind-quest', mind, 'cog_practice'], ['typing-1', typing, 'typing_practice'], ['money-smart', money, 'visual']]) {
    const listed = [...seed.matchAll(new RegExp(`\\((\\d+), '((?:[^']|'')*)', '([a-z_]+)', '/content/${slug}/(lesson_\\d+\\.json)'\\)`, 'g'))]
    assert.deepEqual(listed.map(m => m[4]), files.map(f => f.file), slug)
    listed.forEach((m, i) => {
      assert.equal(Number(m[1]), i + 1)
      assert.equal(m[2].replace(/''/g, "'"), files[i].content.title, `${slug} title ${i + 1}`)
      assert.equal(m[3], type)
    })
    assert.match(seed, new RegExp(`VALUES \\('${slug}', '[^']+', '[^']+', 'English', 'English', ${files.length}, 'kids'`))
  }
  assert.match(seed, /course_assignments/)
  assert.match(seed, /ON CONFLICT \(slug\) DO UPDATE/)
})

test('Mind Quest: schema, every subtest exists in the engine, foundation band, all nine covered', () => {
  const covered = new Set()
  for (const { file, content } of mind) {
    assert.equal(content.type, 'cog_practice', file)
    assert.ok(content.title, file)
    assert.ok(Array.isArray(content.subtests) && content.subtests.length > 0, file)
    for (const s of content.subtests) { assert.ok(IMPLEMENTED.includes(s), `${file}: unknown subtest ${s}`); covered.add(s) }
    assert.ok(Number.isInteger(content.level) && content.level >= 1 && content.level <= 4, `${file}: level in the foundation band`)
    assert.ok(Number.isInteger(content.questions) && content.questions >= 4 && content.questions <= 12, file)
    for (const s of content.subtests) assert.ok(generateItem(s, content.level, 1).choices.length >= 2)
  }
  assert.deepEqual([...covered].sort(), [...IMPLEMENTED].sort())
  assert.ok(mind.slice(-3).every(m => m.content.subtests.length >= 3), 'the last three are mixed sets')
})

test('Typing: schema, stages in order, lines fit a screen', () => {
  let stageIndex = 0
  for (const { file, content } of typing) {
    assert.equal(content.type, 'typing_practice', file)
    assert.ok(content.title, file)
    assert.ok(STAGES.includes(content.stage), `${file}: stage ${content.stage}`)
    assert.ok(STAGES.indexOf(content.stage) >= stageIndex, `${file}: stages go in order`)
    stageIndex = STAGES.indexOf(content.stage)
    assert.ok(Number.isInteger(content.goal_accuracy) && content.goal_accuracy >= 50 && content.goal_accuracy <= 100, file)
    assert.ok(Array.isArray(content.lines) && content.lines.length >= 4 && content.lines.length <= 10, file)
    for (const line of content.lines) {
      assert.ok(typeof line === 'string' && line.length >= 3 && line.length <= 22, `${file}: "${line}" length`)
      assert.equal(line, line.trim(), `${file}: "${line}" has edge spaces`)
      assert.ok(!line.includes('  '), `${file}: "${line}" double space`)
      for (const ch of line) assert.ok(keyFor(ch), `${file}: "${ch}" is not on the drawn keyboard`)
    }
  }
  assert.deepEqual(typing.slice(0, 4).map(t => t.content.new_keys), [['f', 'j'], ['d', 'k'], ['s', 'l'], ['a', ';']], 'home row in small steps')
})

test('Typing: every line uses only keys learned so far, and every new key is practiced', () => {
  const learned = new Set()
  for (const { file, content } of typing) {
    assert.ok(Array.isArray(content.new_keys), `${file}: new_keys`)
    for (const k of content.new_keys) {
      assert.ok(k === 'shift' || keyFor(k), `${file}: bad key ${k}`)
      assert.ok(!learned.has(k), `${file}: ${k} was already learned`)
      learned.add(k)
    }
    for (const line of content.lines) assert.deepEqual(charsAllowed(line, learned), [], `${file}: "${line}" uses keys not learned yet`)
    for (const k of content.new_keys.filter(k => k !== 'shift')) assert.ok(content.lines.some(l => l.toLowerCase().includes(k)), `${file}: new key ${k} never typed`)
  }
  for (const s of ['words', 'sentences']) assert.ok(typing.some(t => t.content.stage === s), s)
  const sentences = typing.filter(t => t.content.stage === 'sentences').flatMap(t => t.content.lines)
  for (const line of sentences) assert.match(line, /^[A-Z].*\.$/, `"${line}" starts with a capital and ends with a period`)
})

test('Money Smart: kid visual lessons, registered widgets with valid props and reachable goals', () => {
  const STEP_TYPES = new Set(['text', 'image', 'math', 'quiz', 'number', 'widget', 'video'])
  for (const { file, content } of money) {
    assert.equal(content.type, 'visual', file)
    assert.equal(content.theme, 'kid', file)
    assert.ok(content.steps.length >= 8 && content.steps.length <= 14, `${file}: ${content.steps.length} steps`)
    assert.ok(content.skills.every(s => SKILL.test(s)), file)
    assert.ok(content.steps.some(s => s.type === 'widget'), `${file} needs a widget`)
    for (const step of content.steps) {
      assert.ok(STEP_TYPES.has(step.type), `${file}: step type ${step.type}`)
      assert.ok(step.say, `${file}: every step can be heard`)
      if (step.type !== 'widget') continue
      const where = `${file} ${step.widget}`
      assert.ok(registered.has(step.widget), `${where}: not registered`)
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      assert.ok(goalSupported(step.widget, step.goal) && isGated(step) && step.goal.hint, `${where}: goal`)
      const p = step.props, g = step.goal
      if (step.widget === 'number-line') {
        assert.ok(g.value >= (p.min ?? 0) && g.value <= (p.max ?? 20), where)
        if (p.mode === 'count-up') assert.equal(g.value, p.target, where)
        else assert.ok(g.value > (p.start ?? 0), where)
      }
      if (step.widget === 'base-ten-blocks' && g.type === 'taken') assert.ok(p.mode === 'subtract' && g.value <= blockValue(initBaseTen(p)), where)
      if (step.widget === 'base-ten-blocks' && g.type === 'value') assert.ok(p.mode === 'build' && g.value <= 99, where)
      if (step.widget === 'equal-groups' && g.type === 'groups') assert.ok(g.value <= (p.max ?? 6), where)
      if (step.widget === 'equal-groups' && g.type === 'total') assert.ok(g.value % (p.each ?? 2) === 0 && g.value / (p.each ?? 2) <= (p.max ?? 6), where)
      if (step.widget === 'counters' && g.type === 'taken') assert.ok(g.value <= p.total, where)
      if (step.widget === 'hundred-chart') assert.ok(g.step === p.step && (g.to ?? 100) <= (p.to ?? 100), where)
    }
  }
})

test('Money Smart: answers in range, a money skill on each question, answers move around', () => {
  const spots = []
  for (const { file, content } of money) {
    for (const step of content.steps) {
      if (step.type === 'quiz') {
        assert.ok(step.choices.length >= 2 && new Set(step.choices).size === step.choices.length, `${file}: ${step.question}`)
        assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length, `${file}: ${step.question}`)
        assert.ok(SKILL.test(step.skill) && step.skill.startsWith('money.'), `${file}: ${step.question}`)
        spots.push(step.answer)
      }
      if (step.type === 'number') {
        assert.ok(Number.isInteger(step.answer) && step.answer >= 0 && step.answer <= 99, `${file}: ${step.question}`)
        assert.ok(SKILL.test(step.skill) && step.skill.startsWith('money.'), `${file}: ${step.question}`)
      }
    }
  }
  for (const i of [0, 1, 2]) assert.ok(spots.filter(a => a === i).length >= 3, `answer position ${i}`)
})

test('Money Smart: says what the wallet really does (10 new, 5 replay, 50 a day)', () => {
  const text = money.map(m => m.raw).join('\n')
  assert.match(text, /10 cents/)
  assert.match(text, /50 cents\*\* a day/)
  assert.match(text, /My money/)
  assert.ok(!/interest/i.test(text), 'the wallet pays no interest')
})

test('no em dash in content, seeds, players or logic', () => {
  const files = [
    ...[...mind, ...typing, ...money].map(f => [f.file, f.raw]),
    ...['../scripts/seed_enrichment.sql', '../scripts/setup_cog.sql', '../src/lib/typing.js', '../src/lib/cogPractice.js',
      '../src/components/cog/CogPractice.jsx', '../src/components/cog/CogPracticeLesson.jsx',
      '../src/components/typing/TypingPractice.jsx', '../src/components/typing/TypingPracticeLesson.jsx', '../src/components/typing/KeyboardDiagram.jsx',
      './typing.test.js', './cog-practice.test.js']
      .map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')]),
  ]
  for (const [name, text] of files) assert.ok(!text.includes(EM_DASH), `${name} has an em dash`)
})
