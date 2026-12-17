import test from 'node:test'
import assert from 'node:assert/strict'

import { generateItem, IMPLEMENTED, SKILLS, checkAnswer, answerLabel, hasSkill } from '../src/lib/mathgen/index.js'
import { DISPLAY_KINDS, ANSWER_TYPES, MIN_LEVEL, MAX_LEVEL, numberWords, expanded } from '../src/lib/mathgen/item.js'

const LEVELS = [1, 2, 3, 4]
const SEEDS = Array.from({ length: 200 }, (_, i) => i)
const EM_DASH = '\u2014'

// Built once: every skill x level x seed.
const ALL = []
for (const skill of IMPLEMENTED) for (const level of LEVELS) for (const seed of SEEDS) {
  ALL.push({ skill, level, seed, item: generateItem(skill, level, seed) })
}
const where = ({ skill, level, seed }) => `${skill} L${level} seed ${seed}`
const of = (skill, level) => ALL.filter((x) => x.skill === skill && (level === undefined || x.level === level))

// ---------- independent readers, written apart from the generators ----------

const WORD = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
function parseWords(text) {
  let total = 0, current = 0
  for (const w of text.replace(/-/g, ' ').split(/\s+/)) {
    if (w === 'hundred') current *= 100
    else if (w === 'thousand') { total += current * 1000; current = 0 }
    else if (w in WORD) current += WORD[w]
    else throw new Error(`unknown number word "${w}" in "${text}"`)
  }
  return total + current
}
const int = (s) => Number(String(s).replace(/,/g, ''))
// A number written any way the generators write one.
function valueOf(text) {
  if (/^[\d,]+$/.test(text)) return int(text)
  if (text.includes('+')) return text.split('+').reduce((s, p) => s + int(p.trim()), 0)
  if (/\d+ (hundred|ten|one)/.test(text)) {
    let v = 0
    for (const m of text.matchAll(/(\d+) (hundred|ten|one)s?\b/g)) v += Number(m[1]) * { hundred: 100, ten: 10, one: 1 }[m[2]]
    return v
  }
  return parseWords(text)
}
const digit = (n, p) => Math.floor(n / 10 ** p) % 10
const columns = (nums) => Math.max(...nums.map((n) => String(n).length))
function carries(addends) {
  let carry = 0, any = false
  for (let p = 0; p < columns(addends); p++) {
    const s = addends.reduce((t, n) => t + digit(n, p), 0) + carry
    if (s >= 10) any = true
    carry = Math.floor(s / 10)
  }
  return any
}
function borrows(top, bottom) {
  let borrow = 0, any = false
  for (let p = 0; p < columns([top, bottom]); p++) {
    if (digit(top, p) - borrow < digit(bottom, p)) { any = true; borrow = 1 } else borrow = 0
  }
  return any
}
const ev = (a, op, b) => (op === '+' ? a + b : a - b)
const FRACTION_WORDS = { half: 2, halves: 2, fourth: 4, fourths: 4, eighth: 8, eighths: 8 }
const parseFraction = (t) => { const [n, d] = t.split(' '); return { shaded: WORD[n], parts: FRACTION_WORDS[d] } }
const POLY = { triangle: 3, quadrilateral: 4, pentagon: 5, hexagon: 6, octagon: 8 }
const SOLID_NAMES = { sphere: 'sphere', cone: 'cone', cylinder: 'cylinder', cube: 'cube', rect_prism: 'rectangular prism', tri_prism: 'triangular prism' }
const FLAT_FACES = { sphere: 0, cone: 1, cylinder: 2, cube: 6, rect_prism: 6, tri_prism: 5 }
const parseClock = (t) => { const [h, m] = t.split(':').map(Number); return { hour: h, minute: m } }
const numbersIn = (text) => [...text.matchAll(/\d[\d,]*/g)].map((m) => int(m[0]))

