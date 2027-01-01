// When to start the times tables. The Times Tables course is never planned on
// its own: once adding and taking away to 20 is mastered, the parent's Today
// page suggests it, and the plan editor swaps one Math Facts set for the next
// Times Tables lesson. Pure functions (tests/times-tables.test.js).
import { rotationCourses } from './dailyPlan.js'

export const TIMES_TABLES = 'times-tables'
// What the daily Math Facts sets report (factSkillsForKey() in skills.js). The
// fact tricks (facts.strategy.*) are ways to get there, not a gate.
export const READY_SKILLS = ['facts.add.within10', 'facts.sub.within10', 'facts.add.within20', 'facts.sub.within20']

// rows: skill_progress_for() rows [{ skill_id, state }], or { [skill id]: row }.
export function timesTablesReady(rows) {
  const state = Array.isArray(rows) ? id => rows.find(row => row.skill_id === id)?.state : id => rows?.[id]?.state
  return READY_SKILLS.every(id => state(id) === 'mastered')
}
export const hasTimesTables = (slots = []) => slots.some(({ config: c = {} }) => c.course === TIMES_TABLES
  || rotationCourses(c.courses).includes(TIMES_TABLES) || Object.values(c.pairs || {}).includes(TIMES_TABLES))

// The template with its last Math Facts set as the next Times Tables lesson; a
// paid slot stays paid. null when it is there already or no set is left to swap.
export function swapInTimesTables(slots = []) {
  const at = slots.findLastIndex(s => ['course_lesson', 'next_lesson'].includes(s.kind) && s.config?.course === 'math-facts')
  if (at < 0 || hasTimesTables(slots)) return null
  return slots.map((s, i) => (i === at ? { kind: 'next_lesson', config: { course: TIMES_TABLES, ...(s.config.iso_days ? { iso_days: s.config.iso_days } : {}) }, paid: Boolean(s.paid), label: 'Times Tables' } : s))
}
