import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  summaryReady, homeActivity, SKILL_ACTIVITIES, STRAND_ACTIVITIES, PARENT_WORDS, skillLabel, countDays, headline, weekMinutes, minutesText, subjectLines, itemsText, proofCompare,
  fluencyLine, booksInWeek, workInWeek, excerpt, waitingList, previewDays, nextWeekPreview, passageQuestion, conversationStarters, buildSummary, summaryText, joinList,
} from '../src/lib/weeklySummary.js'
import { shapeReport } from '../src/lib/report.js'
import { addDays } from '../src/lib/skills.js'
import { DEFAULT_PLAN, rotationPick, PRACTICE_PARTNERS } from '../src/lib/dailyPlan.js'
import { sampleWeekReport } from './fixtures/report.js'

const map = JSON.parse(readFileSync(new URL('../public/content/skills/grade2.json', import.meta.url)))
const MON = '2026-12-07', FRI = '2026-12-11', SUN = '2026-12-13'

// A report week from one letter per weekday: d done, p part done, m nothing
// done, s all skipped (sick day), . no plan rows. today defaults to Sunday.
function week(letters, { today = SUN, skills = {}, reading = null, extra = 0 } = {}) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(MON, i), c = letters[i] || '.'
    const steps = c === '.' ? [] : [0, 1, 2, 3].map(n => ({ slot: n + 1, kind: 'next_lesson', subject: 'math', course_slug: 'math-ideas', title: `L${n}`,
      completed: c === 'd' || (c === 'p' && n < 2), skipped: c === 's' }))
    return { day, weekday: i + 1, school_day: i < 5, is_today: day === today, future: day > today, planned: steps.length,
      completed: steps.filter(s => s.completed).length, skipped: steps.filter(s => s.skipped).length, extra: 0, cents: 0, steps, lessons_outside_plan: [] }
  })
  const sum = key => days.reduce((n, d) => n + d[key], 0)
  return shapeReport({ week_start: MON, week_end: SUN, today, days, subjects: [{ subject: 'math' }],
    totals: { planned: sum('planned'), completed: sum('completed'), skipped: sum('skipped'), extra, cents: 0 },
    skills: { mastered: [], slipped: [], stuck: [], practiced: 5, mastered_total: 9, ...skills }, reading, streak: { days: 2 } }, map)
}
const proof = (correct, total) => ({ passages: 3, first_try: { correct, total }, evidence: { correct, total }, by_skill: {} })
const mastered = ids => ids.map(skill_id => ({ skill_id, day: MON }))
const say = (letters, options) => headline({ name: 'Rush', report: week(letters, options) })

test('summaryReady: Friday to Sunday on the Chicago clock', () => {
  assert.deepEqual(['2026-12-10', FRI, '2026-12-12', SUN, '2026-12-14'].map(d => summaryReady(d)), [false, true, true, true, false])
  assert.equal(summaryReady(new Date('2026-12-11T05:30:00Z')), false, 'still Thursday night in Chicago')
  assert.equal(summaryReady(new Date('2026-12-11T06:30:00Z')), true)
  assert.equal(summaryReady(new Date('2026-12-14T05:30:00Z')), true, 'still Sunday night in Chicago')
})