// The right answer, worked out again from what the child is shown.
// Returns the expected `answer` value (or for choice items, the expected correct choice text or a check fn).
const VERIFY = {
  'pv.read'({ item, level }) {
    const d = item.display
    if (item.answerType === 'number') {
      const expected = d.kind === 'base_ten' ? d.hundreds * 100 + d.tens * 10 + d.ones : valueOf(d.text)
      assert.equal(item.answer, expected)
      assert.ok(item.answer <= (level >= 4 ? 1200 : 999) && item.answer >= (level === 1 ? 10 : 100))
      if (level === 1) assert.equal(d.kind, 'base_ten')
    } else {
      const n = int(d.text)
      assert.equal(valueOf(item.choices[item.answer].text), n)
      if (item.tags.form === 'pick_expanded') assert.equal(item.choices[item.answer].text, expanded(n))
      if (item.tags.form === 'pick_words') assert.equal(item.choices[item.answer].text, numberWords(n))
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.notEqual(c.text, item.tags.form === 'pick_words' ? numberWords(n) : expanded(n)) })
      assert.ok(level >= 3)
    }
  },
  'pv.compare'({ item, level }) {
    const a = valueOf(item.display.left.text), b = valueOf(item.display.right.text)
    assert.equal(item.answer, a > b ? '>' : a < b ? '<' : '=')
    const cap = level === 1 ? 99 : level === 2 ? 999 : 1200
    assert.ok(a <= cap && b <= cap, `${a} ${b} over ${cap}`)
    if (level === 1) assert.ok(a >= 10 && b >= 10)
  },
  'pv.order'({ item, level }) {
    const values = item.choices.map((c) => c.value)
    assert.equal(values.length, level >= 3 ? 4 : 3)
    assert.equal(new Set(values).size, values.length)
    const sorted = [...values].sort((x, y) => (item.display.direction === 'down' ? y - x : x - y))
    assert.deepEqual(item.answer, sorted)
    item.choices.forEach((c) => assert.equal(int(c.text), c.value))
    assert.notDeepEqual(values, item.answer, 'shown already in order')
    if (level < 4) assert.equal(item.display.direction, 'up')
    assert.ok(Math.max(...values) <= [99, 999, 999, 1200][level - 1])
  },
  'pv.more_less'({ item, level }) {
    const t = item.display.text
    let m = t.match(/^(10|100) (more|less) than ([\d,]+)$/)
    if (m) {
      assert.equal(item.answer, int(m[3]) + (m[2] === 'more' ? 1 : -1) * Number(m[1]))
      if (level === 1) { assert.equal(m[1], '10'); assert.equal(Math.floor(int(m[3]) / 100), Math.floor(item.answer / 100)) }
    } else {
      m = t.match(/^(10|100) (more|less) than \? is ([\d,]+)$/)
      assert.ok(m, t)
      assert.equal(level, 4)
      assert.equal(item.answer + (m[2] === 'more' ? 1 : -1) * Number(m[1]), int(m[3]))
    }
    assert.ok(item.answer >= 0 && item.answer <= (level === 1 ? 99 : level === 2 ? 999 : 1200))
  },
  'pv.number_line'({ item }) {
    const { start, end, step, labels, mark } = item.display
    assert.equal(item.answer, mark)
    assert.ok(mark > start && mark < end)
    assert.equal((mark - start) % step, 0)
    assert.ok(!labels.includes(mark))
    assert.ok(labels.includes(start) && labels.includes(end))
    assert.ok(end <= 1200)
  },
  'add2.no_regroup'({ item, level }) {
    const rows = item.display.rows
    assert.equal(item.answer, rows.reduce((s, n) => s + n, 0))
    assert.ok(!carries(rows), `${rows} carries`)
    assert.equal(rows.length, level === 3 ? 3 : 2)
    assert.ok(item.answer <= (level === 4 ? 1000 : 99))
  },
  'add2.regroup'({ item, level }) {
    const rows = item.display.rows
    assert.equal(item.answer, rows.reduce((s, n) => s + n, 0))
    assert.ok(carries(rows), `${rows} does not regroup`)
    assert.ok(rows.length >= 2 && rows.length <= 4)
    assert.ok(item.answer <= [99, 99, 199, 1000][level - 1])
    if (level <= 2) assert.ok(rows.every((n) => n < 100))
  },
  'sub2.no_regroup'({ item, level }) {
    const [top, bottom] = item.display.rows
    assert.equal(item.answer, top - bottom)
    assert.ok(item.answer > 0)
    assert.ok(!borrows(top, bottom), `${top} - ${bottom} borrows`)
    assert.ok(top <= (level <= 2 ? 99 : 999))
  },
  'sub2.regroup'({ item, level }) {
    const [top, bottom] = item.display.rows
    assert.equal(item.answer, top - bottom)
    assert.ok(item.answer > 0)
    assert.ok(borrows(top, bottom), `${top} - ${bottom} does not regroup`)
    assert.ok(top <= (level <= 2 ? 99 : 999))
  },
  'alg.missing'({ item, level }) {
    const parts = item.display.parts
    assert.equal(parts.filter((p) => p === null).length, 1)
    const filled = parts.map((p) => (p === null ? item.answer : p))
    const eq = filled.indexOf('=')
    const side = (s) => (s.length === 1 ? s[0] : ev(s[0], s[1], s[2]))
    assert.equal(side(filled.slice(0, eq)), side(filled.slice(eq + 1)))
    const max = level <= 2 ? 20 : 100
    assert.ok(filled.filter((p) => typeof p === 'number').every((n) => n >= 0 && n <= max))
  },
  'alg.even_odd'({ item, level }) {
    if (item.tags.ask === 'which') {
      const n = item.display.kind === 'pairs' ? item.display.count : int(item.display.text)
      assert.equal(item.choices[item.answer].text, n % 2 === 0 ? 'Even' : 'Odd')
      assert.ok(n <= (level >= 3 ? 40 : 20))
      if (level === 1) assert.equal(item.display.kind, 'pairs')
    } else {
      const want = item.tags.ask === 'even' ? 0 : 1
      const matching = item.choices.filter((c) => int(c.text) % 2 === want)
      assert.equal(matching.length, 1)
      assert.equal(int(item.choices[item.answer].text) % 2, want)
      assert.equal(level, 4)
    }
  },
  'alg.skip_count'({ item, level }) {
    const terms = item.display.terms.map((t) => (t === null ? item.answer : t))
    const step = terms[1] - terms[0]
    assert.ok(terms.every((t, i) => i === 0 || t - terms[i - 1] === step))
    assert.ok([2, 5, 10, 100].includes(Math.abs(step)))
    assert.equal(step, item.tags.step)
    if (level < 4) assert.ok(step > 0)
    if (level === 1) assert.ok([2, 10].includes(step))
    if (level <= 2) assert.ok(step !== 100)
  },
  'wp.add_sub'({ item, level }) {
    const [a, op, b, c] = item.tags.equation
    assert.equal(ev(a, op, b), c)
    const slot = { result: 3, change: 2, start: 0, difference: 2, bigger: 3, smaller: 3, whole: 3, part: 2 }[item.tags.unknown]
    assert.equal(item.answer, [a, null, b, c][slot])
    const known = [a, b, c].filter((_, i) => [0, 2, 3][i] !== slot)
    const shown = numbersIn(item.display.text)
    for (const k of known) assert.ok(shown.includes(k), `${k} not in "${item.display.text}"`)
    assert.ok(!shown.includes(item.answer) || known.includes(item.answer), 'answer printed in the story')
    assert.ok(Math.max(a, b, c) <= [20, 100, 100, 1000][level - 1])
    assert.ok(item.say && item.say.includes(item.display.question))
    if (level === 1) assert.equal(item.tags.unknown, 'result')
  },
  'wp.two_step'({ item, level }) {
    const [s1, s2] = item.tags.steps
    assert.equal(ev(s1[0], s1[1], s1[2]), s1[3])
    assert.equal(ev(s2[0], s2[1], s2[2]), s2[3])
    assert.ok(s2.slice(0, 3).includes(s1[3]), 'step two uses step one')
    assert.equal(item.answer, s2[3])
    assert.ok(item.answer > 0 && item.answer <= [20, 50, 100, 1000][level - 1])
    assert.ok(item.say)
  },
  'wp.equal_groups'({ item, level }) {
    const { groups, each, total, ask, operation } = item.tags
    assert.equal(groups * each, total)
    assert.equal(item.answer, { total, array: total, each, groups }[ask])
    assert.equal(operation, ask === 'total' || ask === 'array' ? 'mul' : 'div')
    const shown = numbersIn(item.display.story || item.display.text)
    assert.ok(shown.every((v) => [groups, each, total].includes(v)), `stray number in "${item.display.story || item.display.text}"`)
    if (ask === 'total' || ask === 'array') assert.ok(!shown.includes(total) || total === groups || total === each, 'total printed in the story')
    assert.ok(groups <= (level === 4 ? 10 : 6) && each <= (level >= 3 ? 10 : 5))
    if (level === 1) { assert.equal(ask, 'total'); assert.equal(item.display.kind, 'groups') }
  },
  'time.read'({ item, level }) {
    if (item.tags.ask === 'ampm') { assert.equal(level, 4); assert.ok(['a.m.', 'p.m.'].includes(item.choices[item.answer].text)); return }
    const { hour, minute } = item.display
    assert.ok(hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59)
    if (level === 1) assert.ok([0, 30].includes(minute))
    if (level === 2) assert.ok([0, 15, 30, 45].includes(minute))
    if (level === 3) assert.equal(minute % 5, 0)
    if (item.answerType === 'choice') {
      assert.deepEqual(parseClock(item.choices[item.answer].text), { hour, minute })
      for (const c of item.choices) { const t = parseClock(c.text); assert.ok(t.hour >= 1 && t.hour <= 12 && t.minute >= 0 && t.minute < 60, c.text) }
    } else assert.deepEqual(item.answer, { hour, minute })
  },
  'money.count'({ item, level }) {
    const coins = item.display.coins
    const total = coins.reduce((s, c) => s + c, 0)
    assert.ok(coins.every((c) => [1, 5, 10, 25].includes(c)))
    if (level === 1) assert.ok(!coins.includes(25))
    assert.ok(total <= [50, 99, 100, 100][level - 1])
    if (item.answerType === 'money') assert.equal(item.answer, total)
    else {
      assert.equal(item.choices[item.answer].text, `$${Math.floor(total / 100)}.${String(total % 100).padStart(2, '0')}`)
      assert.ok(item.choices.every((c) => /^\$\d+\.\d\d$/.test(c.text)))
    }
  },
  'meas.length'({ item, level }) {
    const { objects, max, unit } = item.display
    for (const o of objects) assert.ok(o.start >= 0 && o.length >= 1 && o.start + o.length <= max, JSON.stringify(o))
    if (objects.length === 2) {
      assert.equal(level, 4)
      assert.equal(item.answer, Math.abs(objects[0].length - objects[1].length))
      assert.ok(objects[0].length > objects[1].length)
    } else assert.equal(item.answer, objects[0].length)
    if (level === 1) assert.equal(unit, 'in')
    if (level === 2) assert.equal(unit, 'cm')
    if (level <= 2) assert.equal(objects[0].start, 0)
  },
  'data.graph'({ item, level }) {
    const { categories, ask, kind } = item.display
    assert.ok(categories.length >= 3 && categories.length <= 4)
    assert.ok(categories.every((c) => c.value >= 1 && c.value <= [8, 10, 10, 12][level - 1]))
    assert.ok(['bar_graph', 'pictograph'].includes(kind))
    const get = (label) => categories.find((c) => c.label === label).value
    switch (ask.type) {
      case 'count': assert.equal(item.answer, get(ask.a)); break
      case 'more': case 'fewer': assert.equal(item.answer, Math.abs(get(ask.a) - get(ask.b))); assert.ok(ask.type === 'more' ? get(ask.a) > get(ask.b) : get(ask.a) < get(ask.b)); break
      case 'total': assert.equal(item.answer, ask.labels.reduce((s, l) => s + get(l), 0)); break
      case 'most': case 'least': {
        const best = (ask.type === 'most' ? Math.max : Math.min)(...categories.map((c) => c.value))
        assert.equal(get(item.choices[item.answer].text), best)
        assert.equal(categories.filter((c) => c.value === best).length, 1)
        break
      }
      default: assert.fail(`unknown ask ${ask.type}`)
    }
  },
  'frac.name'({ item }) {
    const d = item.display
    if (item.tags.ask === 'bigger' || item.tags.ask === 'smaller') {
      const parts = parseFraction(item.choices[item.answer].text).parts
      const other = item.tags.parts.find((p) => p !== parts)
      assert.ok(item.tags.ask === 'bigger' ? parts < other : parts > other)
    } else if (item.tags.ask === 'whole') assert.equal(item.answer, d.parts)
    else if (item.answerType === 'number') { assert.equal(item.answer, d.shaded); assert.ok(d.shaded > d.parts && d.shaded < 2 * d.parts); assert.equal(d.wholes, 2) }
    else if (d) assert.deepEqual(parseFraction(item.choices[item.answer].text), { shaded: d.shaded, parts: d.parts })
    else {
      const right = item.choices[item.answer].display
      assert.equal(right.shaded, 1)
      assert.equal(right.parts, item.tags.parts)
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.ok(!(c.display.shaded === 1 && c.display.parts === item.tags.parts)) })
    }
    if (d) assert.ok([2, 4, 8].includes(d.parts))
  },
  'geo.shapes'({ item, level }) {
    const d = item.display
    if (d?.kind === 'solid') {
      if (item.answerType === 'choice') assert.equal(item.choices[item.answer].text, SOLID_NAMES[d.solid])
      else assert.equal(item.answer, FLAT_FACES[d.solid])
      assert.ok(level >= 3)
      return
    }
    if (item.answerType === 'number') {
      assert.equal(item.answer, d.sides)
      assert.ok(d.sides <= [6, 8, 12, 12][level - 1] && d.sides >= 3)
    } else assert.equal(POLY[item.choices[item.answer].text], item.tags.sides)
  },
}

