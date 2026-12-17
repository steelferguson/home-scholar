import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  validateCheckpoint, checkpointParts, newResults, nextPosition, isComplete, partsDone, factsQuestions, answerFact,
  factsSummary, median, ladderState, ladderItem, answerLadder, readingState, startPassage, answerReading, readingSummary,
  answerSurvey, placementOutcome, practiceSource, checkQuestions, isEvidenceQuestion, passageUrl, sectionResult, FACTS_FAST_MS,
} from '../src/lib/checkpoint.js'
import { answerLabel } from '../src/lib/mathgen/item.js'

const root = new URL('../', import.meta.url)
const map = JSON.parse(readFileSync(new URL('public/content/skills/grade2.json', root), 'utf8'))
const placement = JSON.parse(readFileSync(new URL('public/content/checkups/lesson_01.json', root), 'utf8'))

const facts = { id: 'add10', kind: 'facts', title: 'Adding', skill: 'facts.add.within10', operation: 'addition', max_sum: 10, questions: 8 }
const ladder = { id: 'add2', kind: 'skill_ladder', title: 'Adding', skill: 'add2.regroup' }
const reading = {
  id: 'reading', kind: 'reading_ladder', title: 'Read', course: 'reading-2', start_rung: 'mid',
  rungs: [{ id: 'low', lesson: 3, start_lesson: 4 }, { id: 'mid', lesson: 18, start_lesson: 19 }, { id: 'high', lesson: 40, start_lesson: 41 }],
}
const survey = { id: 'about', kind: 'survey', title: 'About you', questions: [
  { id: 'topics', prompt: 'What do you like to read about?', report: 'Likes to read about', multi: true,
    choices: [{ id: 'animals', label: 'Animals', icon: '🐾' }, { id: 'space', label: 'Space', icon: '🚀' }, { id: 'sports', label: 'Sports', icon: '⚽' }] },
  { id: 'feel', prompt: 'How do you feel about math?', choices: [{ id: 'love', label: 'I love it', icon: '😄' }, { id: 'ok', label: 'It is okay', icon: '🙂' }] },
] }
const def = { type: 'checkpoint', schema_version: 1, title: 'Test', sections: [survey, facts, ladder, reading] }

// Ladder answers from a list of right/wrong.
const ladderAnswers = marks => marks.map((correct, i) => ({ level: 0, seed: i, correct }))

test('validator accepts the four check-ups and catches bad sections', () => {
  assert.deepEqual(validateCheckpoint(def), [])
  const bad = { type: 'checkpoint', schema_version: 1, title: 'X', sections: [
    { id: 'a', kind: 'skill_ladder', title: 'A', skill: 'nope.skill' },
    { id: 'a', kind: 'facts', title: 'B', skill: 'facts.add.within10', operation: 'addition', max_sum: 2, questions: 20 },
    { id: 'r', kind: 'reading_ladder', title: 'R', course: 'reading-2', rungs: [{ id: 'x', lesson: 5 }, { id: 'y', lesson: 4 }], start_rung: 'z' },
    { id: 's', kind: 'survey', title: 'S', questions: [{ id: 'q', prompt: 'Q', choices: [{ id: 'a', label: 'A' }] }] },
    { id: 'u', kind: 'dance', title: 'U' },
  ] }
  const errors = validateCheckpoint(bad).join('\n')
  for (const bit of ['no generator for nope.skill', 'duplicate id', 'only 6 facts', 'rung lessons must rise', 'start_rung', '2 to 8 choices', 'unknown kind dance']) {
    assert.match(errors, new RegExp(bit), bit)
  }
  assert.match(validateCheckpoint({ ...def, title: 'A \u2014 B' }).join(), /em dash/)
})

test('parts: short sittings of about 10 minutes, the reading ladder on its own, a short tail merged', () => {
  const parts = checkpointParts(placement)
  assert.ok(parts.length >= 4 && parts.length <= 6, `${parts.length} parts`)
  for (const p of parts) assert.ok(p.minutes <= 13, `part ${p.index} is ${p.minutes} minutes`)
  assert.deepEqual(parts.find(p => p.sections.includes('reading')).sections, ['reading'])
  assert.deepEqual(parts.flatMap(p => p.sections), placement.sections.map(s => s.id), 'every section once, in order')
})