test('every skill in the map has a home activity, and every strand its own', () => {
  for (const skill of map.skills) {
    const text = homeActivity(skill)
    assert.ok(text?.length > 25, skill.id)
    assert.ok(!text.includes('{n}'), skill.id)
    assert.ok(STRAND_ACTIVITIES[skill.strand], `strand ${skill.strand}`)
  }
  const strands = new Set(map.skills.map(s => s.strand)), ids = map.skills.map(s => s.id)
  assert.deepEqual(Object.keys(STRAND_ACTIVITIES).filter(s => !strands.has(s)), [], 'no strand the map does not have')
  assert.deepEqual(Object.keys(SKILL_ACTIVITIES).filter(k => !ids.some(id => id === k || (/[._]$/.test(k) && id.startsWith(k)))), [], 'no unused key')
  assert.deepEqual(Object.keys(PARENT_WORDS).filter(id => !ids.includes(id)), [])
  for (const text of [...Object.values(SKILL_ACTIVITIES), ...Object.values(STRAND_ACTIVITIES)]) assert.ok(!/[\u2013\u2014]/.test(text), text)
  assert.match(homeActivity({ id: 'add2.regroup' }), /Trade ten pennies for a dime/)
  assert.match(homeActivity({ id: 'facts.mult.7' }), /Count by 7s/)
  assert.match(homeActivity({ id: 'lit.new_skill', strand: 'literary' }), /main character/, 'a new skill falls back to its strand')
  assert.equal(homeActivity({ id: 'x.y', strand: 'unknown' }), null)
  assert.equal(skillLabel({ id: 'comp.inference', name: 'Figure it out' }), 'Figure it out (reading between the lines)')
})

test('headline: a great week', () => {
  assert.equal(say('ddddd', { skills: { mastered: mastered(['pv.read', 'pv.compare', 'time.read']) }, reading: proof(9, 10) }),
    'Rush finished the plan on all 5 school days and mastered 3 new skills. Nothing looks stuck.')
})
test('headline: a mixed week names one thing to watch, proof first', () => {
  const stuck = [{ skill_id: 'add2.regroup', correct: 4, attempts: 10, pct: 40 }]
  assert.equal(say('dddpd', { skills: { mastered: mastered(['pv.read']), stuck }, reading: proof(5, 10) }),
    'Rush finished the plan on 4 of 5 school days and mastered 1 new skill. Reading proof is the thing to watch: Rush found the proof on the first try 5 times out of 10.')
  assert.equal(say('dddpd', { skills: { stuck }, reading: proof(9, 10) }),
    'Rush finished the plan on 4 of 5 school days. Add with a new ten (regrouping) is the thing to watch: 4 of 10 right on the first try over two weeks.')
  assert.match(say('dddpd', { reading: proof(1, 2) }), /Nothing looks stuck\.$/, 'two questions are too few to judge')
  assert.match(say('dpmpp'), /finished the plan on 1 of 5 school days\. Finishing the day is the thing to watch/)
  assert.match(say('ppmmm'), /^Rush did 4 of 20 plan steps, without finishing a whole day\./)
  assert.match(say('ddddd', { skills: { slipped: mastered(['pv.read']) } }), /Hundreds, tens, ones slipped back/)
})
test('headline: sick days do not count against the week', () => {
  assert.equal(say('dssdd'), 'Rush finished the plan on all 3 school days. 2 days were skipped as days off. Nothing looks stuck.')
  assert.equal(say('sssss'), 'Rush had time off: 5 days were skipped as days off.')
  assert.deepEqual(countDays(week('dssdd')), { done: 3, school: 3, off: 2, running: false })
})
test('headline: an empty week, an unstarted one, and a week under way', () => {
  assert.equal(say('.....'), 'No lessons were finished in the app this week, so there is not much to report.')
  assert.match(headline({ name: 'Rush', report: week('.....'), books: [{ title: 'Dog Man' }] }), /There is 1 book logged\.$/)
  assert.match(say('m....', { today: MON }), /^Rush’s week has not started yet\./)
  assert.match(say('ddp..', { today: '2026-12-09' }), /^Rush finished the plan on all 2 school days so far\./, 'today does not count until it is done')
  assert.match(say('ddd..', { today: '2026-12-09' }), /all 3 school days so far/)
})

test('at a glance: app minutes from finish times, off-screen steps left out', () => {
  const at = m => new Date(Date.parse('2026-12-07T15:00:00Z') + m * 60000).toISOString()
  const report = { days: [{ steps: [{ completed: true, completed_at: at(0) }, { completed: true, completed_at: at(10) }, { kind: 'offline', completed: true, completed_at: at(20) }] }] }
  assert.equal(weekMinutes(report), 15)
  assert.deepEqual([45, 60, 95].map(minutesText), ['45 min', '1 h', '1 h 35 min'])
  assert.deepEqual([[], ['a'], ['a', 'b', 'c']].map(joinList), ['', 'a', 'a, b and c'])
})

