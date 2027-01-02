import test from 'node:test'
import assert from 'node:assert/strict'
import {
  QUEST, addDays, isoWeekday, weekStart, dayStatus, streakFrom, questProgress, streakMessage,
  clampMinutes, readingLogProblem, readingLogRow, logDetails, countBookLogs, bookShelf, stepForm,
} from '../src/lib/engagement.js'

const done = { total: 9, done: 9, skipped: 0 }
const partial = { total: 9, done: 4, skipped: 0 }
const sick = { total: 9, done: 0, skipped: 9 }
// 2026-12-14 is a Monday.
const MON = '2026-12-14'

test('dates and weeks', () => {
  assert.equal(isoWeekday(MON), 1)
  assert.equal(isoWeekday('2026-12-20'), 7)
  assert.equal(weekStart('2026-12-20'), MON)
  assert.equal(weekStart(MON), MON)
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(weekStart('2027-01-01'), '2026-12-28')
})

test('day status', () => {
  assert.equal(dayStatus(undefined), 'none')
  assert.equal(dayStatus(done), 'done')
  assert.equal(dayStatus(partial), 'partial')
  assert.equal(dayStatus(sick), 'rest')
  assert.equal(dayStatus({ total: 9, done: 7, skipped: 2 }), 'done', 'skipped steps do not count')
  assert.equal(dayStatus({ total: 9, done: 6, skipped: 2 }), 'partial')
})

test('streak: weekends and sick days never break it, a missed weekday does', () => {
  // Thu 12-10, Fri 12-11 done; weekend nothing; Mon done; Tue sick; Wed done; Thu today not yet.
  const days = { '2026-12-10': done, '2026-12-11': done, '2026-12-14': done, '2026-12-15': sick, '2026-12-16': done, '2026-12-17': { total: 9, done: 2, skipped: 0 } }
  const s = streakFrom(days, '2026-12-17')
  assert.equal(s.current, 4)
  assert.equal(s.best, 4)
  assert.equal(s.today_done, false)
  assert.deepEqual(s.week.map(d => d.status), ['done', 'rest', 'done', 'today', 'upcoming'])
  // Today done.
  const s2 = streakFrom({ ...days, '2026-12-17': done }, '2026-12-17')
  assert.equal(s2.current, 5)
  assert.equal(s2.today_done, true)
  // A weekday with no plan at all ends it (Wed missing), and so does an unfinished one.
  const gap = { '2026-12-14': done, '2026-12-15': done, '2026-12-17': done }
  const s3 = streakFrom(gap, '2026-12-17')
  assert.equal(s3.current, 1)
  assert.equal(s3.best, 2)
  assert.deepEqual(s3.week.map(d => d.status), ['done', 'done', 'missed', 'done', 'upcoming'])
  assert.equal(streakFrom({ '2026-12-15': done, '2026-12-16': partial }, '2026-12-17').current, 0)
})

test('streak: today pending keeps yesterday’s count; weekend days count as a bonus', () => {
  assert.equal(streakFrom({ '2026-12-16': done }, '2026-12-17').current, 1)
  assert.equal(streakFrom({ '2026-12-11': done, '2026-12-12': done, '2026-12-14': done }, '2026-12-14').current, 3)
  // Saturday today, nothing yet: Friday still holds.
  assert.equal(streakFrom({ '2026-12-18': done }, '2026-12-19').current, 1)
})

test('streak: nothing yet', () => {
  const s = streakFrom({}, '2026-12-17')
  assert.deepEqual([s.current, s.best, s.today_done], [0, 0, false])
  assert.deepEqual(s.week.map(d => d.status), ['none', 'none', 'none', 'today', 'upcoming'])
  // Days before the first plan day show as none, not missed.
  assert.deepEqual(streakFrom({ '2026-12-16': done }, '2026-12-17').week.map(d => d.status), ['none', 'none', 'done', 'today', 'upcoming'])
  // Future rows are ignored.
  assert.equal(streakFrom({ '2026-12-30': done }, '2026-12-17').best, 0)
})

test('streak message is never a scolding', () => {
  const messages = [
    streakMessage({ current: 0, best: 0 }), streakMessage({ current: 0, best: 6 }), streakMessage({ current: 3, best: 6 }),
    streakMessage({ current: 1, best: 1, today_done: true }), streakMessage({ current: 5, best: 5, today_done: true }),
  ]
  assert.match(messages[1], /fresh start/i)
  for (const m of messages) {
    assert.doesNotMatch(m, /lost|broke|broken|missed|fail|lose|sad|\u2014/i)
  }
})