test('facts: the same seed asks the same questions; answers are graded and timed quietly', () => {
  const r = newResults(42)
  const a = factsQuestions(facts, r), b = factsQuestions(facts, newResults(42)), c = factsQuestions(facts, newResults(43))
  assert.equal(a.length, 8)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
  assert.equal(new Set(a.map(q => q.key)).size, 8, 'no repeats')
  let res = r
  for (const [i, q] of a.entries()) res = answerFact(facts, res, i < 7 ? q.answer : q.answer + 1, 1000 + i * 100)
  const s = sectionResult(res, 'add10')
  assert.equal(s.done, true)
  assert.equal(s.answers.filter(x => x.correct).length, 7)
  assert.equal(answerFact(facts, res, 1, 10), res, 'a finished section ignores more answers')
  const summary = factsSummary(facts, s.answers)
  assert.equal(summary.rating, 'fast')
  assert.equal(summary.median_ms, 1300)
})

test('facts ratings: accurate and fast, accurate but slow, needs work', () => {
  const answers = (right, ms) => Array.from({ length: 8 }, (_, i) => ({ key: `k${i}`, correct: i < right, ms }))
  assert.equal(factsSummary(facts, answers(8, 2000)).rating, 'fast')
  assert.equal(factsSummary(facts, answers(7, FACTS_FAST_MS + 500)).rating, 'slow')
  assert.equal(factsSummary(facts, answers(6, 1000)).rating, 'needs_work')
  assert.equal(factsSummary(facts, []).rating, 'needs_work')
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 2, 3]), 3)
  assert.equal(median([null]), null)
})

test('ladder: starts at level 2, up after 2 of 3 right, down after 2 wrong, stops when pinned', () => {
  assert.deepEqual(ladderState(ladder, []).level, 2)
  // 2 right -> level 3; 2 wrong at 3 -> pinned between 2 and 3.
  let s = ladderState(ladder, ladderAnswers([true, true, false, false]))
  assert.deepEqual([s.done, s.result, s.passed, s.failed], [true, 2, [2], [3]])
  // Right, wrong, right passes level 2 (2 of 3).
  s = ladderState(ladder, ladderAnswers([true, false, true]))
  assert.deepEqual([s.done, s.level, s.result], [false, 3, 2])
  // Everything right: 2, 3, 4 passed, pinned at the top after 6 questions.
  s = ladderState(ladder, ladderAnswers([true, true, true, true, true, true]))
  assert.deepEqual([s.done, s.result, s.asked], [true, 4, 6])
  // Everything wrong: 2 failed, 1 failed, pinned at the bottom, result 0.
  s = ladderState(ladder, ladderAnswers([false, false, false, false]))
  assert.deepEqual([s.done, s.result, s.failed], [true, 0, [1, 2]])
  // Down then up again is pinned: fail 2, pass 1 -> next would be 2 (failed).
  s = ladderState(ladder, ladderAnswers([false, false, true, true]))
  assert.deepEqual([s.done, s.result], [true, 1])
  // The question cap: 8 at most even when undecided.
  s = ladderState(ladder, ladderAnswers([true, false, true, true, false, true, false, false]))
  assert.equal(s.asked, 8)
  assert.equal(s.done, true)
  assert.equal(s.result, 3)
  // start_level and max_questions are honored.
  s = ladderState({ ...ladder, start_level: 1, max_questions: 3 }, ladderAnswers([true, true, true]))
  assert.deepEqual([s.done, s.level, s.result], [true, 2, 1])
})

test('ladder items are deterministic by seed, follow the level, and never repeat in a run', () => {
  let r = newResults(7)
  const seen = new Set()
  const first = ladderItem(ladder, r)
  assert.deepEqual(first.item, ladderItem(ladder, newResults(7)).item)
  assert.equal(first.level, 2)
  // Answer everything right: levels climb 2, 2, 3, 3, 4, 4.
  const levels = []
  for (let i = 0; i < 10; i++) {
    const next = ladderItem(ladder, r)
    if (!next) break
    levels.push(next.level)
    const key = JSON.stringify([next.item.prompt, next.item.display])
    assert.ok(!seen.has(key), 'no repeated problem')
    seen.add(key)
    r = answerLadder(ladder, r, next.item.answer)
  }
  assert.deepEqual(levels, [2, 2, 3, 3, 4, 4])
  assert.equal(sectionResult(r, 'add2').done, true)
  assert.equal(ladderItem(ladder, r), null)
  // Wrong answers are recorded as wrong; a returning check is not offered.
  let w = newResults(7)
  const item = ladderItem(ladder, w).item
  w = answerLadder(ladder, w, -1)
  assert.equal(sectionResult(w, 'add2').answers[0].correct, false)
  assert.ok(answerLabel(item))
})

