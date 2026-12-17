// The daily app time budget (SECOND_GRADE_PLAN.md 8.3): when the friendly
// "That is enough screen time for today" card shows. Pure, tested in
// tests/report.test.js. Inputs come from child_screen_time_today()
// (scripts/setup_reports.sql): today's budget in minutes (null for none) and
// the times today's plan steps were finished.
//
// The app does not log time on task, so minutes are estimated from finish
// times: the gap between two finished steps counts as time on the second
// step, up to MAX_STEP_MINUTES (a longer gap was a break); the first step of
// the day counts FIRST_STEP_MINUTES.
export const MAX_STEP_MINUTES = 20
export const FIRST_STEP_MINUTES = 5

export function minutesUsed(completedAt = []) {
  const times = completedAt.map(t => new Date(t).getTime()).filter(Number.isFinite).sort((a, b) => a - b)
  if (!times.length) return 0
  let total = FIRST_STEP_MINUTES
  for (let i = 1; i < times.length; i++) total += Math.min(MAX_STEP_MINUTES, (times[i] - times[i - 1]) / 60000)
  return Math.round(total)
}

// { show, used, budget }: show once the estimate reaches the budget. No
// budget (null, 0 or not a number) never shows.
export function timeBudgetState({ completedAt = [], budgetMinutes = null } = {}) {
  const budget = Number.isFinite(budgetMinutes) && budgetMinutes > 0 ? budgetMinutes : null
  const used = minutesUsed(completedAt)
  return { show: budget != null && used >= budget, used, budget }
}
