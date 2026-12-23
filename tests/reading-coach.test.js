import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createReadingSession, evidenceParagraph, evidenceSentence, evidenceSentences, lessonQuestions, slipFor, triesFor, validatePassage } from '../src/lib/reading.js'
import {
  canHunt, huntHelp, huntMessage, huntOver, huntParagraph, huntPrompt, huntTap, nextStreak, NOT_SAID_WHY, nudgeFor, pinLabel, proofBeat, startHunt, thinkingStep, validHunt,
} from '../src/lib/readingCoach.js'
import { loadSlips, slipLine, slipResponse, tallySlips } from '../src/lib/readingSlips.js'
import { buildSummary, readingLines, summaryText } from '../src/lib/weeklySummary.js'
import { shapeReport } from '../src/lib/report.js'

const read = path => JSON.parse(readFileSync(new URL(`../public/content/${path}`, import.meta.url), 'utf8'))
const choice = { id: 'q1', type: 'choice', skill: 'comp.key_details', prompt: 'What?', choices: ['a', 'b', 'c'], answer: 1, evidence: ['p2.s1', 'p3.s2'], why_wrong: ['not_in_text', null, 'wrong_part'] }
const yes = { id: 'q2', type: 'in_text', skill: 'comp.evidence', statement: 'X.', answer: 'yes', evidence: 'p1.s1' }
const notSaid = { id: 'q3', type: 'in_text', skill: 'comp.evidence', statement: 'Y.', answer: 'not_said', evidence: 'p2' }
const tap = { id: 'q4', type: 'find_evidence', skill: 'comp.evidence', prompt: 'Tap it.', answer: ['p1.s2', 'p1.s3'] }
const clue = { ...choice, id: 'q5', skill: 'comp.inference' }

test('evidence can be a list: best sentence first', () => {
  assert.deepEqual(evidenceSentences(choice), ['p2.s1', 'p3.s2'])
  assert.equal(evidenceSentence(choice), 'p2.s1')
  assert.equal(evidenceParagraph(choice), 'p2')
  assert.deepEqual(evidenceSentences(yes), ['p1.s1'])
  assert.deepEqual(evidenceSentences(notSaid), [], 'nothing to find')
  assert.deepEqual(evidenceSentences({ ...choice, evidence: 'p2' }), [], 'a paragraph is not a sentence')
})

test('the validator checks key facts, slips and coached questions', () => {
  const content = read('reading-2/lesson_01.json')
  const problems = fn => { const c = structuredClone(content); fn(c.questions[0]); return validatePassage(c, { coached: true }).join(' | ') }
  assert.equal(problems(() => {}), '')
  assert.match(problems(q => { q.key_facts[0] = 'landed on the cat' }), /does not contain its key fact/)
  assert.match(problems(q => { q.key_facts.pop() }), /one key fact for each/)
  assert.match(problems(q => { q.evidence[1] = 'p5.s99' }), /not a paragraph or sentence id/)
  assert.match(problems(q => { q.evidence = 'p2'; delete q.key_facts }), /needs the sentence that proves/)
  assert.match(problems(q => { q.why_wrong[0] = 'silly' }), /unknown kind/)
  assert.match(problems(q => { q.why_wrong = ['not_in_text', 'not_in_text', null] }), /must be null on the right answer/)
})

test('slips: from the choice, or from the kind of question', () => {
  assert.equal(slipFor(choice, 0), 'not_in_text')
  assert.equal(slipFor(choice, 2), 'wrong_part')
  assert.equal(slipFor(choice, 1), null, 'right')
  assert.equal(slipFor({ ...choice, why_wrong: undefined }, 0), null)
  assert.equal(slipFor(yes, 'no'), 'opposite')
  assert.equal(slipFor(yes, 'not_said'), 'overlooked')
  assert.equal(slipFor(notSaid, 'yes'), 'not_in_text')
  assert.equal(slipFor(notSaid, 'no'), null)
  assert.equal(slipFor(tap, 'p2.s1'), 'wrong_part')
  assert.equal(slipFor({ type: 'vocab_context', choices: ['a', 'b'], answer: 0 }, 1), 'meaning')
  assert.equal(slipFor({ type: 'sequence', items: ['a', 'b', 'c'] }, [1, 0, 2]), 'order')
  assert.equal(slipFor({ type: 'short_response' }, 'x'), null)
})

