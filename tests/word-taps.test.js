import test from 'node:test'
import assert from 'node:assert/strict'
import { logWordTap, loadWordTaps, summarizeTaps, practiceList, weekRange, topWordsOfWeek } from '../src/lib/wordTaps.js'

const row = (word, taps, last_day, lesson = 'a', meaning = null) => ({ word, taps, last_day, lesson_id: lesson, lesson_title: `Lesson ${lesson}`, course_title: 'Science', meaning })

test('logWordTap is best effort', async () => {
  const calls = []
  const client = { rpc: async (...args) => { calls.push(args); return { data: 1, error: null } } }
  assert.equal(await logWordTap(client, { profileId: 'p', lessonId: 'l', word: 'rigid', meaning: 'stiff' }), true)
  assert.deepEqual(calls, [['log_word_tap', { p_profile_id: 'p', p_lesson_id: 'l', p_word: 'rigid', p_meaning: 'stiff' }]])
  assert.equal(await logWordTap(client, { profileId: null, lessonId: 'l', word: 'rigid' }), false)
  assert.equal(calls.length, 1)
  assert.equal(await logWordTap({ rpc: async () => ({ error: { code: 'PGRST202' } }) }, { profileId: 'p', lessonId: 'l', word: 'x' }), false)
  assert.equal(await logWordTap({ rpc: async () => { throw new Error('offline') } }, { profileId: 'p', lessonId: 'l', word: 'x' }), false)
})

test('loadWordTaps tells a missing script from a failure', async () => {
  const answer = result => ({ rpc: async () => result })
  assert.deepEqual(await loadWordTaps(answer({ data: [row('a', 1, '2026-01-05')] }), 'p'), { status: 'ready', rows: [row('a', 1, '2026-01-05')] })
  assert.equal((await loadWordTaps(answer({ error: { code: 'PGRST202', message: 'Could not find the function' } }), 'p')).status, 'missing')
  assert.equal((await loadWordTaps(answer({ error: { message: 'Child profile unavailable' } }), 'p')).status, 'error')
  assert.equal((await loadWordTaps({ rpc: async () => { throw new Error('offline') } }, 'p')).status, 'error')
})

test('summarizeTaps joins a word across lessons, most tapped first', () => {
  const list = summarizeTaps([row('rigid', 2, '2026-01-05', 'a', 'old'), row('solid', 4, '2026-01-06'), row('rigid', 3, '2026-01-07', 'b', 'stiff'), row('flow', 4, '2026-01-07')])
  assert.deepEqual(list.map(w => [w.word, w.taps, w.lastDay]), [['rigid', 5, '2026-01-07'], ['flow', 4, '2026-01-07'], ['solid', 4, '2026-01-06']])
  assert.equal(list[0].meaning, 'stiff', 'the newest meaning')
  assert.deepEqual(list[0].lessons.map(l => l.id), ['b', 'a'])
  assert.deepEqual(summarizeTaps(null), [])
})

test('practiceList: this week first, no word twice, capped', () => {
  const w = word => ({ word })
  assert.deepEqual(practiceList([w('a'), w('b')], [w('c'), w('a'), w('d')], 3).map(x => x.word), ['a', 'b', 'c'])
})

test('topWordsOfWeek asks for Monday to Sunday and never throws', async () => {
  assert.deepEqual(weekRange('2026-01-08'), { from: '2026-01-05', to: '2026-01-11' })
  let args
  const client = { rpc: async (_, a) => { args = a; return { data: [row('a', 1, '2026-01-05'), row('b', 3, '2026-01-06')] } } }
  assert.deepEqual((await topWordsOfWeek(client, 'p', { day: '2026-01-08', max: 1 })).map(x => x.word), ['b'])
  assert.deepEqual(args, { p_profile_id: 'p', p_from: '2026-01-05', p_to: '2026-01-11' })
  assert.deepEqual(await topWordsOfWeek({ rpc: async () => ({ error: { code: '42883' } }) }, 'p'), [])
})
