import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { chunk, rowsOf, paginateRows, CONTENT_HEIGHT, parseSeed, newSeed } from '../src/lib/printables/pages.js'
import { mathSheet, mathProblems, problemSize, keyAnswer, paperPrompt, pictureWords, MAX_PROBLEMS } from '../src/lib/printables/math.js'
import { factSheet, factGrid, factPool, pickFacts, MAD_MINUTE } from '../src/lib/printables/facts.js'
import { spellingWeek, spellingLessons, handwritingRows, handwritingPages, wrapWords, charsPerLine, paperQuestions, questionPages, questionHeight, passagePages, paragraphHeight, SPELLING_WEEKS, READING_PASSAGES, lessonFile } from '../src/lib/printables/literacy.js'
import { planWeek, personalEntries } from '../src/lib/printables/plan.js'
import { IMPLEMENTED, generateItem } from '../src/lib/mathgen/index.js'
import { checkAnswer } from '../src/lib/mathgen/item.js'
import { DEFAULT_PLAN } from '../src/lib/dailyPlan.js'

const json = path => JSON.parse(readFileSync(new URL(`../public${path}`, import.meta.url)))
const emDash = '\u2014'

test('chunk and pagination never split a row and keep order', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(chunk([], 3), [[]])
  const sizes = [{ span: 1, height: 2 }, { span: 2, height: 3 }, { span: 1, height: 1 }, { span: 1, height: 2.5 }, { span: 1, height: 4 }]
  const rows = rowsOf(sizes)
  assert.deepEqual(rows.map(r => r.cells), [[0], [1], [2, 3], [4]])
  assert.deepEqual(rows.map(r => r.height), [2, 3, 2.5, 4])
  const pages = paginateRows(rows, 6)
  assert.deepEqual(pages.map(p => p.map(r => r.cells)), [[[0], [1]], [[2, 3]], [[4]]])
})

test('seeds parse and stay in range', () => {
  assert.equal(parseSeed('4821'), 4821)
  assert.equal(parseSeed('0'), null)
  assert.equal(parseSeed('x'), null)
  assert.equal(newSeed(() => 0), 1000)
  assert.equal(newSeed(() => 0.99999), 9999)
})

test('every skill and level fits a page, with a key answer that grades right', () => {
  for (const skill of IMPLEMENTED) for (const level of [1, 2, 3, 4]) for (let seed = 0; seed < 40; seed++) {
    const item = generateItem(skill, level, seed)
    const size = problemSize(item)
    assert.ok([1, 2].includes(size.span), `${item.id} span`)
    assert.ok(size.height > 0.9 && size.height < CONTENT_HEIGHT / 2, `${item.id} height ${size.height}`)
    const key = keyAnswer(item)
    assert.ok(key && !key.includes('undefined') && !key.includes(emDash), `${item.id} key ${key}`)
    assert.ok(!paperPrompt(item).includes(emDash))
  }
})

test('newer displays get their own paper size and picture choices are named in the key', () => {
  const seen = new Set()
  for (const skill of IMPLEMENTED) for (const level of [1, 2, 3, 4]) for (let seed = 0; seed < 40; seed++) {
    const item = generateItem(skill, level, seed)
    const kind = item.display?.kind
    if (['area', 'compose', 'estimate'].includes(kind)) {
      seen.add(kind)
      assert.ok(problemSize(item).height >= 2.4, `${item.id} ${kind} has room for its picture`)
    }
    if (item.answerType === 'choice' && item.choices.some(c => c.display)) {
      seen.add('picture choices')
      for (const c of item.choices) if (c.display) assert.ok(pictureWords(c.display), `${item.id} names a ${c.display.kind} choice`)
      assert.match(keyAnswer(item), /^[a-f]\) \S/, `${item.id} key ${keyAnswer(item)}`)
    }
  }
  assert.deepEqual([...seen].sort(), ['area', 'compose', 'estimate', 'picture choices'])
  assert.equal(pictureWords({ kind: 'solid', solid: 'rect_prism' }), 'rectangular prism')
  assert.equal(pictureWords({ kind: 'fraction', parts: 8, shaded: 0, unequal: true }), '8 unequal parts')
})