test('session: "It does not say" explains at once, tapping the proof gets three tries, only the first counts', () => {
  assert.deepEqual([triesFor(choice), triesFor(notSaid), triesFor(tap)], [2, 1, 3])
  const s = createReadingSession([choice, notSaid, tap])
  assert.equal(s.answer(0).outcome, 'retry')
  assert.equal(s.answer(1).outcome, 'correct'); s.next()
  assert.equal(s.answer('yes').outcome, 'reveal'); s.next()
  assert.equal(s.answer('p3.s1').outcome, 'retry')
  assert.equal(s.answer('p3.s2').outcome, 'retry')
  assert.equal(s.answer('p1.s3').outcome, 'correct'); s.next()
  const sum = s.summary()
  assert.deepEqual([sum.total, sum.firstTry], [3, 0])
  assert.deepEqual(sum.results.map(r => r.slip), ['not_in_text', 'not_in_text', 'wrong_part'])
})

test('session: goes on from a snapshot with the first tries intact, and refuses one that does not fit', () => {
  const s = createReadingSession([choice, yes, tap])
  s.answer(1); s.next(); s.answer('no')
  const saved = JSON.parse(JSON.stringify(s.snapshot()))
  const back = createReadingSession([choice, yes, tap], saved)
  assert.equal(back.index, 1)
  assert.equal(back.answer('yes').outcome, 'correct')
  back.next(); back.answer('p1.s2'); back.next()
  assert.deepEqual(back.summary().results.map(r => r.firstTry), [true, false, true], 'the miss before he left still counts')
  for (const bad of [null, {}, { index: 9, results: saved.results }, { ...saved, results: saved.results.slice(1) }, { index: 2, results: saved.results.map(r => ({ ...r, tries: 0 })) }, { ...saved, results: saved.results.map(r => ({ ...r, id: 'zz' })) }])
    assert.equal(createReadingSession([choice, yes, tap], bad).index, 0)
})

test('the hunt: right sentence, two wrong ones, then shown', () => {
  let h = startHunt()
  assert.equal(huntMessage(h, choice), null)
  assert.deepEqual(huntTap(h, choice, 'p3.s2'), { stage: 'found', wrong: [], pin: 'p3.s2' }, 'any accepted sentence, and that one is pinned')
  h = huntTap(h, choice, 'p1.s1')
  assert.equal(h.stage, 'hunt')
  assert.match(huntMessage(h, choice), /Not that one/)
  assert.equal(huntTap(h, choice, 'p1.s1'), h, 'the same wrong one is not counted twice')
  assert.equal(huntParagraph(h, choice), null, 'nothing is marked yet')
  h = huntTap(h, choice, 'p1.s2')
  assert.equal(h.stage, 'narrow')
  assert.equal(huntParagraph(h, choice), 'p2')
  assert.equal(huntOver(h), false)
  assert.equal(huntTap(h, choice, 'p2.s1').stage, 'found')
  h = huntTap(h, choice, 'p2.s2')
  assert.deepEqual([h.stage, h.pin], ['shown', 'p2.s1'])
  assert.equal(huntTap(h, choice, 'p1.s3'), h, 'over')
})

test('the hunt: help does the same without wrong taps, and saved hunts are checked', () => {
  let h = huntHelp(startHunt(), choice)
  assert.equal(h.stage, 'narrow')
  h = huntHelp(h, choice)
  assert.deepEqual([h.stage, h.pin], ['shown', 'p2.s1'])
  assert.equal(validHunt(h), true)
  assert.equal(validHunt(startHunt()), true)
  for (const bad of [null, {}, { stage: 'found', wrong: [], pin: null }, { stage: 'x', wrong: [], pin: null }]) assert.equal(validHunt(bad), false)
})