test('by subject: lesson titles in plain words, repeats counted, accuracy where there is some', () => {
  const lines = subjectLines(shapeReport(sampleWeekReport(MON, '2026-12-20'), map))
  const math = lines.find(l => l.subject === 'math')
  assert.equal(math.items[0].count, 20)
  assert.match(itemsText(math.items), /^Math Facts \(20 sets\), /)
  assert.match(itemsText(math.items, 2), / and \d+ more$/)
  assert.ok(math.accuracy > 80 && math.accuracy <= 100)
  assert.equal(lines.find(l => l.subject === 'offline').accuracy, null)
  assert.equal(lines.at(-1).subject, 'offline')
})

test('reading: proof against last week, fluency trend, books', () => {
  assert.equal(proofCompare({ correct: 8, total: 10 }, { correct: 5, total: 10 }).text, 'Better than the week before (80% now, 50% then).')
  assert.match(proofCompare({ correct: 3, total: 10 }, { correct: 5, total: 10 }).text, /^Lower than/)
  assert.match(proofCompare({ correct: 5, total: 10 }, { correct: 5, total: 10 }).text, /^About the same as/)
  assert.match(proofCompare({ correct: 5, total: 10 }, { correct: 0, total: 0 }).text, /No proof questions the week before/)
  assert.equal(proofCompare({ correct: 0, total: 0 }, null), null)
  const checks = [{ school_day: '2026-12-20', wcpm: 90 }, { school_day: '2026-12-09', wcpm: 77 }, { school_day: '2026-12-01', wcpm: 71 }]
  assert.equal(fluencyLine(checks, SUN).text, '77 words correct per minute on Dec 9, up 6 from Dec 1.', 'later checks are not used for an earlier week')
  assert.match(fluencyLine([checks[1]], SUN).text, /the first check\.$/)
  assert.equal(fluencyLine(null, SUN), null)
  const log = (title, createdAt) => ({ kind: 'reading_log', title, createdAt, details: { minutes: 20 } })
  assert.deepEqual(booksInWeek([log('Late', '2026-12-14T05:30:00Z'), log('In', '2026-12-08T18:00:00Z'), log('Early', '2026-12-07T05:30:00Z')], MON).map(b => b.title), ['In', 'Late'], 'Chicago days')
})

test('work from the week: excerpts, reviews, paper', () => {
  const items = [
    { key: 'a', kind: 'writing', title: 'My Dog', body: `${'My dog runs very fast. '.repeat(12)}`, mode: 'typed', createdAt: '2026-12-08T18:00:00Z', reviewedAt: 'x', sticker: '🌟', note: 'Great' },
    { key: 'b', kind: 'investigation', title: 'Science log: Ice Race', body: null, mode: 'paper', createdAt: '2026-12-09T18:00:00Z' },
    { key: 'c', kind: 'short_response', title: 'x', body: 'y', createdAt: '2026-12-09T18:00:00Z' },
    { key: 'd', kind: 'writing', title: 'old', body: 'y', createdAt: '2026-11-09T18:00:00Z' },
  ]
  const work = workInWeek(items, MON)
  assert.deepEqual(work.map(w => [w.kind, w.title, w.paper, w.reviewed]), [['Writing', 'My Dog', false, true], ['Science log', 'Ice Race', true, false]])
  assert.ok(work[0].excerpt.length <= 143 && work[0].excerpt.endsWith('...'))
  assert.equal(excerpt(' a\n b '), 'a b')
})