// ---------- tests ----------

test('every skill named in the plan has a generator', () => {
  const planned = ['pv.read', 'pv.compare', 'pv.order', 'pv.more_less', 'pv.number_line', 'add2.no_regroup', 'add2.regroup',
    'sub2.no_regroup', 'sub2.regroup', 'alg.missing', 'alg.even_odd', 'alg.skip_count', 'wp.add_sub', 'wp.two_step',
    'wp.equal_groups', 'time.read', 'money.count', 'meas.length', 'data.graph', 'frac.name', 'geo.shapes']
  assert.deepEqual([...IMPLEMENTED].sort(), [...planned].sort())
  for (const s of planned) assert.ok(SKILLS[s].label && SKILLS[s].icon)
  assert.equal(MIN_LEVEL, 1)
  assert.equal(MAX_LEVEL, 4)
  assert.equal(hasSkill('nope.nothing'), false)
  assert.throws(() => generateItem('nope.nothing', 1, 1))
})

test('items are deterministic: same skill, level and seed give the same item', () => {
  for (const skill of IMPLEMENTED) for (const level of LEVELS) for (const seed of [0, 1, 99, 12345]) {
    assert.deepEqual(generateItem(skill, level, seed), generateItem(skill, level, seed))
  }
})

test('levels clamp, and different seeds give variety', () => {
  assert.equal(generateItem('pv.read', 9, 1).level, 4)
  assert.equal(generateItem('pv.read', 0, 1).level, 1)
  for (const skill of IMPLEMENTED) for (const level of LEVELS) {
    const distinct = new Set(of(skill, level).map(({ item }) => JSON.stringify([item.prompt, item.display, item.choices])))
    assert.ok(distinct.size >= 15, `${skill} L${level} only has ${distinct.size} different items in 200 seeds`)
  }
})