test('which questions can be hunted', () => {
  assert.equal(canHunt(choice), true)
  assert.equal(canHunt(notSaid), false, 'there is no sentence to send him for')
  assert.equal(canHunt(tap), false, 'tapping is already the question')
  assert.equal(canHunt({ ...choice, evidence: 'p2' }), false, 'older content falls back to looking back')
})

test('messages fit the slip, the text and the question, and never tell the answer', () => {
  assert.equal(nudgeFor(choice, 'not_in_text', 'realistic'), 'Good thinking, but does the story SAY that? Go back and find the sentence.')
  assert.match(nudgeFor(clue, 'not_in_text', 'informational'), /does the article SAY that\? Go back and find a clue/)
  assert.match(nudgeFor(choice, 'opposite', 'poem'), /The poem tells it a different way/)
  assert.match(nudgeFor(choice, 'wrong_part', 'letter'), /in the letter, but it is not what the question asks/)
  assert.match(nudgeFor(choice, 'too_small', 'realistic'), /big idea/)
  assert.match(nudgeFor(yes, 'overlooked', 'realistic'), /does tell about this/)
  assert.match(nudgeFor(choice, null, 'realistic'), /^Not quite/)
  assert.equal(huntPrompt(clue), 'Tap a sentence that is a CLUE.')
  assert.equal(huntPrompt(yes), 'Tap the sentence that tells you.')
  assert.match(huntPrompt({ type: 'sequence' }), /comes FIRST/)
  assert.match(huntPrompt({ type: 'vocab_context', word: 'damp' }), /clue about “damp.”/)
  assert.match(NOT_SAID_WHY, /There is none\. So the answer is: it does not say\./)
  for (const file of ['reading-2/lesson_95.json', 'reading-stories/lesson_08.json']) {
    const content = read(file)
    for (const q of content.questions.filter(q => q.type === 'choice')) for (const slip of [...new Set(q.why_wrong), 'not_in_text']) {
      const said = `${nudgeFor(q, slip, content.genre)} ${huntPrompt(q)}`.toLowerCase()
      assert.ok(!said.includes(q.choices[q.answer].toLowerCase()), `${file} ${q.id}: ${said}`)
      assert.ok(!/yellow/.test(said))
    }
  }
})

test('after a clue: the thinking step names the clue and what it tells', () => {
  assert.deepEqual(thinkingStep(clue, 'It rained.', 'realistic'), { says: 'The story says:', clue: 'It rained.', so: 'So you can tell:', answer: 'b' })
  assert.equal(thinkingStep(choice, 'It rained.', 'realistic'), null, 'a plain detail needs no step')
  assert.equal(pinLabel(clue, 'realistic'), 'Your clue:')
  assert.equal(pinLabel(yes, 'informational'), 'The article says:')
})

test('proof beats: one line, bigger at three in a row, and a miss starts over', () => {
  let n = 0
  const beats = [yes, tap, choice, notSaid].map(q => { n = nextStreak(n, q, true); return proofBeat(q, n) })
  assert.deepEqual(beats.map(b => b && b.big), [false, false, null, true], 'a question that is not about proof does not count or break it')
  assert.match(beats[0].text, /found the proof/)
  assert.match(beats[3].text, /3 proofs in a row/)
  assert.match(proofBeat(notSaid, 1).text, /not there/)
  assert.equal(nextStreak(n, yes, false), 0)
  assert.equal(proofBeat(yes, 0), null)
})