test('reading ladder: start mid, up at 80 percent, down under 60, placed at the hardest rung read at 60 or better', () => {
  const read = (rung, total, right) => ({ rung, lesson: { low: 3, mid: 18, high: 40 }[rung], total, answers: Array.from({ length: total }, (_, i) => ({ id: `q${i}`, type: i < 2 ? 'in_text' : 'choice', correct: i < right })) })
  assert.deepEqual(readingState(reading, []), { done: false, rung: 'mid', lesson: 18, placed: null, start_lesson: 1 })
  // Mid strong, high strong: placed high, done (top).
  let s = readingState(reading, [read('mid', 5, 4), read('high', 5, 5)])
  assert.deepEqual([s.done, s.placed, s.start_lesson], [true, 'high', 41])
  // Mid strong, high weak: back down would revisit mid, so done; placed mid.
  s = readingState(reading, [read('mid', 5, 5), read('high', 5, 2)])
  assert.deepEqual([s.done, s.placed, s.start_lesson], [true, 'mid', 19])
  // Mid in the middle band: stay, done.
  s = readingState(reading, [read('mid', 5, 3)])
  assert.deepEqual([s.done, s.placed, s.start_lesson], [true, 'mid', 19])
  // Mid weak -> low.
  s = readingState(reading, [read('mid', 5, 2)])
  assert.deepEqual([s.done, s.rung, s.lesson], [false, 'low', 3])
  // Mid weak, low weak: floor start.
  s = readingState(reading, [read('mid', 5, 2), read('low', 5, 1)])
  assert.deepEqual([s.done, s.placed, s.start_lesson], [true, null, 1])
  // An unfinished passage stays open.
  s = readingState(reading, [{ ...read('mid', 5, 0), answers: [] }])
  assert.deepEqual([s.done, s.rung], [false, 'mid'])
  // At most max_passages.
  s = readingState({ ...reading, max_passages: 1 }, [read('mid', 5, 5)])
  assert.equal(s.done, true)
})

test('reading answers: start, answer, finish; evidence questions counted on their own', () => {
  let r = newResults(1)
  r = startPassage(reading, r, 3)
  assert.equal(startPassage(reading, r, 3), r, 'starting twice keeps the open passage')
  r = answerReading(reading, r, { id: 'q1', type: 'find_evidence', skill: 'comp.evidence' }, true)
  r = answerReading(reading, r, { id: 'q2', type: 'in_text', skill: 'comp.evidence' }, false)
  assert.equal(sectionResult(r, 'reading').done, false)
  r = answerReading(reading, r, { id: 'q3', type: 'choice', skill: 'comp.inference' }, true)
  // 2 of 3 = 67 percent: placed mid, done.
  assert.equal(sectionResult(r, 'reading').done, true)
  const sum = readingSummary(reading, sectionResult(r, 'reading').answers)
  assert.deepEqual(sum.evidence, { first_try: 1, total: 2 })
  assert.equal(sum.start_lesson, 19)
  assert.deepEqual(sum.passages, [{ rung: 'mid', lesson: 18, first_try: 2, total: 3 }])
  assert.ok(isEvidenceQuestion({ type: 'choice', skill: 'comp.evidence' }))
  assert.ok(!isEvidenceQuestion({ type: 'choice', skill: 'comp.inference' }))
  assert.deepEqual(checkQuestions({ questions: [{ type: 'choice' }, { type: 'short_response' }, { type: 'sequence' }] }).map(q => q.type), ['choice', 'sequence'])
  assert.equal(passageUrl(reading, 3), '/content/reading-2/lesson_03.json')
})

test('survey answers are cleaned: known choices only, one for single-answer questions', () => {
  const r = answerSurvey(survey, newResults(1), { topics: ['animals', 'space', 'zebra', 'space'], feel: ['love', 'ok'] })
  assert.deepEqual(sectionResult(r, 'about'), { done: true, answers: { topics: ['animals', 'space'], feel: ['love'] } })
})