test('every item is well formed', () => {
  for (const x of ALL) {
    const { item, skill, level, seed } = x
    const at = where(x)
    assert.equal(item.id, `${skill}:${level}:${seed}`, at)
    assert.equal(item.skill, skill)
    assert.equal(item.level, level)
    assert.ok(typeof item.prompt === 'string' && item.prompt.length > 3, at)
    assert.ok(ANSWER_TYPES.includes(item.answerType), `${at} answerType ${item.answerType}`)
    assert.ok(typeof item.explanation === 'string' && item.explanation.length > 8, `${at} explanation`)
    assert.match(item.explanation, /^[A-Z0-9$]/, `${at} explanation starts lowercase`)
    assert.ok(item.display === null || DISPLAY_KINDS.includes(item.display.kind), `${at} display ${item.display?.kind}`)
    if (item.display === null) assert.ok(item.answerType === 'choice', `${at} has nothing to look at and no choices`)
    assert.ok(item.check && item.check.type, at)
    assert.ok(checkAnswer(item, item.answerType === 'number' || item.answerType === 'money' ? String(item.answer) : item.answer), `${at} its own answer does not check`)
    assert.ok(answerLabel(item) !== null || item.choices[item.answer].display, `${at} no answer label`)
    // Round-trips through JSON (items are data, not functions).
    assert.deepEqual(JSON.parse(JSON.stringify(item)), item, at)
  }
})

