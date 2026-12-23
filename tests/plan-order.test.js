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
    // The chapter stories may be ordered before their content is added.
    if (slug === 'reading-stories' && count(slug) === 0) continue
    const n = count(slug)
    for (const [num, value] of Object.entries(table)) {
      assert.ok(Number(num) >= 1 && Number(num) <= n, `${slug} ${num} exists`)
      assert.ok(value > 0 && !Number.isInteger(value), `${slug} ${num}: ${value} sits between two lesson numbers`)
    }
    const keys = numbers(slug).map(k => planKey(slug, k))
    assert.equal(new Set(keys).size, keys.length, `${slug}: every lesson has its own place`)
  }
})

test('the math streams place every lesson of all four courses, no place twice', () => {
  for (const [main, partner] of [['math-ideas', 'money-smart'], ['math-practice', 'math-strategies']]) {
    for (const slug of [main, partner]) assert.deepEqual(Object.keys(PLAN_ORDER[slug]).map(Number).sort((a, b) => a - b), numbers(slug), `${slug}: every lesson is in the line (place a new one in planOrder.js)`)
    const keys = [main, partner].flatMap(slug => Object.values(PLAN_ORDER[slug]))
    assert.equal(new Set(keys).size, keys.length, `${main}: one place each`)
  }
})

const skillsOf = (slug, n) => { const c = content(slug, n); return (c.skills || [c.skill]).map(s => (typeof s === 'string' ? s : s.skill)) }
test('math-practice: levels in order, each block review after everything it reviews', () => {
  const seq = planSequence('math-practice', numbers('math-practice'))
  assert.equal(seq.length, 85)
  const at = n => seq.indexOf(n)
  const levels = new Map()
  for (const n of seq) { const c = content('math-practice', n); if (c.level) levels.set(c.skill, [...(levels.get(c.skill) || []), c.level]) }
  for (const [skill, list] of levels) assert.deepEqual(list, list.slice().sort((a, b) => a - b), `${skill}: easy levels first`)
  // Reviews and spirals are lessons on several skills; each skill has a set of its own before them.
  const own = skill => seq.findIndex(n => content('math-practice', n).skill === skill || (n >= 72 && n <= 74 && skillsOf('math-practice', n).includes(skill)))
  for (const review of [20, 40, 49, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85]) for (const skill of skillsOf('math-practice', review)) assert.ok(own(skill) >= 0 && own(skill) < at(review), `review ${review}: ${skill} practised before it`)
})

test('writing-2: two writing days a week, sentence building first, every kind of writing by week 16', () => {
  const seq = planSequence('writing-2', numbers('writing-2'))
  const semester = seq.slice(0, 36)
  const day = n => semester.indexOf(n) + 1
  const skill = n => content('writing-2', n).skill
  for (const n of [37, 38, 39]) assert.equal(skill(n), 'write.sentences')
  for (const n of [40, 41, 42]) assert.equal(skill(n), 'write.revise')
  assert.deepEqual([37, 38, 39].map(day), [1, 3, 5], 'sentence building in the first five writing days, a prompt between')
  const revising = [40, 41, 42].map(day)
  assert.ok(revising.every(d => d > 5 && d <= 36), `every revising prompt is in the semester and after sentence building: ${revising}`)
  for (let i = 1; i < 3; i++) assert.ok(revising[i] - revising[i - 1] >= 4, `revising prompts spread out: ${revising}`)
  for (const n of [40, 41, 42]) assert.ok(semester.slice(0, day(n) - 1).filter(m => m <= 36).length >= 3, `${n}: drafts to revise before it`)
  const kinds = new Set(numbers('writing-2').map(skill))
  assert.deepEqual(new Set(semester.slice(0, 32).map(skill)), kinds, 'every kind of writing in 32 writing days')
  assert.ok(day(33) > 0 && day(34) === day(33) + 1, 'the two research parts are back to back')
})

test('science and social practice: every skill in 12 or 13 rounds, never ahead of its lessons', () => {
  const map = JSON.parse(readFileSync(new URL('public/content/skills/grade2.json', root), 'utf8'))
  const lessonsFor = (course, id) => map.skills.find(s => s.id === id).sources.filter(s => s.course === course).map(s => s.lesson_number)
  for (const [practice, concept] of [['science-practice', 'science-2'], ['social-practice', 'social-2']]) {
    const skillsIn = n => map.skills.filter(s => s.sources.some(x => x.course === practice && x.lesson_number === n)).map(s => s.id)
    for (const n of numbers(practice)) for (const id of skillsIn(n)) assert.ok(planKey(practice, n) > Math.min(...lessonsFor(concept, id)), `${practice} ${n}: ${id} is taught first`)
    // One stream with the concept course on 36 days.
    const stream = [...Array.from({ length: 20 }, (_, i) => ({ at: i + 1 })), ...numbers(practice).map(n => ({ at: planKey(practice, n), n }))].sort((a, b) => a.at - b.at).slice(0, 33)
    assert.equal(stream.filter(x => !x.n).length, 20, `${practice}: every concept lesson, with days to spare`)
    const met = new Set(stream.filter(x => x.n).flatMap(x => skillsIn(x.n)))
    for (const s of map.skills.filter(s => s.sources.some(x => x.course === practice))) assert.ok(met.has(s.id), `${practice}: ${s.id} practised in 33 days`)
  }
})

test('chapter stories: five days in a row, five passages between, after Reading Detective', () => {
  const chapters = Array.from({ length: 30 }, (_, i) => ({ s: i + 1, at: planKey('reading-stories', i + 1) }))
  const stream = [...chapters, ...numbers('reading-2').map(n => ({ n, at: planKey('reading-2', n) }))].sort((a, b) => a.at - b.at)
  const line = stream.map(x => (x.s ? 'S' : 'p')).join('')
  assert.match(line, /^p{12}S{5}(p{5}S{5}){5}p+$/)
  assert.deepEqual(stream.filter(x => x.s).map(x => x.s), chapters.map(x => x.s))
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