test('every newer skill fills a sheet at every level without wasting paper', () => {
  const NEW = ['money.notation', 'add2.multi', 'meas.estimate', 'meas.area', 'geo.solids', 'geo.compose', 'frac.compare', 'fin.earn', 'fin.save_spend', 'fin.bank', 'fin.borrow', 'fin.producers']
  for (const skill of NEW) {
    assert.ok(IMPLEMENTED.includes(skill), skill)
    for (const level of [1, 2, 3, 4]) {
      // A scene is only a label, so its problems still differ by their choices.
      const sheet = mathSheet([{ skill, level }], 12, 77)
      assert.equal(sheet.items.length, 12, `${skill} L${level}`)
      for (const page of sheet.pages) assert.ok(page.reduce((sum, row) => sum + row.height, 0) <= CONTENT_HEIGHT + 1e-9)
      sheet.items.forEach((item, i) => assert.ok(sheet.keyPages.flat()[i].answer.trim(), `${skill} L${level} key ${i + 1}`))
    }
  }
  // Short word choices under a half-width picture keep it half width.
  const cut = generateItem('geo.compose', 3, 1)
  if (cut.answerType === 'choice') assert.equal(problemSize(cut).span, 1)
  // Four numbers stacked to add: three rows of them on a page.
  const four = mathSheet([{ skill: 'add2.multi', level: 4 }], 12, 77)
  assert.ok(four.pages[0].length >= 3, `add2.multi L4 rows on page 1: ${four.pages[0].length}`)
})

test('a math sheet is a pure function of its settings and seed', () => {
  const entries = [{ skill: 'add2.regroup', level: 2 }, { skill: 'time.read', level: 3 }, { skill: 'money.count', level: 1 }]
  const a = mathSheet(entries, 12, 77)
  const b = mathSheet(entries, 12, 77)
  const c = mathSheet(entries, 12, 78)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a.items.map(i => i.id), c.items.map(i => i.id))
  assert.equal(a.items.length, 12)
  assert.equal(a.title, 'Mixed math practice')
  // Every problem lands on a page exactly once, numbered 1..n in order.
  const numbers = a.pages.flat().flatMap(row => row.cells.map(cell => cell.number))
  assert.deepEqual(numbers, Array.from({ length: 12 }, (_, i) => i + 1))
  for (const page of a.pages) assert.ok(page.reduce((sum, row) => sum + row.height, 0) <= CONTENT_HEIGHT + 1e-9)
  // The key matches the problems it was printed with.
  const key = a.keyPages.flat()
  assert.equal(key.length, 12)
  a.pages.flat().flatMap(r => r.cells).forEach(cell => assert.equal(key[cell.number - 1].answer, keyAnswer(cell.item)))
  for (const item of a.items) {
    const response = item.answerType === 'choice' ? item.answer : item.answer
    assert.ok(checkAnswer(item, response), `${item.id} answer grades right`)
  }
})

test('a sheet never prints the same problem twice', () => {
  for (const seed of [1, 5, 9]) {
    const items = mathProblems([{ skill: 'frac.name', level: 1 }, { skill: 'alg.even_odd', level: 1 }, { skill: 'time.read', level: 1 }], 21, seed)
    const keys = items.map(i => JSON.stringify([i.prompt, i.display]) + (i.display ? '' : i.choices.map(c => c.text).sort().join()))
    assert.equal(new Set(keys).size, keys.length, `seed ${seed}`)
  }
})

test('math sheets clamp the count and drop unknown skills', () => {
  assert.equal(mathProblems([{ skill: 'pv.read', level: 9 }], 500, 1).length, MAX_PROBLEMS)
  assert.equal(mathProblems([{ skill: 'pv.read', level: 1 }], 1, 1).length, 4)
  assert.deepEqual(mathProblems([{ skill: 'no.such', level: 1 }], 10, 1), [])
  assert.deepEqual(mathSheet([], 10, 1).pages, [])
  assert.equal(mathSheet([{ skill: 'pv.read', level: 1 }], 10, 1).title, 'Read Big Numbers')
})

