import { useFamily } from './useFamily'
import { useWallet } from './useWallet'
import { useProgress } from './useProgress'
import { awardCoins } from '../lib/coins'
import { picksFreely, COINS_FIRST, COINS_REPEAT } from '../lib/courseAccess'
import { supabase } from '../supabaseClient'

// Family free choice resolves { cents } (paid by the database); a public child
// resolves { coins } (the database answers 0 for a first finish, -1 for a
// repeat). withCoins: false is for the quiz game, which banks its own coins.
export function useFreeChoiceFinish({ withCoins = true } = {}) {
  const family = useFamily()
  const wallet = useWallet()
  const progress = useProgress()
  if (!picksFreely(family?.active, family?.isFamily)) return null
  return async (lessonId, attemptId) => {
    const { active, isFamily } = family
    const { data, error } = await supabase.rpc('finish_free_choice', {
      p_profile_id: active.id, p_lesson_id: lessonId, p_attempt_id: attemptId,
    })
    if (error || !Number.isInteger(data) || (!isFamily && data !== 0 && data !== -1)) throw new Error('Couldn’t save this lesson. Try again.')
    if (isFamily) {
      await Promise.allSettled([wallet.retry(), progress.retry()])
      return { cents: data }
    }
    const coins = withCoins ? (data === 0 ? COINS_FIRST : COINS_REPEAT) : 0
    if (coins) await awardCoins(supabase, active.id, coins, attemptId) // a retry sends the same attempt
    await Promise.allSettled([progress.retry()])
    return { coins }
  }
}
