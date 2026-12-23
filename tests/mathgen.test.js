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

// ---------- the newer skills (money.notation to fin.*) ----------

const centsOf = (t) => (t.startsWith('$') ? Math.round(Number(t.slice(1)) * 100) : t.endsWith('¢') ? Number(t.slice(0, -1)) : NaN)
const UNIT_INCHES = { inches: 1, feet: 12, yards: 36, centimeters: 0.3937, meters: 39.37 }
// Usual lengths, in inches, written apart from the generator's table.
const USUAL_INCHES = { crayon: [3, 5, 3.5], pencil: [6, 8, 7], spoon: [5, 8], key: [1.5, 3], banana: [6, 9], toothbrush: [6, 8],
  door: [72, 90], bed: [60, 84], car: [150, 200], 'school bus': [400, 540], giraffe: [180, 220], couch: [72, 96],
  'paper clip': [1, 1.5], book: [8, 11], 'swimming pool': [800, 1000] }
const usualOk = (name, n, unit) => {
  const [lo, hi] = USUAL_INCHES[name.replace(/^an? /, '')]
  const v = n * UNIT_INCHES[unit]
  return v >= lo * 0.75 && v <= hi * 1.3
}
const parseAmount = (t) => { const m = t.match(/^(\d+) (\w+)$/); return { n: Number(m[1]), unit: { inch: 'inches', foot: 'feet', yard: 'yards', centimeter: 'centimeters', meter: 'meters' }[m[2]] || m[2] } }
const polyArea = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y }, 0)) / 2
// Corners of a polygon, leaving out points that sit on a straight side.
const corners = (pts) => pts.filter((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
  return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1
})
const SIDES = { triangle: 3, square: 4, rectangle: 4, quadrilateral: 4, pentagon: 5, hexagon: 6 }
const isRect = (pts) => pts.length === 4 && pts.every((p, i) => {
  const a = pts[(i + 3) % 4], b = pts[(i + 1) % 4]
  return Math.abs((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) < 1
})
const isSquare = (pts) => isRect(pts) && Math.abs(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) - Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])) < 1
const pieceIs = (pts, word) => (word === 'triangle' ? corners(pts).length === 3 : word === 'square' ? isSquare(pts) : word === 'rectangle' ? isRect(pts) && !isSquare(pts) : false)
// "2 triangles", "a square and a rectangle" -> the list of piece names.
const partList = (t) => (/^\d/.test(t) ? Array(Number(t.split(' ')[0])).fill(t.split(' ')[1].replace(/s$/, '')) : t.split(' and ').map((x) => x.replace(/^an? /, '')))
const SOLID_FACTS = { sphere: { rolls: true, flat: 0 }, cone: { rolls: true, flat: 1 }, cylinder: { rolls: true, flat: 2 },
  cube: { rolls: false, flat: 6, edges: 12, vertices: 8 }, rect_prism: { rolls: false, flat: 6, edges: 12, vertices: 8 }, tri_prism: { rolls: false, flat: 5, edges: 9, vertices: 6 } }
const SHAPED_LIKE = { 'soup can': 'cylinder', 'soccer ball': 'sphere', basketball: 'sphere', globe: 'sphere', 'ice cream cone': 'cone', 'party hat': 'cone',
  'number cube': 'cube', 'ice cube': 'cube', 'cereal box': 'rect_prism', brick: 'rect_prism', tent: 'tri_prism', 'cheese wedge': 'tri_prism', drum: 'cylinder', candle: 'cylinder' }
