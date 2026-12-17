import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validatePassage, EM_DASH } from '../src/lib/reading.js'

// Every reading passage must pass the validator at the level for its lesson
// number, and the library as a whole must keep the right answer from sitting
// in one place.
const DIR = new URL('../public/content/reading-2/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const read = file => ({ file, raw: readFileSync(new URL(file, DIR), 'utf8') })
const lessonNumber = file => Number(file.match(/^lesson_(\d+)\.json$/)?.[1])
const passages = files.map(read).map(({ file, raw }) => ({ file, raw, number: lessonNumber(file), content: JSON.parse(raw) }))

// Seeds may be split across files (seed_reading.sql, seed_reading_2.sql, ...).
const SCRIPTS = new URL('../scripts/', import.meta.url)
const seedFiles = readdirSync(SCRIPTS).filter(f => /^seed_reading.*\.sql$/.test(f)).sort()
const seed = seedFiles.map(f => readFileSync(new URL(f, SCRIPTS), 'utf8')).join('\n')

// Level by lesson number: passages get longer and harder through the semester.
const LEVELS = [
  { through: 10, wordBand: [120, 200], lexileBand: [400, 550], questionCount: [5, 6] },
  { through: 30, wordBand: [140, 230], lexileBand: [420, 580], questionCount: [5, 6] },
  { through: 50, wordBand: [180, 280], lexileBand: [480, 620], questionCount: [5, 6] },
  { through: 70, wordBand: [220, 320], lexileBand: [520, 650], questionCount: [5, 7] },
  { through: 90, wordBand: [250, 350], lexileBand: [550, 680], questionCount: [5, 7] },
]
export function levelFor(number) {
  const level = LEVELS.find(l => number <= l.through)
  if (!level) return null
  const { wordBand, lexileBand, questionCount } = level
  return { wordBand, lexileBand, questionCount, glossaryCount: [2, 4] }
}

test('levelFor picks the band by lesson number', () => {
  assert.deepEqual(levelFor(1).wordBand, [120, 200])
  assert.deepEqual(levelFor(10).lexileBand, [400, 550])
  assert.deepEqual(levelFor(11).wordBand, [140, 230])
  assert.deepEqual(levelFor(30).lexileBand, [420, 580])
  assert.deepEqual(levelFor(31).wordBand, [180, 280])
  assert.deepEqual(levelFor(50).questionCount, [5, 6])
  assert.deepEqual(levelFor(51).questionCount, [5, 7])
  assert.deepEqual(levelFor(90).lexileBand, [550, 680])
  assert.equal(levelFor(91), null)
})

test('passages are lesson_01 to lesson_NN with no gaps, at least 30 of them', () => {
  assert.ok(files.length >= 30, `found ${files.length} passages`)
  assert.deepEqual(files, Array.from({ length: files.length }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
  assert.ok(levelFor(files.length), `no level is set for lesson ${files.length}`)
})

for (const { file, raw, number, content } of passages) {
  test(`${file} passes validatePassage at its level`, () => {
    assert.deepEqual(validatePassage(content, levelFor(number)), [])
    assert.ok(!raw.includes(EM_DASH), 'no em dash')
  })
}

test('titles are all different', () => {
  assert.equal(new Set(passages.map(p => p.content.title)).size, passages.length)
})

test('genre mix for lessons 1 to 10: 3 realistic, 2 fable or folktale, 3 informational, 1 poem, 1 how-to', () => {
  const first = passages.filter(p => p.number <= 10)
  const count = genres => first.filter(p => genres.includes(p.content.genre)).length
  assert.equal(count(['realistic']), 3)
  assert.equal(count(['fable', 'folktale']), 2)
  assert.equal(count(['informational']), 3)
  assert.equal(count(['poem']), 1)
  assert.equal(count(['how_to']), 1)
})

test('right answers move around and are not given away by length', () => {
  const choice = passages.flatMap(p => p.content.questions).filter(q => q.type === 'choice' || q.type === 'vocab_context')
  const positions = {}
  for (const q of choice) positions[q.answer] = (positions[q.answer] || 0) + 1
  for (const n of Object.values(positions)) assert.ok(n <= choice.length * 0.5, `answer positions ${JSON.stringify(positions)}`)
  assert.ok(Object.keys(positions).length >= 3)
  const longest = choice.filter(q => q.choices.every((c, i) => i === q.answer || c.length < q.choices[q.answer].length)).length
  assert.ok(longest <= choice.length * 0.6, `the right answer is the longest choice in ${longest} of ${choice.length}`)
  const inText = passages.flatMap(p => p.content.questions).filter(q => q.type === 'in_text')
  assert.ok(inText.some(q => q.answer === 'not_said'), 'some in_text answers are "It does not say"')
  assert.ok(inText.some(q => q.answer === 'no'), 'some in_text answers are "No"')
})

test('seed SQL (any scripts/seed_reading*.sql) points at every passage once, as reading_passage lessons', () => {
  const urls = [...seed.matchAll(/'\/content\/reading-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual([...urls].sort(), files)
  assert.match(seed, /'reading_passage'/)
  assert.match(seed, /'reading-2'/)
  for (const { content } of passages) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}'`), `seed has the title ${content.title}`)
})
