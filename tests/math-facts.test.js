import test from 'node:test'
import assert from 'node:assert/strict'
import { allFacts, buildSet, createSession, factWeight, statRows, SET_SIZE } from '../src/lib/mathFacts.js'

test('fact banks: 100 addition, 100 subtraction, 200 mixed, every subtraction answer 0-9', () => {
  assert.equal(allFacts('addition').length, 100)
  assert.equal(allFacts('subtraction').length, 100)
  assert.equal(allFacts('mixed').length, 200)
  for (const fact of allFacts('subtraction')) { assert.ok(fact.answer >= 0 && fact.answer <= 9); assert.equal(fact.a - fact.b, fact.answer) }
  assert.equal(new Set(allFacts('mixed').map(f => f.key)).size, 200)
})
test('a set is 20 distinct facts', () => {
  const set = buildSet(allFacts('addition'))
  assert.equal(set.length, SET_SIZE)
  assert.equal(new Set(set.map(f => f.key)).size, SET_SIZE)
})
test('missed facts come up more often', () => {
  assert.equal(factWeight(undefined), 1)
  assert.ok(factWeight({ correct_count: 0, incorrect_count: 2 }) > 2.5 * factWeight({ correct_count: 2, incorrect_count: 0 }))
  const stats = { '7+8': { correct_count: 0, incorrect_count: 5 } }
  let seed = 1; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  let hits = 0
  for (let i = 0; i < 200; i++) if (buildSet(allFacts('addition'), stats, 20, rng).some(f => f.key === '7+8')) hits++
  assert.ok(hits > 130, `weighted fact appeared in ${hits}/200 sets`)
})
test('a wrong answer returns at the end of the set and counts against first-try', () => {
  const set = allFacts('addition').slice(0, 3)
  const session = createSession(set)
  assert.equal(session.total, 3)
  assert.deepEqual(session.answer(set[0].answer), { fact: set[0], correct: true })
  assert.equal(session.answer(99).correct, false)
  assert.equal(session.current.key, set[2].key)
  session.answer(set[2].answer)
  assert.equal(session.done, false)
  assert.equal(session.current.key, set[1].key, 'missed fact comes back last')
  session.answer(set[1].answer)
  assert.equal(session.done, true)
  assert.equal(session.answered, 3)
  assert.equal(session.answer(1), null)
  const summary = session.summary()
  assert.equal(summary.firstTry, 2)
  assert.deepEqual(summary.results[set[1].key], { correct: false, misses: 1 })
})
test('stat rows add to what is stored', () => {
  const session = createSession(allFacts('addition').slice(0, 2))
  session.answer(0); session.answer(0); session.answer(0); session.answer(1)
  const rows = statRows(session.summary(), { '0+1': { correct_count: 4, incorrect_count: 1 } })
  assert.deepEqual(rows.sort((a, b) => a.card_key.localeCompare(b.card_key)), [
    { card_key: '0+0', correct_count: 1, incorrect_count: 0 },
    { card_key: '0+1', correct_count: 4, incorrect_count: 3 },
  ])
})
test('Easy Math: max 5 gives the 36 facts 0+0..5+5, sums 0-10', () => {
  const facts = allFacts('addition', 5)
  assert.equal(facts.length, 36)
  assert.ok(facts.every(f => f.a <= 5 && f.b <= 5 && f.answer === f.a + f.b && f.answer <= 10))
  assert.equal(buildSet(facts, {}, 10).length, 10)
})

// ---- Second grade extensions (all opt-in through content fields) ----
import { factsFor, applyStrategy, strategyHint, STRATEGIES, buildFamilySet, familyKey, toQuestion, questionParts, checkAnswer, isFast, factState, FAST_MS, gridCells, gridKindFor, signOf, answerDigits } from '../src/lib/mathFacts.js'

const seeded = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const byKey = facts => new Map(facts.map(f => [f.key, f]))