test('a chapter asks what happened earlier first, in the same session', () => {
  const content = read('reading-stories/lesson_02.json')
  const list = lessonQuestions(content)
  assert.deepEqual(list.slice(0, 3).map(q => q.id), ['b1', 'b2', 'q1'])
  assert.deepEqual(lessonQuestions(read('reading-2/lesson_01.json')).map(q => q.id), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'])
})

// ---- For the parent ----
const row = (lesson, attempt, first_try, response, created_at = '2026-12-15T15:00:00Z', question_type = 'choice') => ({ lesson_id: lesson, attempt_id: attempt, question_type, first_try, response, created_at })

test('what is stored for a graded question', () => {
  assert.equal(slipResponse({ tries: 2, firstTry: false, slip: 'opposite' }), 'slip:opposite')
  assert.equal(slipResponse({ tries: 1, firstTry: false, slip: null }), 'slip:other')
  assert.equal(slipResponse({ tries: 1, firstTry: true, slip: null }), null)
})

test('tally: first readings only, and misses without a kind stored are left out', () => {
  const rows = [
    row('a', '1', false, 'slip:not_in_text'), row('a', '1', false, 'slip:other'), row('a', '1', true, null),
    row('a', '1', null, 'I liked it', undefined, 'short_response'), row('a', '1', false, null),
    row('a', '2', false, 'slip:not_in_text', '2026-12-16T15:00:00Z'), // read again
    row('b', '3', false, 'slip:not_in_text'), // read before this week
    row('c', '4', false, 'slip:not_in_text'),
  ]
  assert.deepEqual(tallySlips(rows, [row('b', '0', true, null, '2026-12-01T15:00:00Z')]), { misses: 3, kinds: { not_in_text: 2, other: 1 } })
  assert.deepEqual(tallySlips(null), { misses: 0, kinds: {} })
})

test('the line for the parent', () => {
  assert.equal(slipLine({ misses: 8, kinds: { not_in_text: 5, opposite: 2, other: 1 } }), '5 of 8 first-try misses this week were made-up facts (the text never says them).')
  assert.match(slipLine({ misses: 5, kinds: { opposite: 3, not_in_text: 2 } }), /^3 of 5 .* the opposite of what the text says\.$/)
  assert.match(slipLine({ misses: 4, kinds: { opposite: 2, not_in_text: 2 } }), /made-up facts/, 'a tie goes to made-up facts')
  for (const little of [null, { misses: 2, kinds: { not_in_text: 2 } }, { misses: 4, kinds: { not_in_text: 1, order: 1, opposite: 1 } }]) assert.equal(slipLine(little), null)
})

test('loading a week: Chicago days, and null when it cannot be read', async () => {
  const table = [
    row('a', '1', false, 'slip:not_in_text', '2026-12-14T15:00:00Z'), row('a', '1', false, 'slip:not_in_text', '2026-12-14T15:00:00Z'),
    row('a', '1', false, 'slip:order', '2026-12-21T05:00:00Z'), // still Sunday night in Chicago
    row('b', '2', false, 'slip:order', '2026-12-14T05:00:00Z'), // the Sunday before
  ]
  const client = { from: () => {
    const tests = []
    const q = { select: () => q, eq: () => q, gte: (k, v) => { tests.push(r => r[k] >= v); return q }, lt: (k, v) => { tests.push(r => r[k] < v); return q }, in: (k, v) => { tests.push(r => v.includes(r[k])); return q },
      then: done => Promise.resolve({ data: table.filter(r => tests.every(t => t(r))) }).then(done) }
    return q
  } }
  assert.deepEqual(await loadSlips(client, 'kid', '2026-12-14'), { misses: 3, kinds: { not_in_text: 2, order: 1 } })
  assert.equal(await loadSlips({ from: () => { throw new Error('offline') } }, 'kid', '2026-12-14'), null)
  assert.equal(await loadSlips({ from: () => ({ select: () => ({ eq: () => ({}) }) }) }, 'kid', '2026-12-14'), null)
})

test('the Friday summary and its text say which kind of slip came up most', () => {
  const raw = slips => ({ week_start: '2026-12-14', days: [], totals: {}, reading: { passages: 3, first_try: { correct: 10, total: 18 }, evidence: { correct: 6, total: 9 }, by_skill: {}, ...(slips ? { slips } : {}) } })
  const page = slips => buildSummary({ name: 'Rush', start: '2026-12-14', today: '2026-12-18', report: shapeReport(raw(slips), null) })
  const line = '5 of 8 first-try misses this week were made-up facts (the text never says them).'
  const slips = { misses: 8, kinds: { not_in_text: 5, order: 3 } }
  assert.ok(readingLines(page(slips).reading).includes(line))
  assert.ok(summaryText(page(slips)).includes(`- ${line}`))
  assert.equal(page(null).reading.slips, null)
  assert.ok(!summaryText(page(null)).includes('misses this week'))
})