test('nextPosition walks parts in order and a resumed run carries on where it stopped', () => {
  let r = newResults(3)
  assert.deepEqual(nextPosition(def, r), { part: 0, section: 'about', parts: checkpointParts(def).length })
  r = answerSurvey(survey, r, { topics: ['animals'] })
  assert.equal(nextPosition(def, r).section, 'add10')
  const saved = JSON.parse(JSON.stringify(r))
  assert.deepEqual(nextPosition(def, saved), nextPosition(def, r))
  assert.equal(partsDone(def, r), 0)
  assert.equal(isComplete(def, r), false)
})

// A whole run with a "strong" or "weak" child.
function takeCheck(definition, strong, seed = 11) {
  let r = newResults(seed)
  for (const section of definition.sections) {
    if (section.kind === 'survey') r = answerSurvey(section, r, Object.fromEntries(section.questions.map(q => [q.id, [q.choices[0].id]])))
    if (section.kind === 'facts') {
      for (const [i, q] of factsQuestions(section, r).entries()) r = answerFact(section, r, strong || i % 2 ? q.answer : q.answer + 1, strong ? 1500 : 6000)
    }
    if (section.kind === 'skill_ladder') {
      for (let next = ladderItem(section, r); next; next = ladderItem(section, r)) {
        r = answerLadder(section, r, strong || next.level < 2 ? next.item.answer : -1)
      }
    }
    if (section.kind === 'reading_ladder') {
      for (let i = 0; i < 3 && !sectionResult(r, section.id).done; i++) {
        r = startPassage(section, r, 6)
        for (let q = 0; q < 6; q++) r = answerReading(section, r, { id: `q${q}`, type: q < 3 ? 'in_text' : 'choice' }, strong || q === 5)
      }
    }
  }
  return r
}

test('placementOutcome: a strong run and a weak run give sensible, different starting points', () => {
  const strong = placementOutcome(placement, takeCheck(placement, true), map)
  const weak = placementOutcome(placement, takeCheck(placement, false), map)
  assert.equal(strong.complete, true)
  assert.equal(weak.complete, true)
  const state = (o, id) => o.skills.find(s => s.skill === id)?.state
  // Strong: every ladder passed at the top, facts fast, reading at the top rung.
  assert.equal(state(strong, 'add2.regroup'), 'mastered')
  assert.equal(strong.skills.find(s => s.skill === 'add2.regroup').level, 4)
  assert.equal(state(strong, 'facts.add.within10'), 'mastered')
  assert.equal(strong.reading.start_lesson, 41)
  assert.deepEqual(strong.reading.evidence, { first_try: 6, total: 6 })
  // Weak: level 1 only, practicing; facts need work; reading at the start.
  const w = weak.skills.find(s => s.skill === 'add2.regroup')
  assert.deepEqual([w.level, w.state, w.start_level, w.levels], [1, 'practicing', 1, { 1: 'practicing', 2: 'learning', 3: 'learning', 4: 'learning' }])
  assert.equal(state(weak, 'facts.add.within10'), 'learning')
  assert.equal(weak.facts[0].rating, 'needs_work')
  assert.equal(weak.reading.start_lesson, 1)
  assert.equal(weak.reading.evidence.first_try, 0)
  // Findings are plain sentences, no em dash, and differ.
  assert.ok(strong.findings.length >= 3 && weak.findings.length >= 3)
  assert.notDeepEqual(strong.findings, weak.findings)
  for (const f of [...strong.findings, ...weak.findings]) assert.ok(!f.includes('\u2014') && /\.$/.test(f), f)
  assert.ok(weak.findings.some(f => /keep practicing finding the proof sentence/.test(f)))
  assert.ok(strong.findings.some(f => /strength/.test(f)))
  assert.ok(strong.findings.some(f => /^Likes to read about: animals\./.test(f)))
  assert.equal(strong.survey[0].answers[0].id, 'animals')
})

