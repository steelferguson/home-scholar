import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

// Starter courses: every lesson file the seed SQL points at must load and be answerable.
const read = (course, file) => JSON.parse(readFileSync(new URL(`../public/content/${course}/${file}`, import.meta.url)))
const lessons = course => readdirSync(new URL(`../public/content/${course}/`, import.meta.url)).sort().map(file => read(course, file))
const seed = readFileSync(new URL('../scripts/seed_starter_courses.sql', import.meta.url), 'utf8')

test('every content_url in the seed exists', () => {
  const urls = [...seed.matchAll(/'\/content\/([\w-]+)\/(lesson_\d+\.json)'/g)]
  assert.equal(urls.length, 14)
  for (const [, course, file] of urls) assert.ok(read(course, file))
})
test('Easy Math sets add 0 to 5, ten questions', () => {
  for (const lesson of lessons('easy-math')) assert.deepEqual([lesson.type, lesson.operation, lesson.max, lesson.questions], ['math_practice', 'addition', 5, 10])
})
test('Easy Spanish: three choices, the answer is the prompt', () => {
  for (const lesson of lessons('spanish-easy')) for (const q of lesson.questions) {
    if (q.type === 'match-pairs') { assert.equal(new Set(q.pairs.map(p => p.emoji)).size, q.pairs.length); continue }
    assert.equal(q.choices.length, 3)
    assert.equal(q.choices[q.answer].label, q.prompt_es)
    assert.equal(new Set(q.choices.map(c => c.emoji)).size, 3)
  }
})
test('Sight Words: all 87 Dolch grade 1 and 2 words, each asked once with two other words', () => {
  const all = lessons('sight-words')
  const asked = all.flatMap(lesson => lesson.questions.map(q => q.word))
  assert.equal(asked.length, 87)
  assert.equal(new Set(asked).size, 87)
  for (const lesson of all) {
    assert.equal(lesson.lang, 'en')
    for (const q of lesson.questions) {
      assert.equal(q.type, 'sight-word')
      assert.equal(q.choices.length, 3)
      assert.equal(new Set(q.choices).size, 3)
      assert.ok(q.choices.includes(q.word))
    }
  }
})
