import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validatePassage, EM_DASH, evidenceRefs, isNotSaid, sentenceText, recallQuestions } from '../src/lib/reading.js'
import { isProofQuestion } from '../src/lib/readingCoach.js'
import { lessonKey } from '../src/lib/lessonKey.js'
import { paperQuestions, passagePages, questionPages, questionHeight, paragraphHeight } from '../src/lib/printables/literacy.js'
import { CONTENT_HEIGHT } from '../src/lib/printables/pages.js'

// Chapter Stories: six stories of five chapters. The same schema as reading-2,
// plus `series` (which chapter) and, from chapter 2 on, `recap`.
const DIR = new URL('../public/content/reading-stories/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const chapters = files.map((file, i) => { const raw = readFileSync(new URL(file, DIR), 'utf8'); return { file, raw, number: i + 1, content: JSON.parse(raw) } })
const stories = Map.groupBy ? [...Map.groupBy(chapters, c => c.content.series.title)] : [...chapters.reduce((m, c) => m.set(c.content.series.title, [...(m.get(c.content.series.title) || []), c]), new Map())]
const LEVEL = { wordBand: [220, 320], lexileBand: [450, 650], questionCount: [5, 6], glossaryCount: [3, 6], coached: true }

test('thirty chapters: six stories of five, in order', () => {
  assert.deepEqual(files, Array.from({ length: 30 }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
  assert.equal(stories.length, 6)
  for (const [title, list] of stories) assert.deepEqual(list.map(c => [c.content.series.chapter, c.content.series.of]), [1, 2, 3, 4, 5].map(n => [n, 5]), title)
  assert.ok(stories.some(([, list]) => list.every(c => c.content.genre === 'informational')), 'one true-to-life serial')
})

test('the level rises through the course', () => {
  const levels = chapters.map(c => c.content.lexile_estimate)
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b))
})

for (const { file, raw, content } of chapters) test(`${file} passes validatePassage and is a chapter`, () => {
  assert.deepEqual(validatePassage(content, LEVEL), [])
  assert.ok(!raw.includes(EM_DASH), 'no em dash')
  assert.ok(!/"(say|read_aloud|audio|audio_url|speak)"\s*:/.test(raw), 'nothing is read out loud')
  const { chapter } = content.series
  const { recap, questions } = content
  const proof = questions.filter(q => isProofQuestion(q) && !isNotSaid(q))
  assert.ok(proof.length >= 2, `${proof.length} "prove it" questions`)
  assert.ok(questions.some(isNotSaid), 'an "It does not say" question')

  const predict = questions.filter(q => q.predict)
  if (chapter < 5) {
    assert.equal(predict.length, 1, 'one prediction question')
    assert.equal(questions.at(-1), predict[0], 'it comes last')
    assert.equal(predict[0].skill, 'comp.predict')
    assert.match(predict[0].prompt, /Pick the one the clues point to\.$/)
    assert.ok(evidenceRefs(predict[0]).length >= 2, 'at least two clue sentences')
  } else {
    assert.equal(predict.length, 0)
    assert.equal(questions.at(-1).type, 'short_response', 'the last chapter ends with a writing invitation')
  }

  if (chapter === 1) assert.equal(recap, undefined, 'nothing has happened before chapter 1')
  else {
    const words = recap.text.join(' ').split(/\s+/).length
    assert.ok(words >= 35 && words <= 95, `recap has ${words} words`)
    assert.match(recap.prediction, /^The clues said .+\.$/)
    // The chapter opens with what came of it: in its first paragraphs.
    assert.match(recap.came_true, /^p[123]\.s\d+$/)
    assert.ok(sentenceText(content.passage, recap.came_true))
    const recall = recallQuestions(content)
    assert.ok(recall.length >= 2 && recall.length <= 3, `${recall.length} questions about earlier`)
    for (const q of recall) {
      assert.equal(q.type, 'choice')
      assert.equal(q.skill, 'comp.retell')
      assert.ok(Number.isInteger(q.answer) && q.choices[q.answer] && new Set(q.choices).size === q.choices.length)
      assert.equal(q.why_wrong.length, q.choices.length)
      assert.equal(q.why_wrong[q.answer], null)
      assert.ok(!questions.some(x => x.id === q.id), 'ids do not clash')
    }
  }
})

test('right answers move around and are not given away by length', () => {
  const choice = chapters.flatMap(c => [...recallQuestions(c.content), ...c.content.questions]).filter(q => q.choices)
  for (const at of [0, 1, 2]) {
    const n = choice.filter(q => q.answer === at).length
    assert.ok(n >= choice.length * 0.25 && n <= choice.length * 0.45, `answer ${at + 1}: ${n} of ${choice.length}`)
  }
  const longest = choice.filter(q => q.choices.every((c, i) => i === q.answer || c.length < q.choices[q.answer].length)).length
  assert.ok(longest <= choice.length * 0.4, `right answer longest in ${longest} of ${choice.length}`)
})

test('the parent view and the printed sheet work for every chapter', () => {
  for (const { file, content } of chapters) {
    const key = lessonKey(content)
    const headings = key.blocks.map(b => b.heading)
    assert.equal(headings.includes('The story so far'), content.series.chapter > 1, file)
    assert.doesNotMatch(JSON.stringify(key), /undefined|\[object|\bnull\b/, file)
    const qs = paperQuestions(content)
    assert.equal(qs.length, content.questions.length + recallQuestions(content).length, file)
    for (const part of passagePages(content.passage, CONTENT_HEIGHT, 'words')) assert.ok(part.length === 1 || part.reduce((sum, p) => sum + paragraphHeight(p.text), 0) <= CONTENT_HEIGHT, file)
    for (const page of questionPages(qs, CONTENT_HEIGHT)) assert.ok(page.reduce((sum, q) => sum + questionHeight(q), 0) <= CONTENT_HEIGHT, file)
    for (const q of qs) assert.doesNotMatch(q.prompt, /\bTap (the|a|on|it)\b/, `${file} ${q.prompt}`)
  }
})

test('the seed lists every chapter once, under its story, for children on a plan', () => {
  const seed = readFileSync(new URL('../scripts/seed_reading_stories.sql', import.meta.url), 'utf8')
  const rows = [...seed.matchAll(/\((\d+), '((?:[^']|'')+)', '\/content\/reading-stories\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(r => r[3]), files)
  rows.forEach((r, i) => {
    const { series, title } = chapters[i].content
    assert.equal(Number(r[1]), i + 1)
    assert.equal(r[2].replace(/''/g, "'"), `${series.title} ${series.chapter}: ${title}`)
  })
  assert.match(seed, /'reading_passage'/)
  assert.match(seed, /is_planned_child\(p\.id\)/)
})