test('placementOutcome levels and findings for a mixed run', () => {
  const d = { type: 'checkpoint', schema_version: 1, title: 'Mix', sections: [
    { id: 'a', kind: 'skill_ladder', title: 'A', skill: 'add2.no_regroup' },
    { id: 'b', kind: 'skill_ladder', title: 'B', skill: 'add2.regroup' },
    { id: 'c', kind: 'skill_ladder', title: 'C', skill: 'time.read' },
    { id: 'e', kind: 'skill_ladder', title: 'E', skill: 'wp.equal_groups' },
    { id: 'f', kind: 'facts', title: 'F', skill: 'facts.add.within20', operation: 'addition', max: 9, min_sum: 11, questions: 8 },
  ] }
  const r = { version: 1, seed: 1, sections: {
    a: { done: true, answers: ladderAnswers([true, true, true, true, false, false]) }, // passes 2, 3; fails 4 -> 3
    b: { done: true, answers: ladderAnswers([false, false, false, false]) }, // 0
    c: { done: true, answers: ladderAnswers([true, true, false, false]) }, // 2
    e: { done: true, answers: ladderAnswers([true, true, true, true, true, true]) }, // 4
    f: { done: true, answers: Array.from({ length: 8 }, (_, i) => ({ key: `k${i}`, correct: true, ms: 6000 })) },
  } }
  const o = placementOutcome(d, r, map)
  const by = Object.fromEntries(o.skills.map(s => [s.skill, s]))
  assert.deepEqual(by['add2.no_regroup'].levels, { 1: 'mastered', 2: 'mastered', 3: 'practicing', 4: 'learning' })
  assert.equal(by['add2.no_regroup'].state, 'practicing')
  assert.equal(by['add2.regroup'].state, 'learning')
  assert.equal(by['facts.add.within20'].state, 'practicing')
  assert.equal(by['mult.concept.equal_groups'].kind, 'credited', 'credited_by in the map')
  assert.equal(by['mult.concept.equal_groups'].state, 'mastered')
  assert.equal(o.reading, null)
  assert.ok(o.findings.includes('Solid on two-digit addition without regrouping. Start regrouping addition lessons.'), o.findings.join('\n'))
  assert.ok(o.findings.includes('Partway, level 2 of 4: telling time. Practice starts at level 2.'), o.findings.join('\n'))
  assert.ok(o.findings.some(f => /^Facts accurate but slow: adding within 20\./.test(f)))
  // Unfinished sections are left out; no map still works.
  const partial = placementOutcome(d, { version: 1, seed: 1, sections: { a: { done: false, answers: ladderAnswers([true]) } } }, null)
  assert.deepEqual(partial.skills, [])
  assert.equal(partial.complete, false)
})

test('practiceSource: the lesson the review slot uses for a placed skill', () => {
  assert.deepEqual(practiceSource({ sources: [{ course: 'math-ideas', lesson_number: 1, role: 'concept' }, { course: 'math-facts', lesson_number: 1, role: 'practice' }] }),
    { course: 'math-facts', lesson_number: 1 })
  assert.deepEqual(practiceSource({ sources: [
    { generator: 'pv.read', level: 1, role: 'practice', course: 'math-practice', lesson_number: 1 },
    { generator: 'pv.read', level: 3, role: 'practice', course: 'math-practice', lesson_number: 13 },
    { generator: 'pv.read', level: 4, role: 'practice' },
  ] }), { course: 'math-practice', lesson_number: 13 }, 'the highest level that names a lesson')
  assert.deepEqual(practiceSource({ sources: [{ course: 'math-ideas', lesson_number: 14, role: 'concept' }] }), { course: 'math-ideas', lesson_number: 14 })
  assert.equal(practiceSource({ sources: [{ generator: 'x', role: 'practice' }] }), null)
  assert.equal(practiceSource(undefined), null)
  // Every placed skill from the real check-up carries a lesson from the map.
  const o = placementOutcome(placement, takeCheck(placement, true), map)
  const by = Object.fromEntries(o.skills.map(s => [s.skill, s]))
  assert.deepEqual(by['facts.add.within10'].source, { course: 'math-facts', lesson_number: 1 })
  assert.equal(by['pv.read'].source.course, 'math-practice')
  for (const s of o.skills) if (s.source) assert.ok(Number.isInteger(s.source.lesson_number) && typeof s.source.course === 'string', s.skill)
  assert.ok(o.skills.filter(s => s.state === 'mastered').every(s => s.source), 'every mastered skill has a review lesson')
})
