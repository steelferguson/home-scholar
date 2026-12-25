import { useEarnedFeedback } from '../../hooks/useFeedback'
import { ARCADE_GEM } from '../game/constants'

// Shown on a results screen after an award: what this finish paid. Unpaid plan
// steps get a plain "Done" instead of a money message. A public child's finish
// carries { coins } and never shows money.
export default function EarnedBanner({ earned, error, className = '' }) {
  useEarnedFeedback(earned, error)
  if (error) return <p role="alert" className={`text-xl font-bold ${className}`}>{error}</p>
  if (!earned) return null
  if ('coins' in earned) return earned.coins > 0 ? <p className={`text-3xl font-black ${className}`} data-testid="earned">+{earned.coins} gems {ARCADE_GEM}</p> : null
  if (earned.cents > 0) return <p className={`text-3xl font-black ${className}`} data-testid="earned">+{earned.cents}¢ 💵</p>
  if (earned.kind === 'unpaid') return <p className={`text-2xl font-black ${className}`} data-testid="earned">Done! ✅</p>
  return <p className={`text-xl font-bold ${className}`} data-testid="earned">{earned.extra ? 'Extra practice complete! No additional earnings.' : 'Daily goal reached! Great practice. 💪'}</p>
}
