import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validateWritingPrompt, GENRES, EM_DASH } from '../src/lib/writing.js'

// 36 writing prompts, two a week for 18 weeks, genres following plan section 5,
// then extra prompts for skills the weekly ones do not cover: sentence
// building (write.sentences) and making a piece better (write.revise).
const DIR = new URL('../public/content/writing-2/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const prompts = files.map(file => { const raw = readFileSync(new URL(file, DIR), 'utf8'); return { file, raw, content: JSON.parse(raw) } })
const seed = ['seed_grammar_writing.sql', 'seed_grammar_writing_2.sql'].map(f => readFileSync(new URL(`../scripts/${f}`, import.meta.url), 'utf8')).join('\n')
const weekly = prompts.slice(0, 36)
const extra = prompts.slice(36)

test('42 prompts, lesson_01 to lesson_42', () => {
  assert.deepEqual(files, Array.from({ length: 42 }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
})

for (const { file, raw, content } of prompts) {
  test(`${file} passes validateWritingPrompt`, () => {
    assert.deepEqual(validateWritingPrompt(content), [])
    assert.ok(!raw.includes(EM_DASH), 'no em dash')
    assert.ok(content.planner && content.checklist, 'has its own planner and checklist')
    assert.ok(content.goal, 'says how much to write')
  })
}

test('two prompts a week, in week order', () => {
  weekly.forEach(({ content }, i) => assert.equal(content.week, Math.floor(i / 2) + 1, `prompt ${i + 1}`))
  assert.equal(new Set(prompts.map(p => p.content.title)).size, prompts.length)
})

test('extra prompts: sentence building, then making it better, in the weeks of their unit', () => {
  const map = JSON.parse(readFileSync(new URL('../public/content/skills/grade2.json', import.meta.url), 'utf8'))
  const unitWeeks = skill => map.units.find(u => u.skills.includes(skill)).weeks.split('-').map(Number)
  const sentences = extra.filter(p => p.content.skill === 'write.sentences')
  const revise = extra.filter(p => p.content.skill === 'write.revise')
  assert.equal(sentences.length + revise.length, extra.length)
  assert.ok(sentences.length >= 3 && revise.length >= 3)
  for (const { file, content } of extra) {
    const [from, to] = unitWeeks(content.skill)
    assert.ok(content.week >= from && content.week <= to, `${file}: week ${content.week}`)
  }
  for (const { content } of sentences) { assert.equal(content.genre, 'sentences'); assert.ok(content.examples?.length, `${content.title} shows examples`) }
  const joins = sentences.find(p => /join/i.test(p.content.title))
  assert.ok(joins?.content.draft, 'a combining prompt with sentences to join')
  assert.ok(sentences.some(p => /where|when|how/.test(p.content.prompt) && p.content.planner.some(b => b.label === 'Where?')), 'expanding with where, when, how')
  for (const { content } of revise) {
    assert.equal(content.genre, 'revise')
    assert.ok(content.draft || content.revise === 'own', `${content.title}: something to make better`)
    assert.ok(content.checklist.length >= 4, 'a revising checklist')
  }
  assert.ok(revise.some(p => p.content.revise === 'own'), 'he revises his own earlier piece')
  assert.ok(revise.some(p => p.content.draft), 'he revises a given weak draft')
})

test('genres follow the semester plan', () => {
  const genreOf = week => weekly.filter(p => p.content.week === week).map(p => p.content.genre)
  for (const week of [1, 2, 3, 4]) assert.deepEqual(genreOf(week), ['story', 'story'], `week ${week}: stories`)
  for (const week of [5, 6]) assert.deepEqual(genreOf(week), ['informational', 'informational'], `week ${week}: informational`)
  assert.ok([11, 12].flatMap(genreOf).filter(g => g === 'poem').length >= 2, 'poetry in weeks 11 and 12')
  assert.ok([13, 14].flatMap(genreOf).includes('letter') && [13, 14].flatMap(genreOf).includes('thank-you note'), 'letters and a thank-you note in weeks 13 and 14')
  assert.ok([13, 14].flatMap(genreOf).includes('opinion'), 'persuasive writing in weeks 13 and 14')
  assert.ok(genreOf(15).concat(genreOf(16)).includes('how-to'))
  assert.ok(weekly.filter(p => p.content.week === 17).every(p => p.content.skill === 'write.research'), 'research mini project in week 17')
  assert.ok(weekly.some(p => p.content.week === 18 && p.content.skill === 'write.reflection'), 'reflection in week 18')
  for (const genre of GENRES) assert.ok(prompts.some(p => p.content.genre === genre), `uses ${genre}`)
  assert.ok(prompts.some(p => /grandparent|Grandma|Grandpa/.test(p.content.prompt)), 'a real letter to a grandparent')
})

test('seed SQL points at every prompt, as writing_prompt lessons in writing-2', () => {
  const urls = [...seed.matchAll(/'\/content\/writing-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls.sort(), files)
  assert.match(seed, /'writing_prompt'/); assert.match(seed, /'writing-2', 'Writing'/)
  for (const { content } of prompts) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}'`), content.title)
  assert.match(seed, /'kids'/)
})