test('quest', () => {
  assert.deepEqual(QUEST.map(q => [q.id, q.target]), [['plan_days', 4], ['passages', 5], ['books', 3], ['skills', 1]])
  const q = questProgress({ plan_days: 4, passages: 2, books: 3, skills: 0 })
  assert.equal(q.complete, false)
  assert.deepEqual(q.parts.map(p => p.done), [true, false, true, false])
  assert.equal(questProgress({ plan_days: 5, passages: 5, books: 3, skills: 2 }).complete, true)
  assert.deepEqual(questProgress({ plan_days: -1, passages: 2.7, books: 'x' }).parts.map(p => p.count), [0, 2, 0, 0])
})

test('reading log rows and checks', () => {
  assert.equal(clampMinutes(0), 5)
  assert.equal(clampMinutes(22), 20)
  assert.equal(clampMinutes(1000), 180)
  assert.equal(readingLogProblem({ title: ' ', minutes: 20, stars: 3 }), 'Write the name of your book.')
  assert.match(readingLogProblem({ title: 'Frog and Toad', minutes: 20, stars: 0 }), /stars/)
  assert.equal(readingLogProblem({ title: 'Frog and Toad', minutes: 20, stars: 4 }), null)
  const row = readingLogRow('rush', { title: '  Frog and Toad ', minutes: 23, stars: 4, sentence: ' Toad lost a button. ' })
  assert.deepEqual(row, { profile_id: 'rush', lesson_id: null, kind: 'reading_log', mode: 'typed', title: 'Frog and Toad', prompt: null,
    body: 'Toad lost a button.', planner: { minutes: 25, stars: 4 }, checklist: [] })
  assert.equal(readingLogRow('rush', { title: 'X', minutes: 5, stars: 1, sentence: '' }).body, null)
  assert.deepEqual(logDetails({ planner: [] }), { minutes: 0, stars: 0 })
  assert.deepEqual(logDetails(row), { minutes: 25, stars: 4 })
})

test('book logs this week: one per book per day', () => {
  const at = (day, hour = 15) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00-06:00`).toISOString()
  const rows = [
    { kind: 'reading_log', title: 'Frog and Toad', created_at: at('2026-12-14') },
    { kind: 'reading_log', title: 'frog and toad ', created_at: at('2026-12-14', 18) },
    { kind: 'reading_log', title: 'Frog and Toad', created_at: at('2026-12-15') },
    { kind: 'reading_log', title: 'Magic Tree House', created_at: at('2026-12-15') },
    { kind: 'reading_log', title: 'Old', created_at: at('2026-12-13') },
    { kind: 'writing', title: 'Robot', created_at: at('2026-12-15') },
  ]
  assert.equal(countBookLogs(rows, '2026-12-17'), 3)
  const shelf = bookShelf(rows.map((r, i) => ({ ...r, id: i, planner: { minutes: 10, stars: 3 } })), '2026-12-17')
  assert.equal(shelf.logs.length, 5)
  assert.equal(shelf.totalMinutes, 50)
  assert.equal(shelf.books, 3)
  assert.equal(shelf.thisWeek, 3)
  assert.equal(shelf.logs[0].title, 'Frog and Toad')
})

test('which offline step opens the reading log', () => {
  assert.equal(stepForm({ kind: 'offline', title: 'Read a real book for 20 minutes', label: 'Reading time' }), 'reading_log')
  assert.equal(stepForm({ kind: 'offline', title: 'Reading passage #1', label: 'Reading comprehension' }), null)
  assert.equal(stepForm({ kind: 'offline', title: 'Writing on paper', label: 'Writing' }), null)
  assert.equal(stepForm({ kind: 'offline', title: 'Build a block tower', label: 'Hands-on' }), null)
  assert.equal(stepForm({ kind: 'offline', title: 'Anything', form: 'reading_log' }), 'reading_log')
  assert.equal(stepForm({ kind: 'offline', title: 'Read a book', form: 'other' }), null)
  assert.equal(stepForm({ kind: 'next_lesson', title: 'Reading' }), null)
})
