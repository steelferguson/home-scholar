// Lesson memory: the ONE way a lesson player remembers an attempt a child
// left partway (back button, another child, a closed app, a sleeping iPad),
// so coming back the same school day goes on from the same question.
//
// API (use these; React players use hooks/useLessonMemory.js on top)
//   attemptMemoryKey(profile, lessonId, { finishPlan, extraPractice })
//                                  key for a lesson wrapper, or null (= keep nothing)
//   lessonMemoryKey({ profileId, lessonId, scope })  the plain key builder
//   recallLesson(key)              the saved data, or null; drops what is out of date
//   rememberLesson(key, data)      save (or replace) what is needed to go on
//   forgetLesson(key)              the attempt is finished and saved
//   fingerprint(value)             short id of the content, so a lesson that
//                                  was changed since starts fresh
// Everything accepts a null key and does nothing, and nothing ever throws.
//
// Rules
//   Who     only a child's plan attempt ("plan") and extra practice from the
//           path or a course page ("extra") are kept, under different keys, so
//           a replay never reads or clears the plan's attempt. The parent
//           preview, grown-ups and free-choice children pass no key.
//   When    an attempt belongs to the school day (Chicago date) it was started
//           on. Any other day starts fresh. Kid visual lessons pass
//           { days: 30 }, because their step is kept in the database across
//           days and the answers must stay with it.
//   What    the same questions (a seed, or the ids of the generated ones, never
//           only an index), his answers so far, and where he was. Save after
//           every answer AND as soon as an answer is wrong, even when the
//           question is not finished: leaving must not wipe a miss.
//   Once    saving, paying and mastery happen at the end of an attempt, never
//           on resume. A finished attempt is kept until its save worked (with
//           `sent: true` once mastery went out), then forgotten.
//   Start over  is allowed and fair: it asks the SAME questions again from the
//           top, and the first answer he ever gave to each question in this
//           attempt is the one that counts, right or wrong. So starting over
//           can neither wipe a miss nor deal easier questions.
//   Clocks  time away never counts: players restart a question's clock when he
//           comes back (onReturn in the hook).
//
// Storage: localStorage, this device only, one entry per attempt:
//   "lesson-memory:v1:<profile>:<scope>:<lesson>" -> { v, day, days, at, data }
// Raise LESSON_MEMORY_VERSION when the shape changes; older entries are then
// removed unread. At most MAX_ENTRIES entries and MAX_TOTAL characters, the
// oldest go first. A damaged entry counts as none. Players must also check
// `data` themselves (their restore functions return null when it does not fit).
import { chicagoDate } from './wallet.js'

export const LESSON_MEMORY_VERSION = 1
export const MAX_ENTRIES = 20
export const MAX_TOTAL = 200000 // characters, all entries together
export const MAX_ENTRY = 30000
const PREFIX = 'lesson-memory:'
const OLD_PREFIXES = ['kid-lesson:'] // before this library

const device = () => { try { return globalThis.localStorage ?? null } catch { return null } }

export function lessonMemoryKey({ profileId, lessonId, scope = 'plan' } = {}) {
  return profileId && lessonId ? `${PREFIX}v${LESSON_MEMORY_VERSION}:${profileId}:${scope}:${lessonId}` : null
}

export function attemptMemoryKey(profile, lessonId, { finishPlan, extraPractice } = {}) {
  if (profile?.role !== 'child' || !finishPlan) return null
  return lessonMemoryKey({ profileId: profile.id, lessonId, scope: extraPractice ? 'extra' : 'plan' })
}

const dayNumber = day => Date.parse(`${day}T00:00:00Z`) / 86400000
function isCurrent(entry, today) {
  const age = dayNumber(today) - dayNumber(entry.day)
  return age >= 0 && age < entry.days
}

function readEntry(storage, key) {
  try {
    const entry = JSON.parse(storage.getItem(key))
    const ok = entry && entry.v === LESSON_MEMORY_VERSION && /^\d{4}-\d\d-\d\d$/.test(entry.day) && entry.days >= 1
      && entry.data && typeof entry.data === 'object'
    return ok ? entry : null
  } catch { return null }
}

const keysOf = storage => Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(Boolean)

// Remove entries that are damaged, from another version or day, or over the
// cap (oldest first). `keep` is never removed for size.
function tidy(storage, today, keep = null) {
  const live = []
  for (const key of keysOf(storage)) {
    if (OLD_PREFIXES.some(p => key.startsWith(p))) { storage.removeItem(key); continue }
    if (!key.startsWith(PREFIX)) continue
    const entry = key.startsWith(`${PREFIX}v${LESSON_MEMORY_VERSION}:`) ? readEntry(storage, key) : null
    if (!entry || !isCurrent(entry, today)) storage.removeItem(key)
    else live.push({ key, at: Number(entry.at) || 0, size: storage.getItem(key).length })
  }
  live.sort((a, b) => (b.key === keep) - (a.key === keep) || b.at - a.at)
  let total = 0
  live.forEach(({ key, size }, i) => {
    total += size
    if (key !== keep && (i >= MAX_ENTRIES || total > MAX_TOTAL)) storage.removeItem(key)
  })
}

export function recallLesson(key, { storage = device(), now = new Date() } = {}) {
  if (!key || !storage) return null
  try {
    tidy(storage, chicagoDate(now))
    return readEntry(storage, key)?.data ?? null
  } catch { return null }
}

// Returns true when it was kept. An attempt keeps the day it was started on,
// so one that runs past midnight does not become tomorrow's.
export function rememberLesson(key, data, { days = 1, storage = device(), now = new Date() } = {}) {
  if (!key || !storage) return false
  if (!data) { forgetLesson(key, { storage }); return false }
  try {
    const today = chicagoDate(now)
    const day = days === 1 ? readEntry(storage, key)?.day ?? today : today
    const text = JSON.stringify({ v: LESSON_MEMORY_VERSION, day, days, at: now.getTime(), data })
    if (text.length > MAX_ENTRY) { storage.removeItem(key); return false }
    try { storage.setItem(key, text) }
    catch { // full: drop every other attempt and try once more
      for (const other of keysOf(storage)) if (other.startsWith(PREFIX) && other !== key) storage.removeItem(other)
      storage.setItem(key, text)
    }
    if (keysOf(storage).filter(k => k.startsWith(PREFIX)).length > MAX_ENTRIES) tidy(storage, today, key)
    return true
  } catch { return false }
}

export function forgetLesson(key, { storage = device() } = {}) {
  if (!key || !storage) return
  try { storage.removeItem(key) } catch { /* private mode */ }
}

export function fingerprint(value) {
  const text = JSON.stringify(value) ?? ''
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return `${(hash >>> 0).toString(36)}.${text.length}`
}

// ---- Helpers for the players' restore functions ----
// A saved queue of positions into `total` items: whole numbers in range, no repeats.
export const isIndexList = (list, total) => Array.isArray(list) && new Set(list).size === list.length
  && list.every(i => Number.isInteger(i) && i >= 0 && i < total)
export const isCount = (n, max = Infinity) => Number.isInteger(n) && n >= 0 && n <= max
