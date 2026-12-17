import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  applySession, recordResults, sanitizeResults, expandResults, validateSkillMap, skillState, missingPrereqs,
  nextUp, dueForReview, masteryProgress, ruleFor, readingSkillResults, factSkillResults, factSkillsForKey,
  pathOrder, addDays, chicagoDate, isReviewDue,
} from '../src/lib/skills.js'
import { STRATEGIES } from '../src/lib/mathFacts.js'
import { summarize } from '../src/lib/reading.js'
import { CASES } from './fixtures/skill-cases.js'

const root = new URL('../', import.meta.url)
const map = JSON.parse(readFileSync(new URL('public/content/skills/grade2.json', root), 'utf8'))
const ids = new Set(map.skills.map(s => s.id))

test('the grade 2 map is valid: no unknown prereqs, no cycles, every skill in one unit', () => {
  assert.deepEqual(validateSkillMap(map), [])
})

test('validator catches unknown prereqs, cycles and stray skills', () => {
  const bad = {
    units: [{ id: 'u', subject: 'math', title: 'U', skills: ['a.one', 'a.two'] }],
    skills: [
      { id: 'a.one', name: 'One', description: 'x', subject: 'math', strand: 's', prereqs: ['a.two'], sources: [] },
      { id: 'a.two', name: 'Two', description: 'x', subject: 'math', strand: 's', prereqs: ['a.one', 'a.nope'], sources: [{ course: 'c', role: 'practice' }] },
      { id: 'a.three', name: 'Three', description: 'x', subject: 'math', strand: 's', prereqs: [], sources: [] },
    ],
  }
  const errors = validateSkillMap(bad).join('\n')
  assert.match(errors, /unknown prereq a\.nope/)
  assert.match(errors, /prereq cycle/)
  assert.match(errors, /a\.three: in no unit/)
  assert.match(errors, /a source needs/)
  assert.match(errors, /comes later on the path/)
})

test('the map covers every skill family the plan and the parallel workstreams use', () => {
  const needed = ['pv.read', 'pv.compare', 'pv.order', 'pv.more_less', 'pv.number_line', 'add2.no_regroup', 'add2.regroup',
    'sub2.no_regroup', 'sub2.regroup', 'alg.missing', 'alg.even_odd', 'alg.skip_count', 'wp.add_sub', 'wp.two_step',
    'wp.equal_groups', 'time.read', 'money.count', 'meas.length', 'data.graph', 'frac.name', 'geo.shapes',
    'facts.add.within10', 'facts.add.within20', 'facts.sub.within10', 'facts.sub.within20',
    ...STRATEGIES.map(s => `facts.strategy.${s}`),
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap(n => [`facts.mult.${n}`, `facts.div.${n}`]),
    // word work ids (H workstream WORD_SKILLS)
    'phon.vowel_team', 'phon.r_controlled', 'phon.silent_e', 'phon.syllables', 'phon.compound', 'phon.contraction',
    'phon.prefix', 'phon.suffix', 'phon.multisyllable', 'spell.pattern', 'spell.hfw', 'vocab.synonym', 'vocab.antonym',
    'vocab.context', 'vocab.homograph', 'vocab.idiom', 'vocab.abc_order', 'vocab.prefix', 'vocab.suffix']
  for (const id of needed) assert.ok(ids.has(id), id)
  for (const prefix of ['mult.concept.', 'div.concept.', 'gram.', 'write.', 'sci.', 'soc.', 'fin.', 'flu.', 'lit.', 'info.', 'craft.', 'comp.'])
    assert.ok(map.skills.some(s => s.id.startsWith(prefix)), prefix)
  // Every generator skill has levels 1 to 4 as practice sources.
  for (const g of needed.slice(0, 21)) {
    const levels = map.skills.flatMap(s => s.sources).filter(src => src.generator === g).map(src => src.level)
    assert.deepEqual([...new Set(levels)].sort(), [1, 2, 3, 4], g)
  }
})

test('reading sources match the skills each passage asks about', () => {
  const dir = new URL('public/content/reading-2/', root)
  for (const file of readdirSync(dir)) {
    const n = Number(file.match(/(\d+)/)[1])
    const content = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
    for (const skill of new Set(content.questions.map(q => q.skill))) {
      assert.ok(ids.has(skill), `${file} uses ${skill}`)
      const sources = map.skills.find(s => s.id === skill).sources
      assert.ok(sources.some(src => src.course === 'reading-2' && src.lesson_number === n), `${skill} lists ${file}`)
    }
  }
})

test('math sources point at lessons that exist (merged courses only)', () => {
  for (const skill of map.skills) for (const src of skill.sources) {
    if (!['math-facts', 'math-strategies', 'times-tables'].includes(src.course)) continue
    const file = new URL(`public/content/${src.course}/lesson_${String(src.lesson_number).padStart(2, '0')}.json`, root)
    assert.doesNotThrow(() => readFileSync(file), `${skill.id}: ${src.course} ${src.lesson_number}`)
  }
})

