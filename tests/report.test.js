import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  weekStart, shiftWeek, weekDays, weekLabel, currentWeekStart, canGoForward, shortDate, clockTime, timeSpan,
  pct, outOfTen, evidenceSentence, centsText, shapeReport, stepResult, dayStatus,
  coverage, coverageState, coverageSummary, sourceAvailability, csvField, buildCsv, recordsFileName, subjectName, compactResult,
  subjectForCourse, shareOrDownload,
} from '../src/lib/report.js'
import { minutesUsed, timeBudgetState, MAX_STEP_MINUTES, FIRST_STEP_MINUTES } from '../src/lib/timeBudget.js'
import { sampleWeekReport } from './fixtures/report.js'

const map = JSON.parse(await readFile(new URL('../public/content/skills/grade2.json', import.meta.url), 'utf8'))

test('weeks start on Monday', () => {
  assert.equal(weekStart('2026-12-17'), '2026-12-14') // Thursday
  assert.equal(weekStart('2026-12-14'), '2026-12-14') // Monday
  assert.equal(weekStart('2026-12-20'), '2026-12-14') // Sunday
  assert.equal(weekStart('2027-01-01'), '2026-12-28') // across a year
  assert.equal(shiftWeek('2026-12-17', -1), '2026-12-07')
  assert.equal(shiftWeek('2026-12-28', 1), '2027-01-04')
  assert.deepEqual(weekDays('2026-12-16'), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
})

test('week labels and the current week on the Chicago clock', () => {
  assert.equal(weekLabel('2026-12-14'), 'Dec 14 to 18, 2026')
  assert.equal(weekLabel('2026-11-30'), 'Nov 30 to Dec 4, 2026')
  assert.equal(weekLabel('2026-12-28'), 'Dec 28, 2026 to Jan 1, 2027')
  assert.equal(shortDate('2027-03-05'), 'Mar 5')
  // 03:00 UTC Monday is still Sunday evening in Chicago.
  assert.equal(currentWeekStart(new Date('2026-12-21T03:00:00Z')), '2026-12-14')
  assert.equal(currentWeekStart(new Date('2026-12-21T07:00:00Z')), '2026-12-21')
  const now = new Date('2026-12-17T18:00:00Z')
  assert.equal(canGoForward('2026-12-07', now), true)
  assert.equal(canGoForward('2026-12-14', now), false)
})

test('times on the Chicago clock', () => {
  assert.equal(clockTime('2026-12-01T15:05:00Z'), '9:05 AM')
  assert.equal(timeSpan('2026-12-01T15:05:00Z', '2026-12-01T17:30:00Z'), '9:05 AM to 11:30 AM')
  assert.equal(timeSpan('2026-12-01T15:05:00Z', '2026-12-01T15:05:00Z'), '9:05 AM')
  assert.equal(timeSpan(null, null), '')
  assert.equal(clockTime('nope'), '')
})

test('rates and plain sentences', () => {
  assert.equal(pct(6, 10), 60); assert.equal(pct(0, 0), null)
  assert.equal(outOfTen(6, 10), '6 times out of 10')
  assert.equal(outOfTen(1, 4), '1 time out of 4')
  assert.equal(outOfTen(12, 20), 'about 6 times out of 10')
  assert.equal(evidenceSentence({ correct: 6, total: 10 }), 'Finds the proof on the first try 6 times out of 10.')
  assert.equal(evidenceSentence({ correct: 0, total: 0 }), 'No proof-it questions this week.')
  assert.equal(centsText(40), '40 cents'); assert.equal(centsText(150), '$1.50')
  assert.equal(subjectName('social'), 'Social studies'); assert.equal(subjectName('art'), 'Art')
})

test('step results and day status', () => {
  assert.equal(stepResult({ completed: true, correct: 9, attempts: 10 }), '9 of 10 first try')
  assert.equal(stepResult({ completed: true }), 'Done')
  assert.equal(stepResult({ skipped: true }), 'Skipped')
  assert.equal(stepResult({}), 'Not done')
  const day = over => ({ planned: 5, completed: 0, skipped: 0, extra: 0, schoolDay: true, isToday: false, future: false, ...over })
  assert.equal(dayStatus(day({ completed: 4, skipped: 1 })), 'done')
  assert.equal(dayStatus(day({ completed: 0, skipped: 5 })), 'missed', 'a day of skips is not a finished plan')
  assert.equal(dayStatus(day({ completed: 2 })), 'partial')
  assert.equal(dayStatus(day({ completed: 2, isToday: true })), 'open')
  assert.equal(dayStatus(day({ planned: 0 })), 'missed')
  assert.equal(dayStatus(day({ planned: 0, future: true })), 'none')
  assert.equal(dayStatus(day({ planned: 0, schoolDay: false })), 'none')
  assert.equal(dayStatus(day({ planned: 0, schoolDay: false, extra: 2 })), 'partial')
})

test('shapeReport names skills, orders subjects, hides quiet weekends', () => {
  const raw = sampleWeekReport('2026-11-30', '2026-12-03')
  const r = shapeReport(raw, map)
  assert.equal(r.days.length, 7)
  assert.deepEqual(r.shownDays.map(d => d.label), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
  assert.equal(r.days[0].status, 'done')
  assert.equal(r.days.find(d => d.isToday).status, 'open')
  assert.deepEqual(r.subjects.map(s => s.subject), r.subjects.map(s => s.subject).slice().sort((a, b) =>
    ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social', 'spanish', 'enrichment', 'other', 'offline'].indexOf(a)
    - ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social', 'spanish', 'enrichment', 'other', 'offline'].indexOf(b)))
  assert.equal(r.subjects.at(-1).name, 'Off screen')
  const stuck = r.skills.stuck.find(s => s.id === 'comp.inference')
  assert.equal(stuck.name, 'Figure it out')
  assert.match(stuck.description, /clues in the text/)
  assert.ok(r.skills.mastered.length > 0 && r.skills.mastered.every(s => s.name && s.name !== s.id))
  assert.ok(r.reading.evidence.total > 0)
  assert.equal(r.empty, false)
  // Missing pieces fail soft.
  const bare = shapeReport({ days: [], totals: {}, missing: ['skills', 'reading'] }, map)
  assert.equal(bare.skills, null); assert.equal(bare.reading, null); assert.equal(bare.empty, true); assert.deepEqual(bare.missing, ['skills', 'reading'])
  const unknown = shapeReport({ skills: { mastered: [{ skill_id: 'x.y', day: '2026-12-01' }] } }, map)
  assert.equal(unknown.skills.mastered[0].name, 'x.y')
})

test('coverage rolls the map up by subject and strand', () => {
  const lessons = [{ course_id: 'r', lesson_number: 1 }, { course_id: 'm', lesson_number: 1 }]
  const available = sourceAvailability([{ slug: 'reading-2', id: 'r' }, { slug: 'math-facts', id: 'm' }], lessons)
  const progress = { 'facts.add.within10': { state: 'mastered' }, 'comp.evidence': { state: 'practicing' }, 'comp.inference': { state: 'learning' } }
  const cov = coverage(map, progress, available)
  assert.deepEqual(cov.map(s => s.subject), ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social'])
  assert.equal(cov.reduce((n, s) => n + s.total, 0), map.skills.length, 'every skill once')
  const math = cov[0]
  assert.equal(math.strands[0].strand, 'facts', 'strands in path order')
  assert.equal(math.strands[0].skills[0].id, 'facts.add.within10')
  assert.equal(math.strands[0].skills[0].state, 'mastered')
  assert.equal(math.strands[0].skills[0].teks, '2.4A')
  assert.equal(math.counts.mastered, 1)
  const reading = cov[1]
  assert.equal(reading.counts.practicing, 1); assert.equal(reading.counts.learning, 1)
  const predict = reading.strands.flatMap(s => s.skills).find(s => s.id === 'comp.predict')
  assert.equal(predict.state, 'coming_soon', 'no sources')
  const retell = reading.strands.flatMap(s => s.skills).find(s => s.id === 'comp.retell')
  assert.equal(retell.state, 'not_started', 'reading-2 lesson 1 exists')
  assert.equal(coverageState({ sources: [] }, undefined), 'not_started', 'with no availability check everything counts')
  for (const s of cov) assert.equal(Object.values(s.counts).reduce((a, b) => a + b, 0), s.total)
  assert.equal(coverageSummary({ mastered: 3, practicing: 2, learning: 0, not_started: 5, coming_soon: 0 }), '3 of 10 mastered, 2 practicing')
})

test('CSV quoting', () => {
  assert.equal(csvField('plain'), 'plain')
  assert.equal(csvField('a, b'), '"a, b"')
  assert.equal(csvField('say "hi"'), '"say ""hi"""')
  assert.equal(csvField('two\nlines'), '"two\nlines"')
  assert.equal(csvField(null), '')
  assert.equal(csvField(7), '7')
  assert.equal(csvField('=SUM(A1)'), "'=SUM(A1)")
  assert.equal(csvField('-5'), "'-5")
  const csv = buildCsv([{ day: '2026-12-01', subject: 'offline', course: 'Reading time', lesson_title: 'Read, then "draw"', kind: 'Off screen', result: 'Done' }])
  assert.equal(csv, 'Date,Subject,Course,Lesson,Kind,Result\r\n2026-12-01,Off screen,Reading time,"Read, then ""draw""",Off screen,Done\r\n')
  assert.equal(buildCsv([]), 'Date,Subject,Course,Lesson,Kind,Result\r\n')
  assert.equal(recordsFileName('Rush', '2026-12-01', '2026-12-31'), 'Rush-records-2026-12-01-to-2026-12-31.csv')
  assert.equal(compactResult('19 of 20 right first try, earned 10 cents'), '19 of 20 first try, 10¢')
  assert.equal(recordsFileName('', 'a', 'b'), 'child-records-a-to-b.csv')
})

// A navigator-like object that records what was shared.
function fakeNavigator({ can = true, fail = null } = {}) {
  const shared = []
  return { shared, canShare: data => can && data.files.length === 1, share: async data => { shared.push(data); if (fail) throw fail } }
}
const exportCsv = async (nav, touch = true) => {
  const downloads = []
  const outcome = await shareOrDownload({ text: 'Date\r\n', name: 'Rush-records.csv', title: 'Rush records', nav, touch, download: file => downloads.push(file) })
  return { outcome, downloads }
}

test('CSV export: shares a CSV File when the device can share files', async () => {
  const nav = fakeNavigator()
  const { outcome, downloads } = await exportCsv(nav)
  assert.equal(outcome, 'shared')
  assert.equal(downloads.length, 0)
  assert.equal(nav.shared.length, 1)
  assert.equal(nav.shared[0].title, 'Rush records')
  const [file] = nav.shared[0].files
  assert.ok(file instanceof File)
  assert.equal(file.name, 'Rush-records.csv')
  assert.equal(file.type, 'text/csv;charset=utf-8')
  assert.equal(await file.text(), 'Date\r\n')
})

test('CSV export: downloads when files cannot be shared, and always on a desktop', async () => {
  const desktop = fakeNavigator()
  for (const [nav, touch] of [[undefined, true], [{}, true], [fakeNavigator({ can: false }), true], [desktop, false]]) {
    const { outcome, downloads } = await exportCsv(nav, touch)
    assert.equal(outcome, 'downloaded')
    assert.equal(downloads.length, 1)
    assert.equal(downloads[0].name, 'Rush-records.csv')
    assert.equal(await downloads[0].text(), 'Date\r\n')
  }
  assert.equal(desktop.shared.length, 0)
})

test('CSV export: closing the share sheet is not an error, and does not download', async () => {
  const { outcome, downloads } = await exportCsv(fakeNavigator({ fail: new DOMException('Cancelled', 'AbortError') }))
  assert.equal(outcome, 'cancelled')
  assert.equal(downloads.length, 0)
})

test('CSV export: any other share failure reaches the caller', async () => {
  await assert.rejects(exportCsv(fakeNavigator({ fail: new DOMException('Not allowed', 'NotAllowedError') })), { name: 'NotAllowedError', message: 'Not allowed' })
})

test('time budget: estimate from finish times', () => {
  const at = mins => new Date(Date.UTC(2026, 11, 1, 15, 0) + mins * 60000).toISOString()
  assert.equal(minutesUsed([]), 0)
  assert.equal(minutesUsed([at(0)]), FIRST_STEP_MINUTES)
  assert.equal(minutesUsed([at(10), at(0), at(5)]), FIRST_STEP_MINUTES + 10, 'order does not matter')
  assert.equal(minutesUsed([at(0), at(120)]), FIRST_STEP_MINUTES + MAX_STEP_MINUTES, 'a long gap was a break')
  assert.equal(minutesUsed([at(0), 'garbage']), FIRST_STEP_MINUTES)
  const day = Array.from({ length: 8 }, (_, i) => at(i * 8)) // 5 + 7 * 8 = 61
  assert.deepEqual(timeBudgetState({ completedAt: day, budgetMinutes: 60 }), { show: true, used: 61, budget: 60 })
  assert.equal(timeBudgetState({ completedAt: day, budgetMinutes: 90 }).show, false)
  assert.equal(timeBudgetState({ completedAt: day, budgetMinutes: null }).show, false, 'no budget, no card')
  assert.equal(timeBudgetState({ completedAt: day, budgetMinutes: 0 }).show, false)
  assert.equal(timeBudgetState().show, false)
})

// Every course the second grade plan and Jett's free choice use, with its report subject.
const COURSE_SUBJECTS = {
  'math-facts': 'math', 'math-strategies': 'math', 'times-tables': 'math', 'math-ideas': 'math', 'math-practice': 'math', 'easy-math': 'math',
  'reading-2': 'reading', 'word-work-2': 'words', 'sight-words': 'words', 'grammar-2': 'grammar', 'writing-2': 'writing',
  'science-2': 'science', 'social-2': 'social', 'mind-quest': 'enrichment', 'typing-1': 'enrichment', 'money-smart': 'enrichment',
  'spanish-kids-1': 'spanish', 'spanish-easy': 'spanish', checkups: 'checkup', 'coding-with-ai': 'other',
  'reading-skills': 'reading', 'grammar-ideas': 'grammar', 'science-practice': 'science', 'social-practice': 'social',
}

test('every course slug maps to its subject', () => {
  for (const [slug, subject] of Object.entries(COURSE_SUBJECTS)) assert.equal(subjectForCourse(slug), subject, slug)
  assert.equal(subjectForCourse('math-facts', 'offline'), 'offline')
  assert.equal(subjectForCourse(null, 'next_lesson'), 'other')
  assert.equal(subjectName('words'), 'Word work')
  assert.equal(subjectName('enrichment'), 'Enrichment')
  assert.equal(subjectName('checkup'), 'Check-ups')
})

test('weekly reports distinguish offline handoffs from digital completions', () => {
  const step = { kind: 'offline', completed: false, review_state: 'pending' }
  assert.equal(stepResult(step), 'Waiting for a parent')
  assert.equal(stepResult({ ...step, review_state: 'correction' }), 'Try again')
  assert.equal(stepResult({ ...step, review_state: 'approved', completed: true }), 'Parent verified')
  assert.equal(stepResult({ ...step, review_state: 'open', completed: true }), 'Done')
  assert.equal(stepResult({ ...step, review_state: 'approved' }), 'Not done')
  assert.equal(stepResult({ ...step, skipped: true }), 'Skipped')
  assert.equal(stepResult({ ...step, kind: 'lesson' }), 'Not done')
  const waiting = { day: '2026-12-18', weekday: 5, school_day: true, planned: 1, steps: [step] }
  const report = shapeReport({ days: [waiting], totals: { planned: 1 } }, map)
  assert.equal(report.days[0].status, 'review')
  assert.equal(report.days[0].completed, 0)
  assert.equal(report.days[0].steps[0].result, 'Waiting for a parent')
})
