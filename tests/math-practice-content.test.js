import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validateLesson, lessonEntries } from '../src/lib/mathgen/lesson.js'
import { buildSkillSet } from '../src/lib/mathgen/session.js'
import { IMPLEMENTED } from '../src/lib/mathgen/index.js'

// Every Math Practice lesson must name skills that have generators, at levels
// they support, and the seed SQL must publish every file.
const DIR = new URL('../public/content/math-practice/', import.meta.url)
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()
const lessons = files.map((file) => {
  const raw = readFileSync(new URL(file, DIR), 'utf8')
  return { file, raw, content: JSON.parse(raw) }
})
const seed = readFileSync(new URL('../scripts/seed_math_practice.sql', import.meta.url), 'utf8')

test('40 to 50 lessons, numbered lesson_01 up with no gaps', () => {
  assert.ok(files.length >= 40 && files.length <= 50, `${files.length} lessons`)
  assert.deepEqual(files, files.map((_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
})

for (const { file, raw, content } of lessons) {
  test(`${file} is a valid skill_practice lesson`, () => {
    assert.deepEqual(validateLesson(content), [])
    assert.equal(lessonEntries(content).unknown.length, 0)
    assert.ok(!raw.includes('\u2014'), 'no em dash')
    const items = buildSkillSet(content, 1)
    assert.equal(items.length, content.questions ?? 10)
  })
}

test('titles are distinct and kid sized', () => {
  const titles = lessons.map((l) => l.content.title)
  assert.equal(new Set(titles).size, titles.length)
  for (const t of titles) assert.ok(t.length <= 40, t)
})

test('every generator is practiced somewhere in the course', () => {
  const used = new Set(lessons.flatMap((l) => lessonEntries(l.content).ready.map((e) => e.skill)))
  for (const skill of IMPLEMENTED) assert.ok(used.has(skill), `${skill} has no lesson`)
})

test('a skill is never taught above a level it has not met below, except in the challenge set', () => {
  const seen = {}
  for (const { file, content } of lessons) {
    for (const { skill, level } of lessonEntries(content).ready) {
      const prev = seen[skill] || 0
      if (!/Challenge/.test(content.title)) assert.ok(level <= prev + 1, `${file}: ${skill} jumps from level ${prev} to ${level}`)
      seen[skill] = Math.max(prev, level)
    }
  }
})

test('the seed SQL publishes every lesson file with its title, as skill_practice', () => {
  assert.match(seed, /'math-practice', 'Math Practice'/)
  assert.match(seed, /'skill_practice'/)
  assert.match(seed, /ON CONFLICT/)
  assert.match(seed, /'kids'/)
  assert.ok(!/CONSTRAINT/i.test(seed), 'the seed must not touch the lesson_type check constraint')
  assert.match(seed, /course_assignments/)
  lessons.forEach(({ file, content }, i) => {
    const row = `(${i + 1}, '${content.title.replace(/'/g, "''")}', '/content/math-practice/${file}')`
    assert.ok(seed.includes(row), `seed is missing ${row}`)
  })
  const rows = seed.match(/\/content\/math-practice\/lesson_\d+\.json/g)
  assert.equal(rows.length, files.length)
  assert.ok(!seed.includes('\u2014'))
})
