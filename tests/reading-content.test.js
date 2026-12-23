import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validatePassage, EM_DASH, evidenceSentences, isGraded, isNotSaid, sentenceText, WHY_WRONG } from '../src/lib/reading.js'

// Every reading passage must pass the validator at the level for its lesson
// number, and the library as a whole must keep the right answer from sitting
// in one place.
const DIR = new URL('../public/content/reading-2/', import.meta.url)
const lessonNumber = file => Number(file.match(/^lesson_(\d+)\.json$/)?.[1])
// Numeric order: lesson_100.json comes after lesson_99.json.
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort((a, b) => lessonNumber(a) - lessonNumber(b))
const read = file => ({ file, raw: readFileSync(new URL(file, DIR), 'utf8') })
const passages = files.map(read).map(({ file, raw }) => ({ file, raw, number: lessonNumber(file), content: JSON.parse(raw) }))

// Seeds may be split across files (seed_reading.sql, seed_reading_2.sql, ...).
const SCRIPTS = new URL('../scripts/', import.meta.url)
const seedFiles = readdirSync(SCRIPTS).filter(f => /^seed_reading.*\.sql$/.test(f) && f !== 'seed_reading_stories.sql').sort()
const seed = seedFiles.map(f => readFileSync(new URL(f, SCRIPTS), 'utf8')).join('\n')

// Level by lesson number: passages get longer and harder through the semester.
const LEVELS = [
  { through: 10, wordBand: [120, 200], lexileBand: [400, 550], questionCount: [5, 6] },
  { through: 30, wordBand: [140, 230], lexileBand: [420, 580], questionCount: [5, 6] },
  { through: 50, wordBand: [180, 280], lexileBand: [480, 620], questionCount: [5, 6] },
  { through: 70, wordBand: [220, 320], lexileBand: [520, 650], questionCount: [5, 7] },
  { through: 90, wordBand: [250, 350], lexileBand: [550, 680], questionCount: [5, 7] },
  // Top level, past the 90-passage semester (seed_reading_6.sql).
  { through: 120, wordBand: [250, 360], lexileBand: [580, 700], questionCount: [5, 7] },
]
export function levelFor(number) {
  const level = LEVELS.find(l => number <= l.through)
  if (!level) return null
  const { wordBand, lexileBand, questionCount } = level
  return { wordBand, lexileBand, questionCount, glossaryCount: [2, 4], coached: true }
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
  assert.deepEqual(levelFor(91).lexileBand, [580, 700])
  assert.deepEqual(levelFor(120).wordBand, [250, 360])
  assert.equal(levelFor(121), null)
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
  assert.deepEqual([...urls].sort(), [...files].sort())
  assert.equal(urls.length, files.length, 'each passage once')
  assert.match(seed, /'reading_passage'/)
  assert.match(seed, /'reading-2'/)
  for (const { content } of passages) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}'`), `seed has the title ${content.title}`)
})

// Lessons 91 to 120 aim at his habit of imagining facts, and at the skills
// that had no passages before: setting, predicting, and who is telling.
const top = passages.filter(p => p.number >= 91 && p.number <= 120)

test('lessons 91 to 120: thirty passages in a genre mix like the first ninety', () => {
  assert.equal(top.length, 30)
  const count = genres => top.filter(p => genres.includes(p.content.genre)).length
  assert.ok(count(['realistic']) >= 6, 'realistic stories')
  assert.ok(count(['informational']) >= 6, 'informational articles')
  assert.ok(count(['fable', 'folktale']) >= 3, 'fables and folktales')
  assert.ok(count(['poem']) >= 2, 'poems')
  assert.ok(count(['paired']) >= 2, 'paired texts')
  assert.ok(count(['play', 'drama']) >= 2, 'plays')
  assert.ok(top.some(p => /Texas|Dallas|Austin|San Antonio|Padre|Tyler|Big Bend/.test(p.raw)), 'Texas ties')
})

test('lessons 91 to 120: every passage has an "It does not say" question and a vocabulary question', () => {
  for (const { file, content } of top) {
    assert.ok(content.questions.some(q => q.type === 'in_text' && q.answer === 'not_said'), `${file}: an in_text question answered "It does not say"`)
    assert.ok(content.questions.some(q => q.type === 'vocab_context'), `${file}: a vocab_context question`)
  }
})

test('lessons 91 to 120: setting, predicting and point of view get real practice', () => {
  const questions = top.flatMap(p => p.content.questions.map(q => ({ ...q, number: p.number })))
  for (const skill of ['lit.setting', 'comp.predict', 'craft.point_of_view']) {
    const on = questions.filter(q => q.skill === skill)
    assert.ok(on.length >= 10, `${skill}: ${on.length} questions`)
    assert.ok(new Set(on.map(q => q.number)).size >= 8, `${skill} in at least 8 passages`)
  }
})

test('lessons 91 to 120: the right answer is not usually the longest choice', () => {
  const choice = top.flatMap(p => p.content.questions).filter(q => q.type === 'choice' || q.type === 'vocab_context')
  const longest = choice.filter(q => q.choices.every((c, i) => i === q.answer || c.length < q.choices[q.answer].length)).length
  assert.ok(longest <= choice.length * 0.5, `right answer longest in ${longest} of ${choice.length}`)
})

test('lessons 91 to 120: no title repeats a story from lessons 1 to 90', () => {
  const earlier = passages.filter(p => p.number <= 90).map(p => p.content.title.toLowerCase())
  const words = title => title.toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter(w => w.length > 3 && !['with', 'from', 'that', 'what', 'poem', 'article', 'text', 'texts', 'story', 'stories'].includes(w))
  for (const { file, content } of top) {
    assert.ok(!earlier.includes(content.title.toLowerCase()), `${file}: title already used`)
    for (const old of passages.filter(p => p.number <= 90)) {
      const shared = words(content.title).filter(w => words(old.content.title).includes(w))
      assert.ok(shared.length < 2, `${file} "${content.title}" looks like ${old.file} "${old.content.title}"`)
    }
  }
})

// The proof coach (lib/readingCoach.js) sends him back for a sentence, so
// every question must know which ones prove it. `coached: true` above checks
// that each evidence sentence exists and holds its key fact.
test('every graded question names real proof sentences, except "It does not say"', () => {
  for (const { file, content } of passages) for (const q of content.questions.filter(isGraded)) {
    const proof = evidenceSentences(q)
    if (isNotSaid(q)) { assert.deepEqual(proof, [], `${file} ${q.id}`); continue }
    assert.ok(proof.length >= 1 && proof.every(id => sentenceText(content.passage, id)), `${file} ${q.id}: ${proof}`)
  }
})

test('wrong choices carry the kind of slip they are', () => {
  const choice = passages.flatMap(p => p.content.questions.filter(q => q.type === 'choice').map(q => ({ ...q, file: p.file })))
  const tags = {}
  // Two are counting questions, where a wrong number is none of these kinds.
  assert.deepEqual(choice.filter(q => !q.why_wrong).map(q => `${q.file} ${q.id}`), ['lesson_57.json q5', 'lesson_58.json q5'])
  for (const q of choice.filter(q => q.why_wrong)) q.why_wrong.forEach((tag, i) => {
    assert.equal(tag === null, i === q.answer, `${q.file} ${q.id} choice ${i + 1}`)
    if (tag) tags[tag] = (tags[tag] || 0) + 1
  })
  for (const kind of WHY_WRONG) assert.ok(tags[kind] >= 10, `${kind}: ${tags[kind]}`)
})
