import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validatePassage, EM_DASH } from '../src/lib/reading.js'

// Every reading passage must pass the validator, and the batch as a whole must
// mix genres and keep the right answer from sitting in one place.
const DIR = new URL('../public/content/reading-2/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const read = file => ({ file, raw: readFileSync(new URL(file, DIR), 'utf8') })
const passages = files.map(read).map(({ file, raw }) => ({ file, raw, content: JSON.parse(raw) }))
const seed = readFileSync(new URL('../scripts/seed_reading.sql', import.meta.url), 'utf8')

// Batch 1 (January): 120 to 200 words, about 400L to 550L, 5 or 6 questions.
const BATCH_1 = { wordBand: [120, 200], lexileBand: [400, 550], questionCount: [5, 6], glossaryCount: [2, 4] }

test('ten passages, lesson_01 to lesson_10', () => {
  assert.deepEqual(files, Array.from({ length: 10 }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
})

for (const { file, raw, content } of passages) {
  test(`${file} passes validatePassage`, () => {
    assert.deepEqual(validatePassage(content, BATCH_1), [])
    assert.ok(!raw.includes(EM_DASH), 'no em dash')
  })
}

test('genre mix: 3 realistic, 2 fable or folktale, 3 informational, 1 poem, 1 how-to', () => {
  const count = genres => passages.filter(p => genres.includes(p.content.genre)).length
  assert.equal(count(['realistic']), 3)
  assert.equal(count(['fable', 'folktale']), 2)
  assert.equal(count(['informational']), 3)
  assert.equal(count(['poem']), 1)
  assert.equal(count(['how_to']), 1)
  assert.equal(new Set(passages.map(p => p.content.title)).size, 10)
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

test('seed SQL points at every passage, as reading_passage lessons', () => {
  const urls = [...seed.matchAll(/'\/content\/reading-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls.sort(), files)
  assert.match(seed, /'reading_passage'/)
  assert.match(seed, /'reading-2'/)
  for (const { content } of passages) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}'`), `seed has the title ${content.title}`)
})