test('fact sheets: pools, seeded order, mad minute on one page, key matches', () => {
  assert.equal(factPool('add').length, 100)
  assert.ok(factPool('add20').every(f => f.answer <= 20 && f.answer >= 10))
  assert.ok(factPool('times', [3]).every(f => f.a === 3 || f.b === 3))
  assert.ok(factPool('divide', [5]).every(f => f.b === 5))
  const picked = pickFacts(factPool('times', [2]), 50, 9)
  assert.equal(picked.length, 50)
  for (let i = 1; i < picked.length; i++) assert.notEqual(picked[i].key, picked[i - 1].key)
  const sheet = factSheet({ set: 'add20', count: 40, seed: 5 })
  assert.deepEqual(sheet, factSheet({ set: 'add20', count: 40, seed: 5 }))
  assert.equal(sheet.facts.length, 40)
  assert.deepEqual(sheet.pages.map(p => p.length), [30, 10])
  assert.deepEqual(sheet.keyPages.flat().map(f => f.answer), sheet.facts.map(f => f.answer))
  for (const f of sheet.facts) assert.equal(f.op === '+' ? f.a + f.b : f.a - f.b, f.answer)
  const mad = factSheet({ set: 'times', tables: [5], layout: 'mad', seed: 2 })
  assert.equal(mad.pages.length, 1)
  assert.equal(mad.facts.length, MAD_MINUTE)
  assert.match(mad.title, /^Mad minute: Times tables \(5\)/)
})

test('fact grid: blank, some and full', () => {
  const blank = factGrid({ kind: 'addition', fill: 'blank' })
  assert.equal(blank.rows.length, 11)
  assert.ok(blank.shown.flat().every(s => !s))
  assert.ok(factGrid({ fill: 'full' }).shown.flat().every(Boolean))
  const some = factGrid({ kind: 'multiplication', fill: 'some', seed: 3 })
  const n = some.shown.flat().filter(Boolean).length
  assert.ok(n > 15 && n < 80, `some shown: ${n}`)
  assert.deepEqual(some, factGrid({ kind: 'multiplication', fill: 'some', seed: 3 }))
  assert.equal(some.rows[3][4].label, '12')
})

test('every spelling week has ten words with dictation sentences', () => {
  const files = readdirSync(new URL('../public/content/word-work-2/', import.meta.url)).filter(f => f.endsWith('.json'))
  assert.equal(files.length, SPELLING_WEEKS * 2)
  for (let week = 1; week <= SPELLING_WEEKS; week++) {
    const [check] = spellingLessons(week)
    const list = spellingWeek(json(lessonFile('word-work-2', check)))
    assert.equal(list.week, week)
    assert.equal(list.words.length, 10, `week ${week}`)
    assert.ok(list.words.every(w => w.word && w.sentence), `week ${week} sentences`)
  }
  assert.equal(spellingWeek({ activities: [{ kind: 'sort' }] }), null)
})

test('handwriting rows trace then copy, and wrap whole words', () => {
  assert.deepEqual(wrapWords('The dog ran to the big red barn', 12), ['The dog ran', 'to the big', 'red barn'])
  assert.deepEqual(wrapWords('', 10), [])
  const max = charsPerLine()
  assert.ok(max >= 20 && max <= 32, `chars per line ${max}`)
  const rows = handwritingRows({ source: 'sentence', text: 'I like to read books about sharks and space.' })
  assert.ok(rows.length >= 4 && rows.length % 2 === 0)
  rows.forEach((row, i) => assert.equal(row.trace === null, i % 2 === 1))
  assert.ok(rows.filter(r => r.trace).every(r => r.trace.length <= max))
  const letters = handwritingRows({ source: 'letters', text: 'Aa Bb' })
  assert.equal(letters.length, 4)
  assert.match(letters[0].trace, /^Aa {2}Aa/)
  const words = handwritingRows({ source: 'words', words: ['rain', 'wait', 'paint'] })
  assert.deepEqual(words.filter(r => r.trace).map(r => r.trace), ['rain rain   wait wait', 'paint paint'])
  const long = handwritingRows({ source: 'words', words: ['because', 'birthday', 'elephant'] })
  assert.deepEqual(long.filter(r => r.trace).map(r => r.trace), ['because because', 'birthday birthday', 'elephant elephant'])
  const pages = handwritingPages(Array.from({ length: 25 }, () => ({ trace: null })), CONTENT_HEIGHT)
  assert.ok(pages.length >= 2 && pages.every(p => p.length <= pages[0].length))
})