test('existing lessons build the very same fact banks through factsFor', () => {
  for (const content of [{ operation: 'addition' }, { operation: 'subtraction' }, { operation: 'mixed' }, { operation: 'addition', max: 5 }]) {
    assert.deepEqual(factsFor(content), allFacts(content.operation, content.max))
  }
})
test('facts within 20: max_sum reaches sums and minuends of 20, keys keep their old format', () => {
  const add = factsFor({ operation: 'addition', max_sum: 20 })
  const keys = byKey(add)
  for (const key of ['13+5', '10+7', '20+0', '9+9', '0+0']) assert.ok(keys.has(key), key)
  assert.ok(!keys.has('13+8'))
  assert.ok(add.every(f => f.a + f.b <= 20 && f.answer === f.a + f.b))
  assert.equal(add.length, 231)
  const sub = byKey(factsFor({ operation: 'subtraction', max_sum: 20 }))
  assert.deepEqual(sub.get('17-4'), { key: '17-4', a: 17, b: 4, op: '-', answer: 13 })
  assert.ok(sub.has('20-10'))
  const teen = factsFor({ operation: 'addition', max_sum: 20, min_sum: 10 })
  assert.ok(teen.every(f => f.answer >= 10 && f.answer <= 20))
  assert.equal(teen.length, 176)
})
test('multiplication: tables give both orders, 0 to 10, keys like 3x4', () => {
  const facts = factsFor({ operation: 'multiplication', tables: [2] })
  assert.equal(facts.length, 21)
  const keys = byKey(facts)
  assert.deepEqual(keys.get('2x7'), { key: '2x7', a: 2, b: 7, op: 'x', answer: 14 })
  assert.ok(keys.has('7x2') && keys.has('2x10') && keys.has('0x2'))
  const all = factsFor({ operation: 'multiplication' })
  assert.equal(all.length, 121)
  assert.ok(all.every(f => f.answer === f.a * f.b))
  assert.equal(factsFor({ operation: 'multiplication', tables: [2, 5, 10] }).length, 33 + 33 - 9)
})
test('division is the inverse, never divides by zero', () => {
  const facts = factsFor({ operation: 'division', tables: [2, 5, 10] })
  assert.equal(facts.length, 33)
  const keys = byKey(facts)
  assert.deepEqual(keys.get('12/2'), { key: '12/2', a: 12, b: 2, op: '/', answer: 6 })
  assert.ok(keys.has('0/5'))
  const all = factsFor({ operation: 'division' })
  assert.equal(all.length, 110)
  assert.ok(all.every(f => f.b !== 0 && f.a / f.b === f.answer))
  const mixed = factsFor({ operation: 'mixed_muldiv', tables: [5] })
  assert.equal(mixed.length, 21 + 11)
  assert.equal(new Set(mixed.map(f => f.key)).size, mixed.length)
})
test('display signs: x and / show as multiply and divide signs, + and - unchanged', () => {
  assert.equal(signOf('x'), '×'); assert.equal(signOf('/'), '÷'); assert.equal(signOf('+'), '+'); assert.equal(signOf('-'), '-')
})
test('strategy filters pick the right facts', () => {
  const add = allFacts('addition', 10)
  const keys = s => applyStrategy(add, s).map(f => f.key)
  assert.ok(keys('plus0and1').every(k => /(^|\+)(0|1)($|\+)/.test(k)))
  assert.ok(keys('plus0and1').includes('7+1') && keys('plus0and1').includes('0+6'))
  assert.deepEqual(applyStrategy(allFacts('addition'), 'doubles').map(f => f.key), ['0+0', '1+1', '2+2', '3+3', '4+4', '5+5', '6+6', '7+7', '8+8', '9+9'])
  assert.ok(applyStrategy(allFacts('addition'), 'near_doubles').every(f => Math.abs(f.a - f.b) === 1))
  assert.ok(applyStrategy(allFacts('addition'), 'make_ten').every(f => f.answer >= 10 && f.a <= 9 && f.b <= 9))
  assert.ok(keys('make_ten').includes('8+5') && keys('make_ten').includes('3+7'))
  assert.ok(applyStrategy(allFacts('addition'), 'plus9').every(f => f.a === 9 || f.b === 9))
  assert.deepEqual(new Set(keys('plus10')).size, 21)
  assert.ok(keys('plus10').every(k => k.split('+').includes('10')))
  const sub = allFacts('subtraction', 10)
  assert.ok(applyStrategy(sub, 'doubles').every(f => f.b === f.answer))
  assert.ok(applyStrategy(sub, 'make_ten').every(f => f.a > 10 && f.answer < 10))
  assert.ok(applyStrategy(sub, 'plus9').every(f => f.b === 9))
  assert.ok(applyStrategy(sub, 'plus10').every(f => f.b === 10))
  for (const s of STRATEGIES) assert.ok(applyStrategy(allFacts('mixed', 10), s).length > 0, s)
  assert.equal(applyStrategy(add, 'nonsense').length, add.length, 'unknown strategy leaves the facts alone')
})
test('strategy hints are short kid sentences', () => {
  const f = (a, op, b) => factsFor({ operation: op === '+' ? 'addition' : op === '-' ? 'subtraction' : op === 'x' ? 'multiplication' : 'division', max: 10 }).find(x => x.key === `${a}${op}${b}`)
  assert.equal(strategyHint(f(8, '+', 5), 'make_ten'), '8 and 2 make 10, then 3 more: 13.')
  assert.equal(strategyHint(f(5, '+', 8), 'make_ten'), '8 and 2 make 10, then 3 more: 13.')
  assert.equal(strategyHint(f(3, '+', 7), 'make_ten'), '3 and 7 make 10.')
  assert.equal(strategyHint(f(13, '-', 5), 'make_ten'), '13 take away 3 is 10, then take away 2 more: 8.')
  assert.equal(strategyHint(f(6, '+', 6), 'doubles'), 'Doubles! 6 and 6 make 12.')
  assert.equal(strategyHint(f(12, '-', 6), 'doubles'), '6 + 6 = 12, so 12 - 6 = 6.')
  assert.equal(strategyHint(f(7, '+', 8), 'near_doubles'), '7 + 7 = 14, and 1 more is 15.')
  assert.equal(strategyHint(f(15, '-', 8), 'near_doubles'), '8 + 8 = 16. 15 is 1 less, so the answer is 7.')
  assert.equal(strategyHint(f(9, '+', 7), 'plus9'), '7 + 10 = 17, then 1 less is 16.')
  assert.equal(strategyHint(f(16, '-', 9), 'plus9'), '16 - 10 = 6, then 1 more is 7.')
  assert.equal(strategyHint(f(10, '+', 7), 'plus10'), '10 + 7 is 1 ten and 7 ones: 17.')
  assert.equal(strategyHint(f(17, '-', 10), 'plus10'), '17 take away 10 leaves 7.')
  assert.equal(strategyHint(f(6, '+', 0), 'plus0and1'), 'Adding 0 keeps the number the same.')
  assert.equal(strategyHint(f(6, '+', 1), 'plus0and1'), 'Plus 1 is the next number when you count.')
  assert.equal(strategyHint(f(8, '+', 5), 'fact_family'), '8 + 5 = 13, so 13 - 5 = 8.')
  assert.equal(strategyHint(f(13, '-', 5), 'fact_family'), '8 + 5 = 13, so 13 - 5 = 8.')
  assert.equal(strategyHint(f(3, 'x', 4), 'fact_family'), '3 × 4 = 12, so 12 ÷ 4 = 3.')
  assert.equal(strategyHint(f(12, '/', 4), 'fact_family'), '3 × 4 = 12, so 12 ÷ 4 = 3.')
  assert.equal(strategyHint(f(8, '+', 5), undefined), null)
  for (const s of STRATEGIES) for (const fact of applyStrategy(allFacts('mixed', 10), s)) {
    const hint = strategyHint(fact, s)
    assert.ok(hint && hint.length < 70 && !hint.includes('\u2014'), `${s} ${fact.key}: ${hint}`)
  }
})
test('fact family sets keep families together', () => {
  const facts = factsFor({ operation: 'mixed', strategy: 'fact_family' })
  assert.equal(familyKey(facts.find(f => f.key === '8+5')), familyKey(facts.find(f => f.key === '13-8')))
  const set = buildFamilySet(facts, {}, 20, seeded())
  assert.equal(set.length, 20)
  assert.equal(new Set(set.map(f => f.key)).size, 20)
  // every family that is fully inside the set appears as one run
  const runs = []; for (const f of set) { const k = familyKey(f); if (runs.at(-1) !== k) runs.push(k) }
  assert.equal(new Set(runs).size, runs.length)
  const muldiv = buildFamilySet(factsFor({ operation: 'mixed_muldiv', tables: [2, 5], strategy: 'fact_family' }), {}, 12, seeded(3))
  assert.equal(muldiv.length, 12)
})
test('missing-number questions: unknown anywhere, same fact key, answers unique', () => {
  const fact = { key: '7+5', a: 7, b: 5, op: '+', answer: 12 }
  assert.deepEqual(questionParts(fact), { parts: ['7', '+', '5', '=', '12'], blank: 4 })
  const qa = toQuestion(fact, 'missing', () => 0.5)
  assert.equal(qa.key, '7+5')
  const seen = new Set()
  const rng = seeded(11)
  for (let i = 0; i < 60; i++) {
    const q = toQuestion(fact, 'missing', rng); seen.add(q.blank)
    const { parts, blank } = questionParts(q)
    assert.equal(Number(parts[blank]), q.answer)
    assert.ok(checkAnswer(q, q.answer))
  }
  assert.deepEqual([...seen].sort(), ['a', 'b', 'c'])
  const b = toQuestion(fact, 'missing', () => 0.5)
  assert.deepEqual(questionParts(b), { parts: ['7', '+', '5', '=', '12'], blank: 2 })
  assert.equal(b.answer, 5)
  assert.ok(checkAnswer(b, '5') && !checkAnswer(b, '12'))
  // 0 x _ = 0 would accept any number: never ask it that way
  const zero = { key: '0x7', a: 0, b: 7, op: 'x', answer: 0 }
  for (let i = 0; i < 30; i++) assert.notEqual(toQuestion(zero, 'missing', rng).blank, 'b')
  const zeroDiv = { key: '0/5', a: 0, b: 5, op: '/', answer: 0 }
  for (let i = 0; i < 30; i++) assert.notEqual(toQuestion(zeroDiv, 'missing', rng).blank, 'b')
  assert.equal(toQuestion(fact, undefined), fact, 'plain form keeps the fact object')
  const session = createSession([b])
  assert.equal(session.answer(5).correct, true)
  assert.deepEqual(Object.keys(session.summary().results), ['7+5'])
})
test('answer digits: two for facts to 20, three once 100 is possible', () => {
  assert.equal(answerDigits(allFacts('mixed')), 2)
  assert.equal(answerDigits(factsFor({ operation: 'multiplication' })), 3)
  assert.equal(answerDigits(factsFor({ operation: 'division', tables: [2] })), 2)
  assert.equal(answerDigits(factsFor({ operation: 'multiplication', tables: [10] }), 'missing'), 3)
})
test('speed: response time is kept quietly and a fast day counts once per day', () => {
  const set = allFacts('addition').slice(0, 3)
  const session = createSession(set)
  session.answer(set[0].answer, 2100)
  session.answer(99, 1500)
  session.answer(set[2].answer, 5200)
  session.answer(set[1].answer, 900)
  const summary = session.summary()
  assert.deepEqual(summary.results[set[0].key], { correct: true, misses: 0, ms: 2100 })
  assert.deepEqual(summary.results[set[1].key], { correct: false, misses: 1, ms: 1500 }, 'first attempt time only')
  const existing = { [set[0].key]: { correct_count: 2, incorrect_count: 0, fast_days: 2, last_fast_day: '2027-01-04' } }
  const rows = statRows(summary, existing, { day: '2027-01-05' })
  const row = key => rows.find(r => r.card_key === key)
  assert.deepEqual(row(set[0].key), { card_key: set[0].key, correct_count: 3, incorrect_count: 0, fast_days: 3, last_fast_day: '2027-01-05' })
  assert.deepEqual(row(set[1].key), { card_key: set[1].key, correct_count: 0, incorrect_count: 1, fast_days: 0, last_fast_day: null }, 'a miss is not fast')
  assert.deepEqual(row(set[2].key), { card_key: set[2].key, correct_count: 1, incorrect_count: 0, fast_days: 0, last_fast_day: null }, 'slow is not fast')
  const again = statRows(summary, { [set[0].key]: row(set[0].key) }, { day: '2027-01-05' })
  assert.equal(again.find(r => r.card_key === set[0].key).fast_days, 3, 'same day does not count twice')
  assert.ok(FAST_MS === 4000)
  assert.equal(isFast({ fast_days: 3 }), true); assert.equal(isFast({ fast_days: 2 }), false); assert.equal(isFast(undefined), false)
})
test('fact state for the grid: not seen, learning, known, fast', () => {
  assert.equal(factState(undefined), 'new')
  assert.equal(factState({ correct_count: 1, incorrect_count: 1 }), 'learning')
  assert.equal(factState({ correct_count: 0, incorrect_count: 0 }), 'new')
  assert.equal(factState({ correct_count: 2, incorrect_count: 0 }), 'known')
  assert.equal(factState({ correct_count: 3, incorrect_count: 2 }), 'learning')
  assert.equal(factState({ correct_count: 4, incorrect_count: 2 }), 'known')
  assert.equal(factState({ correct_count: 4, incorrect_count: 2, fast_days: 3 }), 'fast')
})
test('grid cells map to the fact keys each table uses', () => {
  const add = gridCells('addition')
  assert.equal(add.length, 11); assert.equal(add[0].length, 11)
  // Every grid looks like the addition or times table; subtraction and division color it by the inverse fact.
  assert.deepEqual(add[3][4], { key: '3+4', label: '7', title: '3 + 4 = 7' })
  assert.deepEqual(gridCells('subtraction')[4][3], { key: '7-4', label: '7', title: '7 - 4 = 3' })
  assert.deepEqual(gridCells('multiplication')[3][4], { key: '3x4', label: '12', title: '3 × 4 = 12' })
  assert.deepEqual(gridCells('division')[4][3], { key: '12/4', label: '12', title: '12 ÷ 4 = 3' })
  assert.equal(gridCells('division')[0][3], null, 'no dividing by zero')
  assert.equal(gridKindFor({ operation: 'mixed' }), 'addition')
  assert.equal(gridKindFor({ operation: 'subtraction' }), 'subtraction')
  assert.equal(gridKindFor({ operation: 'mixed_muldiv' }), 'multiplication')
  assert.equal(gridKindFor({ operation: 'division', grid: true }), 'division')
  assert.equal(gridKindFor({ operation: 'addition', grid: 'multiplication' }), 'multiplication')
})

