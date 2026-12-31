import { HOME_BASE } from '../components/family/shell/planTransfer.js'
import { planState } from './dailyPlan.js'

// A navigation request can focus the learner's own plan, never select
// a profile, mark a step done or supply a return destination.
export function homeBaseDay(search, steps, returning = false) {
  if (!returning && (search.get('from') !== 'home-base' || search.get('focus') !== 'next')) return null
  return { next: planState(steps).next, back: HOME_BASE + '/buddy#my-day' }
}
