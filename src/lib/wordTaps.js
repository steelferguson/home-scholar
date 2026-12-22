// The words a child tapped to hear (scripts/setup_word_taps.sql): saving a
// tap, reading them back for the parent page, and the lists built from them.
import { chicagoDate, addDays } from './skills.js'
import { weekStart } from './report.js'

export const SCRIPT = 'scripts/setup_word_taps.sql'
export const PRACTICE_WORDS = 20

// Best effort: true when saved, false for anything else (table not there yet,
// no network). Never throws, so a tap always works.
export async function logWordTap(client, { profileId, lessonId, word, meaning }) {
  try {
    if (!profileId || !lessonId || !String(word || '').trim()) return false
    const { error } = await client.rpc('log_word_tap', { p_profile_id: profileId, p_lesson_id: lessonId, p_word: word, p_meaning: meaning || null })
    return !error
  } catch { return false }
}

// Rows from child_word_taps(): one per word and lesson, with the taps in the
// range. from and to are 'YYYY-MM-DD' or null (no limit).
// Returns { status: 'ready' | 'missing' | 'error', rows }.
export async function loadWordTaps(client, profileId, from = null, to = null) {
  try {
    const { data, error } = await client.rpc('child_word_taps', { p_profile_id: profileId, p_from: from, p_to: to })
    if (!error) return { status: 'ready', rows: Array.isArray(data) ? data : [] }
    const missing = ['42883', 'PGRST202'].includes(error.code) || /does not exist|could not find the function/i.test(error.message || '')
    return { status: missing ? 'missing' : 'error', rows: [] }
  } catch { return { status: 'error', rows: [] } }
}

// One entry per word, most tapped first (then latest, then A to Z):
// [{ word, meaning, taps, lastDay, lessons: [{ id, title, course }] }]
// A word looked up in two lessons is one entry with both lessons.
export function summarizeTaps(rows) {
  const words = new Map()
  const newestFirst = [...(rows || [])].filter(r => r?.word).sort((a, b) => String(b.last_day).localeCompare(String(a.last_day)))
  for (const row of newestFirst) {
    const entry = words.get(row.word) || { word: row.word, meaning: null, taps: 0, lastDay: row.last_day, lessons: [] }
    entry.meaning ||= row.meaning || null
    entry.taps += Number(row.taps) || 0
    if (!entry.lessons.some(l => l.id === row.lesson_id)) entry.lessons.push({ id: row.lesson_id, title: row.lesson_title, course: row.course_title })
    words.set(row.word, entry)
  }
  return [...words.values()].sort((a, b) => b.taps - a.taps || String(b.lastDay).localeCompare(String(a.lastDay)) || a.word.localeCompare(b.word))
}

// The words worth practicing: this week's first, then the ones asked for most
// often, no word twice.
export function practiceList(week, overall, max = PRACTICE_WORDS) {
  const seen = new Set()
  return [...(week || []), ...(overall || [])].filter(w => !seen.has(w.word) && seen.add(w.word)).slice(0, max)
}

export const weekRange = (day = chicagoDate()) => ({ from: weekStart(day), to: addDays(weekStart(day), 6) })

// For the weekly summary: the words a child asked for most in the week that
// holds `day` ('YYYY-MM-DD', default today), as summarizeTaps entries. An
// empty list when there are none or the database script has not been run.
export async function topWordsOfWeek(client, profileId, { day, max = 5 } = {}) {
  const { from, to } = weekRange(day)
  const { rows } = await loadWordTaps(client, profileId, from, to)
  return summarizeTaps(rows).slice(0, max)
}
