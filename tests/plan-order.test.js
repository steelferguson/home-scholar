// Plan order (src/lib/planOrder.js and scripts/setup_plan_order.sql): the
// SQL table is the JS table, every listed lesson exists, and the order puts
// appended lessons where the content and the scope and sequence say.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { PLAN_ORDER, planKey, planSequence } from '../src/lib/planOrder.js'

const root = new URL('../', import.meta.url)
const content = (slug, n) => JSON.parse(readFileSync(new URL(`public/content/${slug}/lesson_${String(n).padStart(2, '0')}.json`, root), 'utf8'))
const count = slug => { let n = 0; while (existsSync(new URL(`public/content/${slug}/lesson_${String(n + 1).padStart(2, '0')}.json`, root))) n++; return n }
const numbers = slug => Array.from({ length: count(slug) }, (_, i) => i + 1)

test('setup_plan_order.sql holds exactly the JS table', () => {
  const sql = readFileSync(new URL('scripts/setup_plan_order.sql', root), 'utf8')
  const rows = [...sql.matchAll(/^\s*\('([\w-]+)', (\d+), ([\d.]+)\),?$/gm)].map(m => [m[1], Number(m[2]), Number(m[3])])
  const js = Object.entries(PLAN_ORDER).flatMap(([slug, table]) => Object.entries(table).map(([n, v]) => [slug, Number(n), v]))
  const sort = list => list.slice().sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1])
  assert.deepEqual(sort(rows), sort(js))
})

test('every ordered lesson exists, values are distinct, and no plain lesson number is reused', () => {
  for (const [slug, table] of Object.entries(PLAN_ORDER)) {
    const n = count(slug)
    for (const [num, value] of Object.entries(table)) {
      assert.ok(Number(num) >= 1 && Number(num) <= n, `${slug} ${num} exists`)
      assert.ok(value > 0 && !Number.isInteger(value), `${slug} ${num}: ${value} sits between two lesson numbers`)
    }
    const keys = numbers(slug).map(k => planKey(slug, k))
    assert.equal(new Set(keys).size, keys.length, `${slug}: every lesson has its own place`)
  }
})

test('math-practice: appended gap skills sit with their strand, block reviews close their block, spirals last', () => {
  const seq = planSequence('math-practice', numbers('math-practice'))
  assert.equal(seq.length, 85)
  const at = n => seq.indexOf(n)
  // Each new skill comes after the existing practice of the strand it extends.
  for (const [later, earlier] of [[51, 22], [52, 45], [57, 33], [60, 59], [63, 37], [66, 65], [69, 35], [72, 53], [54, 48]]) assert.ok(at(later) > at(earlier), `${later} after ${earlier}`)
  // Block reviews right after the last practice lesson of a skill they review.
  assert.ok(at(75) === at(26) + 1)
  assert.ok(at(76) === at(46) + 1)
  const skillsOf = n => { const c = content('math-practice', n); return (c.skills || [c.skill]).map(s => (typeof s === 'string' ? s : s.skill)) }
  const firstWith = skill => Math.min(...seq.filter(n => n < 75 && skillsOf(n).includes(skill)).map(at))
  for (const review of [75, 76, 77]) for (const skill of skillsOf(review)) assert.ok(firstWith(skill) < at(review), `review ${review}: ${skill} practised before it`)
  assert.ok(at(77) < at(49), 'the weeks 13 to 18 review before the Big Mix')
  assert.deepEqual(seq.slice(-8), [78, 79, 80, 81, 82, 83, 84, 85], 'strand spirals at the end')
})

test('writing-2: one writing day a week, sentence building first, revising spread through the semester', () => {
  // The default plan has Writing on Thursdays: 18 writing days in the semester.
  const seq = planSequence('writing-2', numbers('writing-2'))
  const semester = seq.slice(0, 18)
  const day = n => semester.indexOf(n) + 1
  const skill = n => content('writing-2', n).skill
  assert.deepEqual(seq.filter(n => n <= 36), Array.from({ length: 36 }, (_, i) => i + 1), 'prompts 1 to 36 keep their order')
  for (const n of [37, 38, 39]) assert.equal(skill(n), 'write.sentences')
  for (const n of [40, 41, 42]) assert.equal(skill(n), 'write.revise')
  assert.deepEqual([37, 38, 39].map(day), [1, 3, 5], 'sentence building in the first five writing days, a prompt between')
  const revising = [40, 41, 42].map(day)
  assert.ok(revising.every(d => d > 5 && d <= 18), `every revising prompt is in the semester and after sentence building: ${revising}`)
  for (let i = 1; i < 3; i++) assert.ok(revising[i] - revising[i - 1] >= 4, `revising prompts spread out: ${revising}`)
  assert.ok(revising[2] >= 15, `the last revising prompt late in the semester: ${revising}`)
  for (const n of [40, 41, 42]) assert.ok(semester.slice(0, day(n) - 1).filter(m => m <= 36).length >= 3, `${n}: drafts to revise before it`)
})

test('science and social practice: a round after every second concept lesson, never ahead of its lessons', () => {
  for (const [practice, concepts] of [['science-practice', 20], ['social-practice', 20]]) {
    for (const n of numbers(practice)) {
      const key = planKey(practice, n)
      assert.equal(key, 2 * n + 0.5, `${practice} ${n}`)
      assert.ok(key > n, `${practice} round ${n} comes after concept lesson ${n}`)
    }
    // Paired with the concept course (keys 1 to 20) on 36 days: the 20 concept lessons fit.
    const stream = [...Array.from({ length: concepts }, (_, i) => i + 1), ...numbers(practice).map(n => planKey(practice, n))].sort((a, b) => a - b)
    assert.ok(stream.indexOf(concepts) < 36, `${practice}: concept lesson 20 on day ${stream.indexOf(concepts) + 1}`)
  }
})

test('grammar-ideas: each concept lesson comes before the first grammar-2 round that uses its skill', () => {
  const ideas = numbers('grammar-ideas').map(n => ({ n, skill: content('grammar-ideas', n).skills[0], key: planKey('grammar-ideas', n) }))
  assert.equal(ideas.length, 17)
  const rounds = numbers('grammar-2').map(n => ({ n, skills: (content('grammar-2', n).questions || []).map(q => q.skill) }))
  for (const idea of ideas) {
    const first = rounds.find(r => r.skills.includes(idea.skill))
    assert.ok(first, `${idea.skill} is practised`)
    assert.ok(idea.key < first.n && idea.key > first.n - 1, `${idea.skill}: idea ${idea.n} (${idea.key}) just before round ${first.n}`)
  }
})
