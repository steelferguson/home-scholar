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

test('writing-2: every prompt in content week order, sentence building first in its week, revising last', () => {
  const seq = planSequence('writing-2', numbers('writing-2'))
  const weeks = seq.map(n => content('writing-2', n).week)
  assert.deepEqual(weeks, weeks.slice().sort((a, b) => a - b), 'weeks never go backwards')
  for (const n of [37, 38, 39]) assert.equal(content('writing-2', seq[seq.indexOf(n) + 1]).week, content('writing-2', n).week, `${n} opens its week`)
  for (const n of [40, 41, 42]) assert.equal(content('writing-2', seq[seq.indexOf(n) - 1]).week, content('writing-2', n).week, `${n} closes its week`)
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