test('shared mastery cases', () => {
  for (const c of CASES) {
    let rec = null
    c.steps.forEach((step, i) => {
      rec = applySession(rec, step, step.day, ruleFor(c.skill))
      assert.equal(rec.state, c.expect[i], `${c.name}: step ${i + 1}`)
      if (c.reviews) assert.equal(rec.next_review, c.reviews[i], `${c.name}: review after step ${i + 1}`)
    })
    assert.equal(rec.attempt_count, c.steps.reduce((sum, s) => sum + s.attempts, 0))
  }
})

test('rules by skill family', () => {
  assert.equal(ruleFor('facts.add.within10'), 'session')
  assert.equal(ruleFor('pv.read'), 'session')
  assert.equal(ruleFor('comp.evidence'), 'window')
  assert.equal(ruleFor('facts.mult.2'), 'window')
  assert.equal(ruleFor('mult.concept.arrays'), 'window')
  assert.equal(ruleFor('gram.nouns'), 'window')
})

test('sessions are capped and a missed review clears them', () => {
  let rec = null
  for (let i = 0; i < 30; i++) rec = applySession(rec, { correct: 1, attempts: 5 }, addDays('2027-01-04', i), 'session')
  assert.equal(rec.sessions.length, 20)
  assert.equal(rec.state, 'learning')
})

test('sanitize and record: bad entries dropped, same skill merged', () => {
  assert.deepEqual(sanitizeResults([
    { skill: 'comp.evidence', correct: 1, attempts: 2 }, { skill: 'comp.evidence', correct: 2, attempts: 2 },
    { skill: 'Bad Id', correct: 1, attempts: 1 }, { skill: 'pv.read', correct: 3, attempts: 2 }, { skill: 'pv.read', correct: 0, attempts: 0 },
    { skill: 'pv.read', correct: 1.5, attempts: 2 }, null,
  ]), [{ skill: 'comp.evidence', correct: 3, attempts: 4 }])
  const progress = recordResults({}, [{ skill: 'lit.theme', correct: 1, attempts: 1 }], '2027-01-04')
  assert.equal(progress['lit.theme'].state, 'practicing')
})

test('aliases and credited_by expand to canonical skills', () => {
  const out = expandResults(map, [
    { skill: 'facts.mult.2-5-10', correct: 3, attempts: 3 },
    { skill: 'wp.equal_groups', correct: 4, attempts: 5 },
    { skill: 'brand.new', correct: 1, attempts: 1 },
  ])
  const by = Object.fromEntries(sanitizeResults(out).map(r => [r.skill, r]))
  for (const id of ['facts.mult.2', 'facts.mult.5', 'facts.mult.10']) assert.equal(by[id].attempts, 3, id)
  assert.equal(by['mult.concept.arrays'].attempts, 3, 'credited once per result, not once per times table')
  assert.equal(by['mult.concept.equal_groups'].correct, 4)
  assert.equal(by['wp.equal_groups'].attempts, 5)
  assert.equal(by['brand.new'].attempts, 1, 'unknown ids pass through')
})

test('locks, next up and reviews', () => {
  const today = '2027-01-20'
  const empty = {}
  assert.equal(skillState(map, empty, 'facts.add.within10'), 'learning')
  assert.equal(skillState(map, empty, 'facts.sub.within10'), 'locked')
  assert.deepEqual(missingPrereqs(map, empty, 'facts.sub.within10'), ['facts.add.within10'])
  assert.equal(skillState(map, empty, 'facts.sub.within10', { open: true }), 'learning', 'progress missing: everything open')
  assert.equal(nextUp(map, empty, today, { subject: 'math' }), 'facts.add.within10')
  const progress = {
    'facts.add.within10': { state: 'mastered', next_review: '2027-01-19', sessions: [] },
    'facts.sub.within10': { state: 'practicing', sessions: [{ day: '2027-01-18', correct: 5, attempts: 5 }] },
    'comp.evidence': { state: 'mastered', next_review: '2027-01-25', sessions: [] },
  }
  assert.equal(skillState(map, progress, 'facts.strategy.fact_family'), 'learning', 'both prereqs at least practicing')
  assert.equal(nextUp(map, progress, today, { subject: 'math' }), 'facts.sub.within10')
  assert.deepEqual(dueForReview(map, progress, today), ['facts.add.within10'])
  assert.ok(isReviewDue(progress['facts.add.within10'], today))
  assert.ok(!isReviewDue(progress['comp.evidence'], today))
  // A prerequisite that cannot be practiced yet never locks.
  const available = skill => skill.sources.some(src => src.course && ['math-facts', 'math-strategies', 'times-tables', 'reading-2'].includes(src.course))
  assert.equal(skillState(map, {}, 'lit.plot', { available }), 'locked', 'lit.character is available')
  assert.equal(skillState(map, {}, 'pv.compare', { available }), 'learning', 'pv.read has only generator sources so far')
  assert.equal(nextUp(map, progress, today, { subject: 'reading', available }), 'lit.character', 'comp.evidence is mastered, so lit.character opens')
  // Every open skill done: the due review is next.
  const done = Object.fromEntries(pathOrder(map, 'grammar').map(id => [id, { state: 'mastered', next_review: '2027-01-30' }]))
  done['gram.nouns'].next_review = '2027-01-02'
  assert.equal(nextUp(map, done, today, { subject: 'grammar' }), 'gram.nouns')
})