test('waiting on you: work, a check-up to apply, a fluency check due', () => {
  const today = FRI
  const run = { finished_at: 'x', outcome: {}, applied: false, lesson_title: 'Week 6 Check-up' }
  assert.deepEqual(waitingList({ items: [{ title: 'My Dog' }, { title: 'Ice' }, { title: 'Three' }, { title: 'Done', reviewedAt: 'x' }], runs: [run, { ...run, applied: true }], fluency: [{ school_day: '2026-11-20' }], today }).map(w => [w.id, w.text]), [
    ['review', '3 pieces of work to look at: My Dog and Ice, and more'], ['checkups', 'Check-up results to apply: Week 6 Check-up'],
    ['fluency', 'A one-minute reading fluency check (the last one was Nov 20)']])
  assert.deepEqual(waitingList({ items: [], runs: null, fluency: null, today }), [], 'nothing is claimed about what could not be read')
  assert.deepEqual(waitingList({ items: [], runs: [], fluency: [{ school_day: '2026-12-01' }], today }), [])
  assert.match(waitingList({ items: [], runs: [], fluency: [], today })[0].text, /first/)
})

// ---- Next week ----
const slugs = ['checkups', 'math-facts', 'math-ideas', 'math-practice', 'reading-skills', 'reading-2', 'word-work-2', 'grammar-2', 'grammar-ideas', 'writing-2', 'science-2', 'science-practice', 'social-2', 'social-practice', 'mind-quest', 'typing-1', 'spanish-kids-1']
const courses = slugs.map(slug => ({ slug, title: slug, lessons: Array.from({ length: 12 }, (_, i) => ({ id: `${slug}-${i + 1}`, lesson_number: i + 1, title: `${slug} ${i + 1}`, lesson_type: 'visual' })) }))
const NEXT = Array.from({ length: 5 }, (_, i) => addDays(MON, 7 + i))

test('the preview follows the rotations in dailyPlan.js', () => {
  const days = previewDays({ courses, days: NEXT, done: { 'checkups-1': MON } })
  days.forEach(({ steps }, i) => {
    assert.ok(!steps.some(s => s.course === 'checkups'), 'the once check-up is finished')
    const planned = steps.filter(s => s.kind === 'rotate').map(s => s.course)
    const expected = DEFAULT_PLAN.filter(s => s.kind === 'rotate').map(s => [rotationPick(s.config.courses, i + 1)].flat())
    planned.forEach((slug, n) => assert.ok(expected[n].some(e => e === slug || PRACTICE_PARTNERS[e] === slug), `${i} ${slug}`))
    assert.equal(planned.length, expected.length)
  })
  const get = course => days.flatMap(d => d.steps).filter(s => s.course === course).map(s => s.lesson)
  assert.deepEqual(get('math-ideas'), [1, 2, 3], 'each day moves on to the next lesson')
  assert.deepEqual(previewDays({ courses, days: [NEXT[0]] })[0].steps[0].course, 'checkups')
  assert.ok(!previewDays({ courses, days: [NEXT[0]], retired: ['checkups-1'] })[0].steps.some(s => s.course === 'checkups'))
})
test('the preview: finished lessons, reading start, reviews due, unknown courses', () => {
  const slots = [{ kind: 'next_lesson', config: { course: 'reading-2' } }, { kind: 'review', config: {} }, { kind: 'next_lesson', config: { course: 'nope' } }]
  const days = previewDays({ slots, courses, days: NEXT.slice(0, 3), done: { 'reading-2-5': MON }, readingStart: 5, reviews: [{ name: 'B', due: NEXT[2] }, { name: 'A', due: MON }] })
  assert.deepEqual(days.map(d => d.steps.map(s => s.title)), [['reading-2 6', 'A'], ['reading-2 7'], ['reading-2 8', 'B']])
})
test('nextWeekPreview: skips over the days left this week, and stops for weeks that are over', () => {
  const current = week('ddd..', { today: '2026-12-09' })
  const slots = [{ kind: 'next_lesson', config: { course: 'math-ideas' } }, { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 1 } }, { kind: 'course_lesson', config: { course: 'math-facts', lesson_number: 2 } }, { kind: 'offline', config: { title: 'Piano' } }]
  const next = nextWeekPreview({ start: MON, today: '2026-12-09', current, plan: { slots, courses } })
  assert.deepEqual(next.days.map(d => [d.label, d.steps[0].lesson]), [['Mon', 3], ['Tue', 4], ['Wed', 5], ['Thu', 6], ['Fri', 7]], 'Thursday and Friday take lessons 1 and 2')
  assert.deepEqual([next.partial, next.everyDay], [false, ['Math Facts (2 sets)', 'Piano']])
  const rest = nextWeekPreview({ start: addDays(MON, -7), today: '2026-12-09', current, plan: { slots, courses } })
  assert.deepEqual([rest.partial, rest.days.map(d => d.label)], [true, ['Thu', 'Fri']])
  assert.equal(nextWeekPreview({ start: addDays(MON, -14), today: '2026-12-09', current, plan: { slots, courses } }), null)
  assert.equal(nextWeekPreview({ start: MON, today: '2026-12-09', current, plan: { slots, courses: [], } }).days[0].steps.length, 0, 'no courses: only the off-screen card')
})