test('every content_url in seed_math_facts_2.sql loads and builds a full set', async () => {
  const { readFileSync } = await import('node:fs')
  const seed = readFileSync(new URL('../scripts/seed_math_facts_2.sql', import.meta.url), 'utf8')
  const urls = [...seed.matchAll(/'\/content\/([\w-]+)\/(lesson_\d+\.json)'/g)]
  assert.equal(urls.length, 5 + 7 + 14)
  for (const [, course, file] of urls) {
    const content = JSON.parse(readFileSync(new URL(`../public/content/${course}/${file}`, import.meta.url)))
    assert.equal(content.type, 'math_practice')
    if (content.strategy) assert.ok(STRATEGIES.includes(content.strategy), file)
    const facts = factsFor(content)
    const set = content.strategy === 'fact_family' ? buildFamilySet(facts, {}, content.questions) : buildSet(facts, {}, content.questions)
    assert.equal(set.length, content.questions, `${course}/${file}`)
    for (const fact of set) {
      const q = toQuestion(fact, content.form)
      assert.ok(checkAnswer(q, q.answer))
      assert.ok(String(q.answer).length <= answerDigits(facts, content.form), `${course}/${file} ${q.key}`)
      if (content.strategy) assert.ok(strategyHint(fact, content.strategy), `${course}/${file} ${fact.key} has a hint`)
    }
  }
  for (const n of [1, 2, 3]) {
    const old = JSON.parse(readFileSync(new URL(`../public/content/math-facts/lesson_0${n}.json`, import.meta.url)))
    assert.deepEqual(Object.keys(old).sort(), ['operation', 'questions', 'type'], 'daily plan lessons stay plain')
  }
})

test('easy sets cover every fact through ten and never go over ten or below zero', async () => {
  const { readFileSync } = await import('node:fs')
  for (const [n, op] of [[7, '+'], [8, '-']]) {
    const content = JSON.parse(readFileSync(new URL(`../public/content/math-facts/lesson_0${n}.json`, import.meta.url)))
    const bank = factsFor(content)
    assert.equal(content.questions, 20)
    assert.equal(new Set(bank.map(f => f.key)).size, 66)
    for (const f of bank) {
      assert.equal(f.op, op)
      for (const value of [f.a, f.b, f.answer]) assert.ok(Number.isInteger(value) && value >= 0 && value <= 10)
      assert.equal(f.answer, op === '+' ? f.a + f.b : f.a - f.b)
    }
    assert.ok(bank.some(f => f.key === (op === '+' ? '7+3' : '10-7')))
    assert.ok(bank.some(f => f.key === (op === '+' ? '1+2' : '4-4')))
  }
})
