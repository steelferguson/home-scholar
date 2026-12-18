import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validatePracticeQuestion, PRACTICE_TYPES, SHARED_TYPES, EM_DASH } from '../src/lib/practice.js'
import { validateGrammarQuestion } from '../src/lib/grammar.js'
import { SESSION_MIN, WINDOW_ATTEMPTS } from '../src/lib/skills.js'

// Science and social studies practice (science-practice, social-practice):
// quiz_game rounds that give every sci.* and soc.* skill practice after its
// concept lesson. Per unit: practice rounds (two skills each, at least
// SESSION_MIN questions per skill), one mixed review, one words round.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const map = JSON.parse(read('../public/content/skills/grade2.json'))
const seed = read('../scripts/seed_science_social_practice.sql')
const toId = new Map()
for (const s of map.skills) { toId.set(s.id, s.id); for (const a of s.aliases || []) toId.set(a, s.id) }

const SUBJECTS = [
  { course: 'science-practice', concept: 'science-2', subject: 'science', prefix: 'sci.', units: ['Matter', 'Force, Motion and Sound', 'Earth and Space', 'Living Things'] },
  { course: 'social-practice', concept: 'social-2', subject: 'social', prefix: 'soc.', units: ['Maps and Places', 'Citizens and Government', 'Long Ago', 'Money and Work'] },
]
const load = course => {
  const dir = new URL(`../public/content/${course}/`, import.meta.url)
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(file => {
    const raw = readFileSync(new URL(file, dir), 'utf8')
    return { file, raw, content: JSON.parse(raw), number: Number(file.match(/\d+/)[0]) }
  })
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
const questionText = q => norm(q.prompt && q.type !== 'match-up' && q.type !== 'sort-words' ? `${q.prompt} ${q.text || q.sentence || ''}` : q.text || q.sentence || '')

function problems(q) {
  if (PRACTICE_TYPES.includes(q.type)) return validatePracticeQuestion(q)
  if (SHARED_TYPES.includes(q.type)) return validateGrammarQuestion(q).filter(e => !e.startsWith('skill must be'))
  return [`type ${q.type} is not used in practice rounds`]
}

for (const s of SUBJECTS) {
  const lessons = load(s.course)
  const concept = load(s.concept)
  const unitSkills = s.units.map(title => map.units.find(u => u.subject === s.subject && u.title.toLowerCase() === title.toLowerCase()))
  const subjectSkills = map.skills.filter(k => k.subject === s.subject).map(k => k.id)
  // Where each skill is first taught: the lowest concept lesson that names it.
  const taughtAt = new Map()
  for (const l of concept) for (const id of l.content.skills.map(k => toId.get(k))) if (!taughtAt.has(id)) taughtAt.set(id, l.number)
  const conceptQuestions = new Set(concept.flatMap(l => l.content.steps.filter(st => st.type === 'quiz').map(st => norm(st.question))))

  test(`${s.course}: lessons numbered from 1, all in the seed as quiz_game lessons`, () => {
    lessons.forEach((l, i) => assert.equal(l.file, `lesson_${String(i + 1).padStart(2, '0')}.json`))
    const urls = [...seed.matchAll(new RegExp(`'/content/${s.course}/(lesson_\\d+\\.json)'`, 'g'))].map(m => m[1])
    assert.deepEqual(urls, lessons.map(l => l.file))
    for (const { file, content } of lessons) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}', '/content/${s.course}/${file}'`), `${file} title in seed`)
    assert.match(seed, new RegExp(`'${s.course}'`))
  })

  test(`${s.course}: shape, coins, arcade words, valid questions, no em dash`, () => {
    for (const { file, raw, content } of lessons) {
      assert.equal(content.type, 'quiz_game', file); assert.equal(content.lang, 'en', file); assert.equal(content.schema_version, 1)
      for (const field of ['coin_per_correct', 'arcade_cost', 'arcade_seconds']) assert.ok(Number.isInteger(content[field]) && content[field] > 0, `${file} ${field}`)
      assert.ok(content.title && content.icon, file)
      assert.ok(Array.isArray(content.words) && content.words.length >= 4 && content.words.every(w => typeof w.es === 'string' && w.es), `${file} arcade words`)
      assert.ok(['practice', 'review', 'words'].includes(content.kind), `${file} kind`)
      assert.ok(s.units.includes(content.unit), `${file} unit ${content.unit}`)
      assert.ok(!raw.includes(EM_DASH), `${file} has an em dash`)
      assert.ok(!raw.includes('audio_url'), `${file}: practice is read, not heard`)
      content.questions.forEach((q, i) => {
        assert.deepEqual(problems(q), [], `${file} question ${i + 1}: ${JSON.stringify(q)}`)
        assert.ok(content.skills.includes(q.skill), `${file} question ${i + 1}: ${q.skill} is not in the lesson's skills`)
      })
      for (const k of content.skills) {
        const id = toId.get(k)
        assert.ok(id && id.startsWith(s.prefix), `${file}: unknown skill ${k}`)
        const unit = unitSkills[s.units.indexOf(content.unit)]
        assert.ok(unit.skills.includes(id), `${file}: ${k} is not in unit ${content.unit}`)
      }
    }
  })

  test(`${s.course}: practice rounds hold ${SESSION_MIN}+ questions on each of their skills`, () => {
    for (const { file, content } of lessons.filter(l => l.content.kind === 'practice')) {
      assert.ok(content.questions.length >= 10 && content.questions.length <= 12, `${file}: ${content.questions.length} questions`)
      assert.ok(content.skills.length >= 1 && content.skills.length <= 2, `${file}: one or two skills`)
      for (const k of content.skills) {
        const n = content.questions.filter(q => q.skill === k).length
        assert.ok(n >= SESSION_MIN, `${file}: ${n} questions on ${k}`)
      }
      assert.ok(new Set(content.questions.map(q => q.type)).size >= 4, `${file}: mixes question types`)
    }
  })

  test(`${s.course}: every ${s.subject} skill gets 2+ practice rounds, and enough questions to fill the mastery window`, () => {
    for (const id of subjectSkills) {
      const rounds = lessons.filter(l => l.content.kind === 'practice' && l.content.skills.some(k => toId.get(k) === id))
      assert.ok(rounds.length >= 2, `${id}: ${rounds.length} practice rounds`)
      const questions = lessons.flatMap(l => l.content.questions).filter(q => toId.get(q.skill) === id).length
      assert.ok(questions >= WINDOW_ATTEMPTS, `${id}: ${questions} questions in all`)
    }
  })

  test(`${s.course}: one review and one words round per unit, in unit order`, () => {
    s.units.forEach((unit, u) => {
      const inUnit = lessons.filter(l => l.content.unit === unit)
      const kinds = inUnit.map(l => l.content.kind)
      assert.deepEqual(kinds.slice(-2), ['review', 'words'], `${unit} ends with a review, then words`)
      assert.ok(kinds.slice(0, -2).every(k => k === 'practice'), unit)
      const unitIds = unitSkills[u].skills
      const review = inUnit.at(-2).content
      assert.equal(review.questions.length, 12, `${unit} review has 12 questions`)
      for (const id of unitIds) assert.ok(review.questions.some(q => toId.get(q.skill) === id), `${unit} review asks about ${id}`)
      const words = inUnit.at(-1).content
      assert.ok(words.questions.length >= 5 && words.questions.length <= 6, `${unit} words round is short`)
      assert.ok(words.questions.filter(q => q.type === 'match-up').length >= 3, `${unit} words round matches words`)
      if (u > 0) assert.ok(lessons.indexOf(inUnit[0]) > lessons.findIndex(l => l.content.unit === s.units[u - 1]), 'units in order')
    })
  })

  test(`${s.course}: round N only practises skills taught by ${s.concept} lessons 1 to N`, () => {
    for (const { file, number, content } of lessons) {
      for (const k of content.skills) {
        const at = taughtAt.get(toId.get(k))
        assert.ok(at && at <= number, `${file}: ${k} is first taught in ${s.concept} lesson ${at}`)
      }
    }
  })

  test(`${s.course}: fresh questions (none repeats a concept quiz or another round)`, () => {
    const all = lessons.flatMap(l => l.content.questions.map(q => ({ file: l.file, q })))
    for (const { file, q } of all) {
      const t = questionText(q)
      if (t) assert.ok(!conceptQuestions.has(t) && !conceptQuestions.has(norm(q.prompt)), `${file}: repeats a concept quiz: ${t}`)
    }
    const keys = all.map(({ q }) => JSON.stringify(q))
    assert.equal(new Set(keys).size, keys.length, 'no question appears twice')
  })

  test(`${s.course}: the right answer moves around`, () => {
    const picks = lessons.flatMap(l => l.content.questions).filter(q => q.type === 'pick-one' && q.choices.length === 3)
    for (const i of [0, 1, 2]) assert.ok(picks.filter(q => q.answer === i).length >= picks.length / 6, `answer position ${i}`)
    const calls = lessons.flatMap(l => l.content.questions).filter(q => q.type === 'true-or-not')
    const trues = calls.filter(q => q.answer).length
    assert.ok(trues >= calls.length * 0.25 && trues <= calls.length * 0.85, `${trues} of ${calls.length} true-or-not answers are true`)
  })
}

test('the seed assigns only to planned children and is safe to re-run', () => {
  assert.match(seed, /public\.is_planned_child\(p\.id\)/)
  assert.equal((seed.match(/ON CONFLICT/g) || []).length, 4)
  assert.ok(!seed.includes(EM_DASH))
  assert.match(seed, /'quiz_game'/)
})
