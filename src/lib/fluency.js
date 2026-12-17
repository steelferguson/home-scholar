// Oral reading fluency check (SECOND_GRADE_PLAN.md 7.4), run by a parent: the
// child reads a passage aloud for one minute, the parent taps each missed word
// and then the last word read. Pure scoring rules, mirrored by
// save_fluency_check() in scripts/setup_engagement.sql (it recomputes the
// score from words_read, errors and seconds). Change both together.

export const CHECK_SECONDS = 60
// A common end-of-second-grade benchmark (words correct per minute).
export const BENCHMARK = { low: 90, high: 100 }

// The passage as a flat list of words to tap, keeping punctuation on the word
// so it reads naturally: [{ i, text, paragraph }].
export function passageWords(passage) {
  const words = []
  for (const [p, paragraph] of (Array.isArray(passage) ? passage : []).entries()) {
    for (const text of String(paragraph?.text || '').split(/\s+/)) {
      if (/[A-Za-z0-9]/.test(text)) words.push({ i: words.length, text, paragraph: p })
    }
  }
  return words
}

// words_read: how many words up to and including the last word read.
// errors: missed words among those. seconds: how long the reading took.
export function scoreCheck({ wordsRead, errors, seconds = CHECK_SECONDS }) {
  const read = Math.max(0, Math.floor(Number(wordsRead) || 0))
  const missed = Math.min(read, Math.max(0, Math.floor(Number(errors) || 0)))
  const secs = Math.min(600, Math.max(1, Math.round(Number(seconds) || CHECK_SECONDS)))
  const correct = read - missed
  return {
    wordsRead: read,
    errors: missed,
    seconds: secs,
    wordsCorrect: correct,
    wcpm: Math.round(correct * 60 / secs),
    accuracy: read ? Math.round(correct * 100 / read) : 0,
  }
}

// From the tapped state: misses is a Set (or array) of word indexes, last is
// the index of the last word read (null: the whole passage).
export function scoreTaps({ words, misses, last, seconds }) {
  const lastIndex = last == null ? words.length - 1 : Math.min(words.length - 1, Math.max(0, last))
  const wordsRead = words.length ? lastIndex + 1 : 0
  const errors = [...(misses || [])].filter(i => i <= lastIndex).length
  return scoreCheck({ wordsRead, errors, seconds })
}

// Toggle a miss (tap again to undo).
export function toggleMiss(misses, i) {
  const next = new Set(misses)
  if (next.has(i)) next.delete(i); else next.add(i)
  return next
}

// A short, kind reading of a score for the parent.
export function describeScore({ wcpm, accuracy }) {
  const pace = wcpm >= BENCHMARK.low ? 'at or above the end-of-year benchmark' : wcpm >= 70 ? 'getting close to the end-of-year benchmark' : 'building toward the end-of-year benchmark'
  const acc = accuracy >= 95 ? 'very accurate' : accuracy >= 90 ? 'accurate' : 'a few too many slips: try an easier passage or reread this one'
  const text = `${pace}; ${acc}.`
  return text[0].toUpperCase() + text.slice(1)
}

// Past checks for the trend list, oldest first, at most n.
export function trend(rows = [], n = 12) {
  return rows.slice().sort((a, b) => String(a.school_day || a.created_at).localeCompare(String(b.school_day || b.created_at))).slice(-n)
}
