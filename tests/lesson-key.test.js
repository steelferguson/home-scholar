import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { lessonQuestions } from '../src/lib/reading.js'
import { lessonKey, plain, KIND_LABELS } from '../src/lib/lessonKey.js'

const root = new URL('../public/content/', import.meta.url)
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const all = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d =>
  readdirSync(new URL(`${d.name}/`, root)).filter(f => /^lesson_\d+\.json$/.test(f)).map(f => ({ path: `${d.name}/${f}`, content: read(`${d.name}/${f}`) })))
const kid = all.filter(l => l.content.type !== 'visual' || l.content.theme === 'kid')
const items = (key, type) => key.blocks.filter(b => b.type === type).flatMap(b => b.items)

test('every kid lesson file gives a full parent view', () => {
  assert.ok(kid.length > 580, `${kid.length} kid lessons`)
  assert.deepEqual([...new Set(kid.map(l => l.content.type))].sort(), Object.keys(KIND_LABELS).sort(), 'every type is in the sweep')
  for (const { path, content } of kid) {
    const key = lessonKey(content)
    assert.ok(key.blocks.length > 0 && key.about && key.minutes >= 1 && key.minutes <= 60, path)
    for (const b of key.blocks) {
      assert.ok(b.heading, `${path}: heading`)
      assert.ok((b.items || b.text).length > 0, `${path}: ${b.heading} is empty`)
      for (const x of b.items || b.text) {
        if (typeof x === 'string') { assert.ok(x.trim(), `${path}: ${b.heading}`); continue }
        if (b.type === 'qa') assert.ok(x.q?.trim() && x.a?.trim(), `${path}: no answer for ${JSON.stringify(x)}`)
        if (b.type === 'defs') assert.ok(x.term?.trim(), `${path}: ${b.heading}`)
        if (b.type === 'outline') { assert.ok(x.title?.trim(), `${path}: untitled step`); if (x.kind === 'Question') assert.ok(x.a?.trim(), `${path}: ${x.title}`) }
      }
    }
    const text = JSON.stringify(key)
    assert.doesNotMatch(text, /undefined|\[object|NaN|\bnull\b|\u2014/, path)
    assert.equal(/\*\*/.test(text), false, `${path}: markdown marks`)
  }
})

test('nothing is lost: one entry per question, step and activity', () => {
  for (const { path, content } of kid) {
    const key = lessonKey(content)
    if (content.type === 'quiz_game') assert.equal(items(key, 'qa').length, content.questions.length, path)
    if (content.type === 'reading_passage') assert.equal(items(key, 'qa').length, lessonQuestions(content).length, path)
    if (content.type === 'visual') { assert.equal(items(key, 'outline').length, content.steps.length, path); assert.equal(key.blocks.length, content.activity ? 3 : 1, path) }
    if (content.type === 'word_work') assert.ok(key.blocks.length >= content.activities.length, path)
    if (content.type === 'checkpoint') assert.equal(items(key, 'defs').length, content.sections.length, path)
    if (['skill_practice', 'math_practice', 'cog_practice'].includes(content.type)) assert.equal(items(key, 'qa').length, 3, path)
  }
})

test('answers and proof match the content', () => {
  const pancake = items(lessonKey(read('reading-2/lesson_01.json')), 'qa')
  assert.equal(pancake[0].a, 'He was covered in flour.')
  assert.match(pancake[0].proof, /^He stirred so fast that a puff of flour flew up/)
  assert.equal(pancake[1].proof, 'Sam was not allowed to touch the stove, so he set the tray.')
  assert.equal(pancake[2].a, 'It does not say.')
  const verbs = items(lessonKey(read('grammar-2/lesson_05.json')), 'qa')
  assert.equal(verbs[3].a, 'Tomorrow we will play soccer.')
  assert.equal(verbs[0].a, 'Past: jumped, ate. Present: jumps, eats. Future: will jump, will eat')
  const tens = items(lessonKey(read('math-ideas/lesson_04.json')), 'outline')
  assert.equal(tens[7].a, '55')
  assert.match(items(lessonKey(read('social-2/lesson_02.json')), 'outline').map(x => x.a).join('\n'), /What is north of the pond\? \(the playground\)/)
  assert.match(items(lessonKey(read('social-2/lesson_10.json')), 'outline').map(x => x.a).join('\n'), /The Texas flag: /)
  for (const { path, content } of kid.filter(l => l.content.type === 'reading_passage')) {
    const questions = lessonQuestions(content)
    for (const [i, x] of items(lessonKey(content), 'qa').entries()) if (questions[i].type !== 'sequence' && questions[i].type !== 'short_response') assert.ok(x.proof, `${path} ${questions[i].id}: proof`)
  }
})

test('hands-on steps with right answers show them', () => {
  const ANSWERED = ['sort-bins', 'social-sort', 'symbols', 'who-does-it', 'change-matter', 'label-diagram', 'proof-finder', 'clue-and-know', 'food-chain', 'life-cycle', 'timeline',
    'map-explorer', 'world-map', 'weather-chart', 'compare-numbers', 'number-bond', 'fact-family']
  const seen = new Set()
  for (const { path, content } of kid.filter(l => l.content.type === 'visual')) {
    const outline = items(lessonKey(content), 'outline')
    content.steps.forEach((step, i) => {
      const asks = ANSWERED.includes(step.widget) || (step.widget === 'goods-services' && step.props.mode !== 'shop') || step.props?.questions || step.goal?.type === 'time'
      if (!asks) return
      seen.add(step.widget)
      assert.ok(outline[i].a, `${path} step ${i + 1} (${step.widget}) shows its answer`)
    })
  }
  for (const id of ANSWERED) assert.ok(seen.has(id), id)
})

test('samples: the same seed gives the same problems, another seed gives others', () => {
  for (const path of ['math-practice/lesson_12.json', 'math-facts/lesson_01.json', 'mind-quest/lesson_01.json']) {
    const content = read(path)
    assert.deepEqual(lessonKey(content, { seed: 4 }), lessonKey(content, { seed: 4 }), path)
    assert.notDeepEqual(items(lessonKey(content, { seed: 4 }), 'qa'), items(lessonKey(content, { seed: 5 }), 'qa'), path)
  }
  assert.ok(items(lessonKey(read('mind-quest/lesson_09.json')), 'qa')[0].paper.holes.length > 0, 'paper folding carries its picture')
})

test('newer or broken content never throws', () => {
  for (const content of [null, {}, { type: 'hologram' }, { type: 'quiz_game', questions: [{ type: 'new-kind', prompt: 'Hm?' }] }, { type: 'visual', theme: 'kid', steps: [{ type: 'widget', widget: 'new-widget' }, { type: 'new-step' }] },
    { type: 'word_work', activities: [{ kind: 'new' }] }]) assert.ok(lessonKey(content).blocks.length > 0)
  assert.equal(plain('## Big **idea**\n\n> Tess *ran*. 3 * 4'), 'Big idea\n\nTess ran. 3 * 4')
})
