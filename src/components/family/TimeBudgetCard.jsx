import { timeBudgetState } from '../../lib/timeBudget'

// The friendly stop card for the daily app time budget. Pass today's budget
// and plan step finish times (child_screen_time_today() in
// scripts/setup_reports.sql: { daily_minutes_budget, completed_at }). Renders
// nothing until the estimate (src/lib/timeBudget.js) reaches the budget, or
// when there is no budget. It does not lock anything: a grown-up decides.
export default function TimeBudgetCard({ budgetMinutes, completedAt, name, onClose }) {
  const { show, used } = timeBudgetState({ budgetMinutes, completedAt })
  if (!show) return null
  return <section role="status" data-testid="time-budget-card"
    className="mx-auto my-4 grid max-w-md gap-3 rounded-3xl border-4 border-amber-300 bg-amber-50 p-6 text-center text-stone-800 shadow-sm">
    <div className="text-6xl" aria-hidden="true">🌳</div>
    <h2 className="text-2xl font-bold">That is enough screen time for today</h2>
    <p className="text-lg">{name ? `Great work, ${name}! ` : 'Great work! '}You have done about {used} minutes in the app today. Time to read a book, play outside, or build something.</p>
    {onClose && <button type="button" onClick={onClose} className="justify-self-center rounded-full bg-amber-300 px-6 py-3 text-lg font-bold text-amber-950">OK</button>}
  </section>
}