test('every reading passage prints its questions with an answer for each', () => {
  const files = readdirSync(new URL('../public/content/reading-2/', import.meta.url)).filter(f => f.endsWith('.json'))
  assert.equal(files.length, READING_PASSAGES)
  for (let n = 1; n <= READING_PASSAGES; n++) {
    const content = json(lessonFile('reading-2', n))
    const qs = paperQuestions(content)
    assert.equal(qs.length, content.questions.length, `passage ${n}`)
    const parts = passagePages(content.passage, CONTENT_HEIGHT, 'words to know')
    assert.deepEqual(parts.flat(), content.passage, `passage ${n} keeps every paragraph in order`)
    for (const part of parts) assert.ok(part.length === 1 || part.reduce((sum, p) => sum + paragraphHeight(p.text), 0) <= CONTENT_HEIGHT, `passage ${n} part fits`)
    const pages = questionPages(qs, CONTENT_HEIGHT)
    assert.deepEqual(pages.flat(), qs, `passage ${n} keeps every question in order`)
    for (const page of pages) assert.ok(page.reduce((sum, q) => sum + questionHeight(q), 0) <= CONTENT_HEIGHT, `passage ${n} page fits`)
    for (const q of qs) {
      assert.ok(q.answer && !q.answer.includes('undefined'), `passage ${n} q${q.n}`)
      assert.ok(!/\bTap (the|a|on|it)\b/.test(q.prompt), `passage ${n} q${q.n} still says tap: ${q.prompt}`)
      if (q.kind === 'underline') assert.match(q.answer, /^Underline: [A-Z"]/, `passage ${n} evidence`)
    }
  }
  const seq = paperQuestions({ passage: [], questions: [{ id: 'q1', type: 'sequence', prompt: 'Order.', items: ['A', 'B', 'C'] }] })[0]
  // The printed order with the key's numbers puts the items back in order.
  const numbers = seq.answer.replace(/ \(.*$/, '').split(', ').map(Number)
  const back = []
  seq.items.forEach((item, i) => { back[numbers[i] - 1] = item })
  assert.deepEqual(back, ['A', 'B', 'C'])
  assert.deepEqual(paperQuestions({ questions: [{ type: 'mystery' }] }), [])
})

test('the default plan prints as a seven-day checklist', () => {
  const rows = planWeek(DEFAULT_PLAN)
  assert.ok(!rows.some(r => r.label === 'Getting started'), 'the once-only check is left out')
  const facts = rows.find(r => r.label === 'Math Facts')
  assert.equal(facts.times, 4)
  assert.equal(facts.cells[0], 'Math Facts x 4')
  const words = rows.find(r => r.cells[0] === 'Word Work')
  assert.deepEqual(words.cells.slice(0, 5), ['Word Work', 'Grammar', 'Word Work', 'Writing', 'Grammar'])
  const enrich = rows.find(r => r.cells[0] === 'Science')
  assert.deepEqual(enrich.cells.slice(0, 5), ['Science', 'Science', 'Social Studies', 'Social Studies', 'Mind Quest, Typing or Spanish Quest'], 'Friday names the group that takes turns')
  const reading = rows.find(r => r.cells[0] === 'Reading Detective')
  assert.deepEqual(reading.cells.slice(0, 5), ['Reading Detective', 'Reading', 'Reading Detective', 'Reading', 'Reading Detective'])
  assert.ok(rows.some(r => r.offline && r.cells[0] === 'Read a real book for 20 minutes'))
  assert.ok(rows.every(r => r.cells.length === 7))
})

test('personalized practice picks math skills in progress and fails soft', () => {
  const map = { skills: [
    { id: 'pv.read', subject: 'math' }, { id: 'add2.regroup', subject: 'math' }, { id: 'time.read', subject: 'math' },
    { id: 'facts.add.within10', subject: 'math' }, { id: 'comp.inference', subject: 'reading' }, { id: 'money.count', subject: 'math' },
  ] }
  const progress = {
    'pv.read': { state: 'mastered', next_review: '2027-01-04' },
    'add2.regroup': { state: 'learning' },
    'time.read': { state: 'practicing' },
    'facts.add.within10': { state: 'practicing' },
    'comp.inference': { state: 'practicing' },
    'money.count': { state: 'mastered', next_review: '2027-03-01' },
  }
  assert.deepEqual(personalEntries(map, progress, '2027-01-05'), [
    { skill: 'time.read', level: 2, reason: 'practicing' },
    { skill: 'pv.read', level: 3, reason: 'review' },
    { skill: 'add2.regroup', level: 1, reason: 'learning' },
  ])
  assert.deepEqual(personalEntries(map, null, '2027-01-05'), [])
  assert.deepEqual(personalEntries(null, progress, '2027-01-05'), [])
})