const dollarsIn = (t) => [...t.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]))
const centsIn = (t) => [...t.matchAll(/(\d+)¢/g)].map((m) => Number(m[1]))
const choiceText = (item) => item.choices[item.answer].text
// The dollar numbers in a story, worked out from the words around them.
function solveDollarStory(item) {
  const t = item.display.text, q = item.display.question
  const nums = dollarsIn(t)
  let m
  if ((m = t.match(/earns \$(\d+) for each [\w ']+?(?:\.| and) \S+(?: \S+)*? (\d+) /))) {
    const earned = Number(m[1]) * Number(m[2])
    const spent = t.match(/spends \$(\d+)/)
    return spent ? earned - Number(spent[1]) : earned
  }
  if ((m = t.match(/saves \$(\d+) every week/)) && /after (\d+) weeks/.test(q)) return Number(m[1]) * Number(q.match(/after (\d+) weeks/)[1])
  if (/wants .* costs \$(\d+)\. .* saves \$(\d+) every week/.test(t)) { const [price, each] = nums; return price / each }
  if (/wants .* costs/.test(t)) { const [price, saved] = nums; return price - saved }
  if (/spends \$\d+ and saves the rest/.test(t)) return nums[0] - nums[1]
  if (/in the bank/.test(t)) {
    let bal = nums[0]
    for (const step of t.matchAll(/(deposits|deposit of|withdraws) \$(\d+)/g)) bal += (step[1] === 'withdraws' ? -1 : 1) * Number(step[2])
    return bal
  }
  if (/pays back \$(\d+) every week/.test(t)) return nums[0] / nums[1]
  if (/extra/.test(t)) return nums[0] + nums[1]
  if (/has paid back/.test(t)) return nums[0] - nums[1]
  throw new Error(`cannot read "${t}"`)
}

Object.assign(VERIFY, {
  'money.notation'({ item, level }) {
    const t = item.tags.total
    if (level === 1) {
      assert.equal(parseWords(item.display.text.replace(/ cents?$/, '')), t)
      assert.equal(choiceText(item), `${t}¢`)
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.ok(c.text.startsWith('$') || centsOf(c.text) !== t, c.text) })
    } else if (level === 2) {
      assert.equal(centsOf(item.display.text), t)
      assert.match(choiceText(item), /^\$0\.\d\d$/)
      assert.equal(centsOf(choiceText(item)), t)
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.notEqual(centsOf(c.text), t, c.text) })
    } else if (level === 3) {
      assert.equal(item.answer, centsOf(item.display.text))
      assert.ok(item.answer >= 1 && item.answer <= 100)
    } else {
      const a = centsOf(item.display.left.text), b = centsOf(item.display.right.text)
      assert.ok([item.display.left.text, item.display.right.text].some((x) => x.startsWith('$')) && [item.display.left.text, item.display.right.text].some((x) => x.endsWith('¢')))
      assert.equal(item.answer, a > b ? '>' : a < b ? '<' : '=')
    }
  },
  'add2.multi'({ item, level }) {
    const nums = item.display.kind === 'vertical' ? item.display.rows : item.display.parts.filter((p) => typeof p === 'number')
    assert.equal(item.answer, nums.reduce((s, n) => s + n, 0))
    assert.equal(nums.length, level <= 2 ? 3 : 4)
    assert.ok(nums.every((n) => n >= 10 && n <= 99), `${nums} not all two-digit`)
    assert.ok(item.answer <= [99, 150, 250, 300][level - 1])
    if (level === 1) assert.ok(!carries(nums))
    if (level === 2 || level === 3) assert.ok(carries(nums))
    if (level === 4) {
      assert.equal(item.display.kind, 'equation')
      // Two pairs whose ones digits make ten.
      const [a, b, c, d] = nums
      assert.ok((a + c) % 10 === 0 && (b + d) % 10 === 0, `${nums}`)
    }
  },
  'meas.estimate'({ item, level }) {
    if (level === 1) {
      const n = item.display.length
      assert.equal(choiceText(item), `about ${n}`)
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.ok(Math.abs(Number(c.text.split(' ')[1]) - n) >= 2, c.text) })
      return
    }
    if (level === 2 || level === 3) {
      const name = item.display.text
      const right = parseAmount(choiceText(item))
      assert.ok(usualOk(name, right.n, right.unit), `${name} ${choiceText(item)}`)
      item.choices.forEach((c, i) => { if (i !== item.answer) { const w = parseAmount(c.text); assert.ok(!usualOk(name, w.n, w.unit), `${name}: ${c.text} is also sensible`) } })
      if (level === 2) assert.ok(item.choices.every((c) => parseAmount(c.text).unit === right.unit))
      if (level === 3) assert.ok(item.choices.every((c) => parseAmount(c.text).n === right.n))
      return
    }
    const SIZE = { 'paper clips': 1.3, pencils: 7, inches: 1, feet: 12, yards: 36, centimeters: 0.39, meters: 39.4, cubes: 0.8, rods: 8 }
    if (item.tags.ask === 'who') {
      const m = item.prompt.match(/^(\w+) measures .* in ([\w ]+)\. (\w+) measures it in ([\w ]+)\. Who gets the (bigger|smaller) number\?$/)
      assert.ok(m, item.prompt)
      const [, p, u1, q, u2, which] = m
      const more = SIZE[u1] < SIZE[u2] ? p : q
      assert.equal(choiceText(item), which === 'bigger' ? more : (more === p ? q : p))
    } else {
      const m = item.prompt.match(/is (\d+) ([\w ]+?) long\. In ([\w ]+), is the number more or less than (\d+)\?$/)
      assert.ok(m, item.prompt)
      assert.equal(choiceText(item), `${SIZE[m[3]] < SIZE[m[2]] ? 'More' : 'Less'} than ${m[1]}`)
    }
  },
  'meas.area'({ item, level }) {
    const d = item.display
    if (d.kind === 'story') {
      const [rows, cols] = numbersIn(d.text)
      assert.equal(item.answer, rows * cols)
      assert.equal(level, 4)
      return
    }
    const count = (s) => s.rows * s.cols
    if (item.answerType === 'number') {
      assert.equal(d.shapes.length, 1)
      assert.equal(item.answer, count(d.shapes[0]))
      assert.equal(d.shapes[0].fill, level === 3 ? 'edges' : 'all')
      assert.ok(item.answer <= [20, 30, 30][level - 1])
    } else {
      const [A, B] = d.shapes.map(count)
      assert.notEqual(A, B)
      const want = /more/.test(item.prompt) ? (A > B ? 'A' : 'B') : (A < B ? 'A' : 'B')
      assert.equal(choiceText(item), want)
    }
  },
  'geo.solids'({ item, level }) {
    const ask = item.tags.ask
    if (ask === 'rolls' || ask === 'no_roll') {
      const right = item.choices[item.answer].display.solid
      assert.equal(SOLID_FACTS[right].rolls, ask === 'rolls')
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.equal(SOLID_FACTS[c.display.solid].rolls, ask !== 'rolls') })
    } else if (ask === 'name') assert.equal(choiceText(item), SOLID_NAMES[item.display.solid])
    else if (ask === 'thing') assert.equal(choiceText(item), SOLID_NAMES[SHAPED_LIKE[item.display.text.replace(/^an? /, '')]])
    else if (ask === 'clue') {
      const solid = Object.keys(SOLID_NAMES).find((k) => SOLID_NAMES[k] === choiceText(item))
      const f = SOLID_FACTS[solid]
      const t = item.tags.clue
      if (/no flat faces/.test(t)) assert.equal(f.flat, 0)
      const flat = t.match(/(\d+) flat face/)
      if (flat) assert.equal(f.flat, Number(flat[1]))
      const v = t.match(/(\d+) vertices/)
      if (v) assert.equal(f.vertices, Number(v[1]))
      const e = t.match(/(\d+) edges/)
      if (e) assert.equal(f.edges, Number(e[1]))
      if (/square/.test(t) && /Every face/.test(t)) assert.equal(solid, 'cube')
      if (/not squares/.test(t)) assert.equal(solid, 'rect_prism')
      if (/circle/.test(t)) assert.ok(f.rolls)
      assert.equal(level, 4)
    } else if (ask === 'face_shape') {
      const FACES = { tri_prism: { triangles: 2, rectangles: 3 }, cube: { squares: 6 }, cylinder: { circles: 2 }, cone: { circles: 1 } }
      const m = item.prompt.match(/are (\w+)\?$/)
      assert.equal(item.answer, FACES[item.display.solid][m[1]])
    } else {
      const f = SOLID_FACTS[item.display.solid]
      assert.equal(item.answer, ask === 'faces' ? f.flat : f[ask])
      assert.equal(level, 3)
    }
    // A cube is a rectangular prism: never both as choices.
    const texts = (item.choices || []).map((c) => c.text)
    assert.ok(!(texts.includes('cube') && texts.includes('rectangular prism')), texts.join(', '))
  },
  'geo.compose'({ item, level }) {
    const d = item.display
    const outline = d.outline
    const sides = corners(outline).length
    const total = d.pieces.reduce((s, p) => s + polyArea(p.points), 0)
    assert.ok(Math.abs(total - polyArea(outline)) < 1, `pieces cover ${total}, whole is ${polyArea(outline)}`)
    if (item.tags.ask === 'count') {
      assert.equal(item.answer, d.pieces.length)
      const kind = item.prompt.match(/How many (\w+) make/)[1]
      if (kind !== 'pieces') assert.ok(d.pieces.every((p) => pieceIs(p.points, kind.replace(/s$/, ''))), kind)
    } else if (item.tags.ask === 'whole') {
      const name = choiceText(item)
      assert.equal(SIDES[name], sides)
      if (name === 'square') assert.ok(isSquare(corners(outline)))
      if (name === 'rectangle') assert.ok(isRect(corners(outline)) && !isSquare(corners(outline)))
      if (name === 'quadrilateral') assert.ok(!isRect(corners(outline)))
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.ok(SIDES[c.text] !== sides, `${c.text} is also right`) })
    } else if (item.tags.ask === 'parts') {
      assert.equal(d.mode, 'cut')
      const want = partList(choiceText(item)).sort()
      const have = d.pieces.map((p) => ['triangle', 'square', 'rectangle'].find((w) => pieceIs(p.points, w))).sort()
      assert.deepEqual(have, want)
      item.choices.forEach((c, i) => {
        if (i === item.answer) return
        const list = partList(c.text)
        // A wrong choice must really be wrong, even reading a square as a rectangle.
        const ok = (pts, w) => pieceIs(pts, w) || (w === 'rectangle' && isRect(pts))
        const match = (words, left) => !words.length || left.some((p, k) => ok(p.points, words[0]) && match(words.slice(1), left.filter((_, j) => j !== k)))
        const fits = list.length === d.pieces.length && match(list, d.pieces)
        assert.ok(!fits, `${c.text} also fits`)
      })
    } else {
      assert.equal(item.answer, sides)
      assert.equal(level, 4)
    }
    if (d.mode === 'apart') assert.equal(level, 4)
  },
  'frac.compare'({ item, level }) {
    const ask = item.tags.ask
    if (level <= 2) {
      const parts = level === 1 ? item.choices.map((c) => c.display.parts) : item.choices.map((c) => parseFraction(c.text).parts)
      const right = parts[item.answer]
      const other = parts.find((p, i) => i !== item.answer)
      assert.ok(ask === 'bigger' ? right < other : right > other)
      return
    }
    if (level === 3) {
      const right = item.choices[item.answer].display
      assert.equal(right.parts, item.tags.parts)
      assert.ok(!right.unequal)
      assert.ok(item.choices.some((c) => c.display.unequal && c.display.parts === item.tags.parts), 'no unequal non-example')
      item.choices.forEach((c, i) => { if (i !== item.answer) assert.ok(c.display.unequal || c.display.parts !== item.tags.parts) })
      return
    }
    if (ask === 'order') {
      const sorted = item.choices.map((c) => parseFraction(c.text).parts).sort((a, b) => (item.tags.up ? b - a : a - b))
      assert.deepEqual(item.answer, sorted)
      return
    }
    const m = item.display.text.match(/(\w+) \w+ one (\w+) of one\. (\w+) \w+ one (\w+) of the other/)
    assert.ok(m, item.display.text)
    const [, p, f1, q, f2] = m
    const big = FRACTION_WORDS[f1] < FRACTION_WORDS[f2] ? p : q
    assert.equal(choiceText(item), ask === 'more' ? big : (big === p ? q : p))
  },
  'fin.earn'({ item, level }) {
    if (level === 1) { assert.match(choiceText(item), /Selling|for pay|for a neighbor/); return }
    if (level === 4) {
      const [pay, payB] = dollarsIn(item.display.text)
      const counts = [...item.display.text.matchAll(/(?:goes on|rakes|washes|for|sells) (\d+) /g)].map((m) => Number(m[1]))
      const a = pay * counts[0], b = payB * counts[1]
      assert.notEqual(a, b)
      assert.equal(choiceText(item), a > b ? item.choices[0].text : item.choices[1].text)
      return
    }
    const t = item.display.text
    const pay = dollarsIn(t)[0]
    const times = Number(t.match(/(?:goes on|rakes|washes|for|sells) (\d+) /)[1])
    const spent = t.match(/spends \$(\d+)/)
    assert.equal(item.answer, pay * times - (spent ? Number(spent[1]) : 0))
    assert.ok(item.answer > 0)
  },
  'fin.save_spend'({ item, level }) {
    if (level === 1) { assert.equal(choiceText(item), /piggy bank|savings jar|later/.test(item.prompt) ? 'Saving' : 'Spending'); return }
    assert.equal(item.answer, solveDollarStory(item))
    assert.ok(Number.isInteger(item.answer) && item.answer > 0)
  },
  'fin.bank'({ item, level }) {
    if (level === 1) { assert.equal(choiceText(item), /puts|adds|to the bank to keep/.test(item.prompt) ? 'Deposit' : 'Withdrawal'); return }
    assert.equal(item.answer, solveDollarStory(item))
    // Never below $1 along the way.
    const nums = dollarsIn(item.display.text)
    let bal = nums[0]
    for (const step of item.display.text.matchAll(/(deposits|deposit of|withdraws) \$(\d+)/g)) { bal += (step[1] === 'withdraws' ? -1 : 1) * Number(step[2]); assert.ok(bal >= 1 && bal <= 100) }
  },
  'fin.borrow'({ item, level }) {
    if (level === 1) {
      const [, lender, borrower] = item.prompt.match(/^(\w+) lets (\w+) use/)
      assert.equal(choiceText(item), item.tags.ask === 'borrower' ? borrower : lender)
      return
    }
    if (level === 2) { assert.equal(choiceText(item), /never|loses|breaks|forgets|says it was a gift/.test(item.prompt) ? 'Not responsible' : 'Responsible'); return }
    assert.equal(item.answer, solveDollarStory(item))
    assert.ok(Number.isInteger(item.answer) && item.answer > 0)
  },
  'fin.producers'({ item, level }) {
    if (level === 1) { assert.equal(choiceText(item), /to sell|sells/.test(item.prompt) ? 'Producer' : 'Consumer'); return }
    if (level === 2) {
      const wantProd = /producer/.test(item.prompt)
      item.choices.forEach((c, i) => assert.equal(/to sell|sells/.test(c.text) === wantProd, i === item.answer, c.text))
      return
    }
    const t = item.display.text
    const c = centsIn(t)
    const count = t.match(/makes (\d+) /)
    assert.equal(item.answer, count ? c[0] * Number(count[1]) : c.reduce((s, n) => s + n, 0))
    assert.ok(item.answer <= 100)
  },
})

// ---------- tests ----------

test('every skill named in the plan has a generator', () => {
  const planned = ['pv.read', 'pv.compare', 'pv.order', 'pv.more_less', 'pv.number_line', 'add2.no_regroup', 'add2.regroup',
    'sub2.no_regroup', 'sub2.regroup', 'alg.missing', 'alg.even_odd', 'alg.skip_count', 'wp.add_sub', 'wp.two_step',
    'wp.equal_groups', 'time.read', 'money.count', 'meas.length', 'data.graph', 'frac.name', 'geo.shapes',
    'money.notation', 'add2.multi', 'meas.estimate', 'meas.area', 'geo.solids', 'geo.compose', 'frac.compare',
    'fin.earn', 'fin.save_spend', 'fin.bank', 'fin.borrow', 'fin.producers']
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

test('story problems read right: 1 is, on the shelf', () => {
  for (const x of of('wp.add_sub')) {
    const text = `${x.item.display.text} ${x.item.display.question}`
    assert.doesNotMatch(text, /(^|\D)1 are /, where(x))
    assert.doesNotMatch(text, /in the shelf/, where(x))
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
