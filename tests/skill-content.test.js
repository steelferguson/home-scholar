// Every skill id lesson content carries is known to the skill map, and the
// committed map's sources match what scripts/link_content_sources.mjs links.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import {
  contentSkillIds, linkContentSources, linkGeneratorSources, skillOwners, expandResults, validateSkillMap, sourceRoleFor, SKILL_ID,
} from '../src/lib/skills.js'

const contentDir = new URL('../public/content/', import.meta.url)
const map = JSON.parse(readFileSync(new URL('skills/grade2.json', contentDir), 'utf8'))
const lessons = []
for (const course of readdirSync(contentDir).sort()) {
  if (course === 'skills' || !statSync(new URL(`${course}/`, contentDir)).isDirectory()) continue
  for (const file of readdirSync(new URL(`${course}/`, contentDir)).filter(f => /^lesson_\d+\.json$/.test(f))) {
    lessons.push({ course, lesson_number: Number(file.match(/\d+/)[0]), content: JSON.parse(readFileSync(new URL(`${course}/${file}`, contentDir), 'utf8')) })
  }
}
lessons.sort((a, b) => (a.course < b.course ? -1 : a.course > b.course ? 1 : a.lesson_number - b.lesson_number))

test('every "skill" id in every content JSON resolves in the map (id or alias)', () => {
  const owners = skillOwners(map)
  const unknown = []
  let checked = 0
  for (const { course, lesson_number, content } of lessons) for (const id of contentSkillIds(content)) {
    checked++
    if (!owners.has(id)) unknown.push(`${course} ${lesson_number}: ${id}`)
  }
  assert.ok(checked > 500, `scanned ${checked} ids`)
  assert.deepEqual(unknown, [])
})

test('the committed map is linked: rerunning the linker changes nothing', () => {
  const generated = linkGeneratorSources(map, lessons)
  const { map: linked, linked: count, unknown } = linkContentSources(generated.map, lessons)
  assert.equal(generated.linked, 0, 'run node scripts/link_content_sources.mjs')
  assert.equal(count, 0, 'run node scripts/link_content_sources.mjs')
  assert.deepEqual(unknown, [])
  assert.deepEqual(linked, map)
})

test('every content course is reachable from the path, with canonical ids the database accepts', () => {
  const courses = new Set(map.skills.flatMap(s => s.sources).map(s => s.course).filter(Boolean))
  for (const course of ['grammar-2', 'math-ideas', 'math-practice', 'money-smart', 'reading-2', 'science-2', 'social-2', 'word-work-2', 'writing-2'])
    assert.ok(courses.has(course), course)
  for (const course of ['mind-quest', 'typing-1']) assert.ok(!courses.has(course), `${course} stays off the map (enrichment)`)
  for (const skill of map.skills) assert.match(skill.id, SKILL_ID)
  // Science and social studies use the course's own ids (hyphens become underscores).
  for (const { course, content } of lessons) if (course === 'science-2' || course === 'social-2') {
    for (const id of contentSkillIds(content)) assert.deepEqual(skillOwners(map).get(id), [id.replace(/-/g, '_')], id)
  }
  // math-ideas lessons 18 to 52 are concept sources of the skills they teach.
  for (let n = 18; n <= 52; n++) {
    const lesson = lessons.find(l => l.course === 'math-ideas' && l.lesson_number === n)
    for (const id of contentSkillIds(lesson.content)) for (const target of skillOwners(map).get(id)) {
      assert.ok(map.skills.find(s => s.id === target).sources.some(s => s.course === 'math-ideas' && s.lesson_number === n && s.role === 'concept'), `${target} math-ideas ${n}`)
    }
  }
})

test('contentSkillIds finds skill and skills at any depth', () => {
  assert.deepEqual(contentSkillIds({
    type: 'word_work', skill: 'b.top', skills: ['a.list', 7, { skill: 'c.nested' }],
    activities: [{ skill: 'spell.pattern', words: [{ word: 'x', skill: 'spell.hfw' }] }], questions: [{ skill: 'a.list' }, { other: 1 }],
  }), ['a.list', 'b.top', 'c.nested', 'spell.hfw', 'spell.pattern'])
  assert.deepEqual(contentSkillIds(null), [])
  assert.equal(sourceRoleFor({ type: 'visual' }), 'concept')
  assert.equal(sourceRoleFor({ type: 'quiz_game' }), 'practice')
})

test('linkContentSources: aliases, roles, concept first, unknown ids, idempotent', () => {
  const small = {
    units: [{ id: 'u', subject: 'math', title: 'U', skills: ['m.one', 'm.two', 'm.three'] }],
    skills: [
      { id: 'm.one', name: 'One', description: 'x', subject: 'math', strand: 's', prereqs: [], aliases: ['m.uno', 'm.both'], sources: [{ course: 'p', lesson_number: 1, role: 'practice' }] },
      { id: 'm.two', name: 'Two', description: 'x', subject: 'math', strand: 's', prereqs: [], aliases: ['m.both'], sources: [{ generator: 'm.two', level: 1, role: 'practice', course: 'p', lesson_number: 2 }] },
      { id: 'm.three', name: 'Three', description: 'x', subject: 'math', strand: 's', prereqs: [], sources: [] },
    ],
  }
  const input = [
    { course: 'p', lesson_number: 2, content: { type: 'skill_practice', skill: 'm.two', level: 1 } },
    { course: 'v', lesson_number: 1, content: { type: 'visual', skills: ['m.uno'], steps: [{ type: 'quiz', skill: 'm.uno' }] } },
    { course: 'v', lesson_number: 2, content: { type: 'visual', steps: [{ type: 'quiz', skill: 'm.both' }] } },
    { course: 'q', lesson_number: 3, content: { type: 'quiz_game', questions: [{ skill: 'm.three' }, { skill: 'm.nope' }] } },
  ]
  const { map: out, linked, unknown } = linkContentSources(small, input)
  assert.equal(linked, 4)
  assert.deepEqual(unknown, [{ id: 'm.nope', course: 'q', lesson_number: 3 }])
  const sources = id => out.skills.find(s => s.id === id).sources
  assert.deepEqual(sources('m.one'), [
    { course: 'v', lesson_number: 1, role: 'concept' }, { course: 'v', lesson_number: 2, role: 'concept' }, { course: 'p', lesson_number: 1, role: 'practice' },
  ], 'alias resolves, concept sources come first')
  assert.deepEqual(sources('m.two'), [{ course: 'v', lesson_number: 2, role: 'concept' }, small.skills[1].sources[0]], 'a linked generator source is not doubled')
  assert.deepEqual(sources('m.three'), [{ course: 'q', lesson_number: 3, role: 'practice' }])
  assert.equal(small.skills[0].sources.length, 1, 'the input map is not changed')
  assert.deepEqual(validateSkillMap(out), [])
  assert.equal(linkContentSources(out, input).linked, 0)
  // An alias shared by two skills credits both when reporting too.
  assert.deepEqual(expandResults(small, [{ skill: 'm.both', correct: 1, attempts: 2 }]).map(r => r.skill), ['m.one', 'm.two'])
})
