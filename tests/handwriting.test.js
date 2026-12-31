import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { lessonKey } from '../src/lib/lessonKey.js'
import { subjectForCourse } from '../src/lib/report.js'
import { practiceSet, resumeIndex } from '../src/lib/handwriting/course.js'

test('short manuscript lessons cover every digit and letter twice before mixed reviews', () => {
  const dir = new URL('../public/content/writing-print/', import.meta.url)
  const seed = readFileSync(new URL('../scripts/seed_handwriting.sql', import.meta.url), 'utf8')
  const files = readdirSync(dir).sort()
  assert.equal(files.length, 28)
  assert.equal(subjectForCourse('writing-print'), 'writing')
  const counts = new Map()
  for (const [index, file] of files.entries()) {
    const c = JSON.parse(readFileSync(new URL(file, dir)))
    const set = practiceSet(c)
    assert.ok(set && set.length <= 10)
    assert.equal(set, c.characters.repeat(c.rounds))
    if (index < 23) for (const ch of set) counts.set(ch, (counts.get(ch) || 0) + 1)
    assert.ok(seed.includes(`(${index + 1}, '${c.title}', '/content/writing-print/${file}')`))
    const key = lessonKey(c)
    assert.equal(key.kind, 'Handwriting')
    assert.equal(key.blocks[0].items.length, new Set(c.characters).size)
  }
  assert.equal(counts.size, 62)
  for (const ch of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') assert.equal(counts.get(ch), 2, ch)
})

test('invalid content and unrelated or damaged checkpoints cannot skip practice', () => {
  const content = { type: 'handwriting', characters: '14', rounds: 2 }
  assert.equal(practiceSet(null), null)
  for (const bad of [{ type: "other" }, { characters: '?' }, { rounds: 100 }, { rounds: 0 }, { characters: '' }, { rounds: 1.2 }])
    assert.equal(practiceSet({ ...content, ...bad }), null)
  const set = practiceSet(content)
  assert.equal(resumeIndex({ set, index: 2 }, set), 2)
  assert.equal(resumeIndex({ set, index: set.length }, set), set.length)
  for (const saved of [null, { set: '77', index: 1 }, { set, index: -1 }, { set, index: 2.3 }, { set, index: 5 }])
    assert.equal(resumeIndex(saved, set), 0)
})