test('progress ring', () => {
  assert.equal(masteryProgress(null, 'session'), 0)
  assert.equal(masteryProgress({ state: 'practicing', sessions: [{ day: 'a', correct: 5, attempts: 5 }, { day: 'b', correct: 1, attempts: 5 }] }, 'session'), 1 / 3)
  assert.equal(masteryProgress({ state: 'practicing', sessions: [{ day: 'a', correct: 6, attempts: 6 }, { day: 'b', correct: 2, attempts: 2 }] }, 'window'), 2 / 3)
  assert.equal(masteryProgress({ state: 'mastered' }, 'window'), 1)
})

test('reading summary -> per-skill results', () => {
  const summary = summarize([
    { id: 'q1', type: 'choice', skill: 'comp.evidence', firstTry: true },
    { id: 'q2', type: 'find_evidence', skill: 'comp.evidence', firstTry: false },
    { id: 'q3', type: 'choice', skill: 'lit.theme', firstTry: true },
    { id: 'q4', type: 'short_response', skill: 'comp.connect', response: 'hi' },
  ])
  assert.deepEqual(readingSkillResults(summary), [{ skill: 'comp.evidence', correct: 1, attempts: 2 }, { skill: 'lit.theme', correct: 1, attempts: 1 }])
})

test('math facts summary -> facts skills', () => {
  assert.deepEqual(factSkillsForKey('3+4'), ['facts.add.within10'])
  assert.deepEqual(factSkillsForKey('8+5'), ['facts.add.within20'])
  assert.deepEqual(factSkillsForKey('10-4'), ['facts.sub.within10'])
  assert.deepEqual(factSkillsForKey('13-5'), ['facts.sub.within20'])
  assert.deepEqual(factSkillsForKey('2x7', { tables: [2] }), ['facts.mult.2'])
  assert.deepEqual(factSkillsForKey('7x8'), ['facts.mult.7', 'facts.mult.8'])
  assert.deepEqual(factSkillsForKey('1x8'), ['facts.mult.8'])
  assert.deepEqual(factSkillsForKey('56/8'), ['facts.div.8'])
  assert.deepEqual(factSkillsForKey('5/1'), [])
  const results = factSkillResults({ operation: 'mixed', strategy: 'make_ten' }, { results: {
    '8+5': { correct: true }, '9+4': { correct: false }, '13-5': { correct: true }, '3+4': { correct: true },
  } })
  const by = Object.fromEntries(results.map(r => [r.skill, r]))
  assert.deepEqual(by['facts.add.within20'], { skill: 'facts.add.within20', correct: 1, attempts: 2 })
  assert.deepEqual(by['facts.sub.within20'], { skill: 'facts.sub.within20', correct: 1, attempts: 1 })
  assert.deepEqual(by['facts.strategy.make_ten'], { skill: 'facts.strategy.make_ten', correct: 3, attempts: 4 })
  for (const r of results) assert.ok(ids.has(r.skill), r.skill)
})

test('dates', () => {
  assert.equal(addDays('2027-02-27', 2), '2027-03-01')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(chicagoDate(new Date('2027-01-05T05:30:00Z')), '2027-01-04', 'before Chicago midnight')
})

test('generator sources link to skill_practice lessons', async () => {
  const { linkGeneratorSources } = await import('../src/lib/skills.js')
  const { map: linked, linked: count } = linkGeneratorSources(map, [
    { course: 'math-practice', lesson_number: 7, content: { type: 'skill_practice', skill: 'pv.read', level: 2, questions: 10 } },
    { course: 'math-practice', lesson_number: 8, content: { type: 'math_practice' } },
  ])
  assert.equal(count, 1)
  const source = linked.skills.find(s => s.id === 'pv.read').sources.find(s => s.level === 2)
  assert.deepEqual(source, { generator: 'pv.read', level: 2, role: 'practice', course: 'math-practice', lesson_number: 7 })
  assert.deepEqual(validateSkillMap(linked), [])
  assert.equal(linkGeneratorSources(linked, [{ course: 'math-practice', lesson_number: 7, content: { type: 'skill_practice', skill: 'pv.read', level: 2 } }]).linked, 0)
})