test('a question to ask, from the passage', () => {
  const passage = n => JSON.parse(readFileSync(new URL(`../public/content/reading-2/lesson_${n}.json`, import.meta.url)))
  assert.deepEqual(passageQuestion(passage('01')), { question: 'Why did Biscuit look like a little ghost?', answer: 'He was covered in flour' })
  assert.equal(passageQuestion({ questions: [{ type: 'choice', prompt: 'What does "x" mean?', choices: ['a'], answer: 0 }] }), null)
  assert.equal(passageQuestion(null), null)
  const report = { days: [{ steps: [{ completed: true, subject: 'science', course_slug: 'science-2', title: 'Ice' }], extraLessons: [] }] }
  const ask = args => conversationStarters({ name: 'Rush', report, ...args })
  assert.deepEqual(ask({ passages: [{ title: 'Pancakes', content: passage('01') }] }).map(q => q.about), ['Pancakes', 'Ice'])
  assert.equal(ask({ passages: [{ title: 'Pancakes', content: null }] })[0].text, 'Ask Rush to tell you all about “Pancakes”.')
  assert.deepEqual(conversationStarters({ name: 'Rush', report: { days: [] } }), [])
})

test('the whole summary and its plain text', () => {
  const report = shapeReport(sampleWeekReport(MON, SUN), map), prev = shapeReport(sampleWeekReport(addDays(MON, -7), SUN), map)
  const items = [{ key: 'a', kind: 'writing', title: 'My Dog', body: 'My dog runs.', mode: 'typed', createdAt: '2026-12-08T18:00:00Z', reviewedAt: null }]
  const s = buildSummary({ name: 'Rush', start: MON, today: SUN, report, prev, current: report, items, runs: [], fluency: [{ school_day: FRI, wcpm: 80 }], plan: { courses }, map })
  const text = summaryText(s)
  assert.ok(text.startsWith(`Rush’s week, Dec 7 to 11, 2026\n\n${s.headline}\n\nAT A GLANCE\n- Days done: `), text)
  for (const title of ['BY SUBJECT', 'READING', 'NEWLY MASTERED', 'WHERE TO HELP', 'RUSH’S WORK', 'WAITING ON YOU', 'NEXT WEEK (A PREVIEW, IT CAN CHANGE)']) assert.ok(text.includes(`\n\n${title}\n- `), title)
  assert.match(text, /- Writing: My Dog\. "My dog runs\." \(not looked at yet\)/)
  assert.match(text, /Try this: /)
  assert.ok(!/undefined|null|NaN|\u2014/.test(text), text)
  const none = buildSummary({ name: 'Zinc', start: MON, today: SUN, report: week('.....') })
  assert.equal(none.empty, true)
  assert.equal(summaryText(none), 'Zinc’s week, Dec 7 to 11, 2026\n\nNo lessons were finished in the app this week, so there is not much to report.\n')
})