test('place names agree in number: 1 ten, 2 tens', () => {
  for (const x of ALL) {
    const raw = JSON.stringify(x.item)
    assert.ok(!/\b1 (hundreds|tens|ones)\b/.test(raw), `${where(x)}: ${raw.slice(0, 160)}`)
  }
})

test('no item text says undefined or NaN, and there are no em dashes', () => {
  for (const x of ALL) {
    const raw = JSON.stringify(x.item)
    assert.ok(!/undefined|NaN|\[object/.test(raw), `${where(x)}: ${raw.slice(0, 200)}`)
    assert.ok(!raw.includes(EM_DASH), `${where(x)} has an em dash`)
    for (const field of [x.item.prompt, x.item.explanation, x.item.say || '']) assert.ok(!/undefined|NaN/.test(field), where(x))
  }
})

test('choices hold the answer exactly once, and no two choices look the same', () => {
  for (const x of ALL) {
    const { item } = x
    if (!['choice', 'order'].includes(item.answerType)) { assert.equal(item.choices, undefined, where(x)); continue }
    assert.ok(Array.isArray(item.choices) && item.choices.length >= 2, where(x))
    const keys = item.choices.map((c) => JSON.stringify([c.text ?? null, c.display ?? null]))
    assert.equal(new Set(keys).size, keys.length, `${where(x)} duplicate choices ${keys}`)
    if (item.answerType === 'choice') {
      assert.ok(Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.choices.length, where(x))
      const right = keys[item.answer]
      assert.equal(keys.filter((k) => k === right).length, 1, where(x))
      assert.ok(item.choices.every((c) => c.text || c.display), where(x))
    }
  }
})

test('the stated answer matches an independent computation, for every skill at every level', () => {
  for (const skill of IMPLEMENTED) {
    assert.ok(VERIFY[skill], `no verifier for ${skill}`)
    for (const x of of(skill)) {
      try { VERIFY[skill](x) } catch (e) { e.message = `${where(x)}: ${e.message}\n${JSON.stringify(x.item)}`; throw e }
    }
  }
})

test('regroup generators always regroup and no_regroup generators never do', () => {
  for (const x of [...of('add2.regroup'), ...of('add2.no_regroup')]) {
    assert.equal(carries(x.item.display.rows), x.skill === 'add2.regroup', where(x))
    assert.equal(x.item.tags.regroup, x.skill === 'add2.regroup')
  }
  for (const x of [...of('sub2.regroup'), ...of('sub2.no_regroup')]) {
    const [top, bottom] = x.item.display.rows
    assert.equal(borrows(top, bottom), x.skill === 'sub2.regroup', where(x))
  }
})

test('word problems vary names, things and structures and tag them', () => {
  const add = of('wp.add_sub')
  const structures = new Set(add.map((x) => `${x.item.tags.structure}:${x.item.tags.unknown}`))
  assert.equal(structures.size, 11)
  assert.ok(new Set(add.map((x) => x.item.display.emoji)).size >= 10)
  assert.ok(new Set(add.map((x) => x.item.prompt.split(' ')[0])).size >= 15)
  for (const x of add) assert.ok(['add', 'sub'].includes(x.item.tags.operation))
  const groups = of('wp.equal_groups')
  assert.ok(groups.some((x) => x.item.tags.operation === 'mul') && groups.some((x) => x.item.tags.operation === 'div'))
  for (const x of of('wp.two_step', 4)) assert.ok(x.item.answer <= 1000)
})

test('answer checks grade responses the way the player sends them', () => {
  const num = generateItem('add2.regroup', 2, 5)
  assert.ok(checkAnswer(num, String(num.answer)))
  assert.ok(checkAnswer(num, num.answer))
  assert.ok(!checkAnswer(num, String(num.answer + 1)))
  assert.ok(!checkAnswer(num, ''))
  assert.ok(!checkAnswer(num, null))
  const time = generateItem('time.read', 3, 5)
  assert.ok(checkAnswer(time, { ...time.answer }))
  assert.ok(!checkAnswer(time, { hour: time.answer.hour, minute: (time.answer.minute + 5) % 60 }))
  const order = generateItem('pv.order', 2, 5)
  assert.ok(checkAnswer(order, [...order.answer]))
  assert.ok(!checkAnswer(order, [...order.answer].reverse()))
  const cmp = generateItem('pv.compare', 1, 5)
  assert.ok(checkAnswer(cmp, cmp.answer))
  assert.ok(!checkAnswer(cmp, cmp.answer === '<' ? '>' : '<'))
  const choice = generateItem('frac.name', 1, 5)
  assert.ok(checkAnswer(choice, choice.answer))
  assert.ok(!checkAnswer(choice, (choice.answer + 1) % choice.choices.length))
  assert.ok(!checkAnswer({}, 1))
})

test('word forms and expanded forms', () => {
  assert.equal(numberWords(406), 'four hundred six')
  assert.equal(numberWords(1152), 'one thousand one hundred fifty-two')
  assert.equal(numberWords(90), 'ninety')
  for (let n = 0; n <= 1200; n++) assert.equal(parseWords(numberWords(n)), n)
  assert.equal(expanded(1050), '1,000 + 50')
  assert.equal(expanded(345), '300 + 40 + 5')
})
