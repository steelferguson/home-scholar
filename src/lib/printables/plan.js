// The weekly plan checklist and the personalized math sheet. Pure.
import { onPlanDay, DEFAULT_PLAN, rotationPick, rotationCourses, entryName, WEEKDAY_NAMES } from '../dailyPlan.js'
import { hasSkill } from '../mathgen/index.js'
import { isReviewDue } from '../skills.js'

// Readable names for the default plan's courses, used when the course list
// cannot be read.
export const COURSE_NAMES = {
  checkups: 'Getting started', 'math-facts': 'Math Facts', 'math-ideas': 'Math Ideas', 'math-practice': 'Math Practice',
  'reading-2': 'Reading', 'word-work-2': 'Word Work', 'writing-2': 'Writing', 'writing-print': 'Handwriting', 'grammar-2': 'Grammar', 'science-2': 'Science',
  'mind-quest': 'Mind Quest', 'social-2': 'Social Studies', 'typing-1': 'Typing', 'spanish-kids-1': 'Spanish Quest',
  'reading-skills': 'Reading Detective', 'grammar-ideas': 'Grammar Ideas', 'science-practice': 'Science Practice',
  'social-practice': 'Social Studies Practice', 'math-strategies': 'Math Strategies', 'money-smart': 'Money Smart',
  'reading-stories': 'Chapter Stories', 'times-tables': 'Times Tables',
}
export const SCHOOL_DAYS = WEEKDAY_NAMES.slice(0, 5)

// The week as a checklist: one row per plan step, one column per school day.
// A cell is the thing to do that day, or null when the step does not happen.
// Steps that only run once (the Getting started check) are left out, and a
// run of the same lesson (four Math Facts sets) becomes one row "x 4".
// slots: plan template slots ({ kind, config, label }); names: slug -> title.
export function planWeek(slots = DEFAULT_PLAN, names = COURSE_NAMES) {
  const title = slug => names[slug] || COURSE_NAMES[slug] || slug
  const rows = []
  for (const slot of slots || []) {
    const c = slot.config || {}
    if (c.once) continue
    let cells, label
    if (slot.kind === 'course_lesson' || slot.kind === 'next_lesson') {
      label = slot.label || title(c.course)
      cells = SCHOOL_DAYS.map(() => label)
    } else if (slot.kind === 'rotate') {
      const list = c.courses || []
      cells = (c.mode || 'weekday') === 'weekday'
        ? SCHOOL_DAYS.map((_, i) => { const entry = rotationPick(list, i + 1); return entry ? entryName(entry, title) : null })
        : SCHOOL_DAYS.map(() => rotationCourses(list).map(title).join(' or '))
      label = slot.label || [...new Set(cells.filter(Boolean))].join(', ')
    } else if (slot.kind === 'offline') {
      label = slot.label || c.title || 'Off-screen'
      cells = SCHOOL_DAYS.map(() => c.title || label)
    } else if (slot.kind === 'review') {
      label = slot.label || 'Review'
      cells = SCHOOL_DAYS.map(() => 'Review (if one is due)')
    } else continue
    cells = cells.map((cell, i) => onPlanDay(slot, i + 1) ? cell : null)
    if (!cells.some(Boolean)) continue
    const last = rows[rows.length - 1]
    if (last && last.kind === slot.kind && slot.kind === 'course_lesson' && JSON.stringify(last.cells) === JSON.stringify(cells)) { last.times++; continue }
    rows.push({ kind: slot.kind, label, cells, times: 1, offline: slot.kind === 'offline' })
  }
  return rows.map(row => ({ label: row.label, offline: row.offline, times: row.times, cells: row.times > 1 ? row.cells.map(cell => cell && `${cell} x ${row.times}`) : row.cells }))
}

// ---- Personalized practice ----

// The skills to practice on paper: math skills the app can generate that are
// being learned, being practiced, or mastered and due for a review. Level
// follows the state (learning 1, practicing 2, review 3). Path order is kept
// from the map. Returns [] when progress is unknown (fail soft).
export function personalEntries(map, progress, today, { limit = 4 } = {}) {
  if (!map?.skills || !progress) return []
  const out = []
  for (const skill of map.skills) {
    if (skill.subject !== 'math' || !hasSkill(skill.id)) continue
    const rec = progress[skill.id]
    const state = rec?.state
    const level = state === 'learning' ? 1 : state === 'practicing' ? 2 : isReviewDue(rec, today) ? 3 : null
    if (level) out.push({ skill: skill.id, level, reason: state === 'mastered' ? 'review' : state })
  }
  // Practicing first (closest to mastery), then reviews, then new learning.
  const rank = { practicing: 0, review: 1, learning: 2 }
  return out.map((e, i) => ({ e, i })).sort((a, b) => rank[a.e.reason] - rank[b.e.reason] || a.i - b.i).slice(0, limit).map(x => x.e)
}
