import { useState, useEffect, useCallback } from 'react'
import { useFamily } from './useFamily'
import { supabase } from '../supabaseClient'
import { awardCoins, spendCoins as spendSavedCoins } from '../lib/coins'

const DEFAULT_STATE = { coins: 0, streak_days: 0, last_played_at: null }

// Yesterday computed via setDate so DST-length days compare correctly
function yesterdayString() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d.toDateString()
}

async function readPlayerState(userId, profileId) {
  const { data, error } = await supabase
    .from('player_state').select('*').eq('user_id', userId).eq('profile_id', profileId).maybeSingle()
  if (error) throw new Error('Could not load coins. Please try again.')
  return data || DEFAULT_STATE
}

async function writePlayerState(userId, profileId, updates) {
  const { data, error } = await supabase
    .from('player_state')
    .upsert({ user_id: userId, profile_id: profileId, ...updates }, { onConflict: 'user_id,profile_id' })
    .select()
  if (error || !data?.[0]) throw new Error('Could not save coins. Please try again.')
  return data[0]
}

// Coins + daily streak for the kids' game loop (player_state table),
// plus quiz round history (quiz_results table).
//
// Local state is a display cache only. Coins change in the database
// (lib/coins.js), and the streak re-reads the stored row first, so a
// slow/failed initial load or a second open tab can't clobber the balance.
export function usePlayerState(userId) {
  const { active } = useFamily()
  const profileId = active.id
  const [state, setState] = useState(DEFAULT_STATE)

  useEffect(() => {
    if (!userId) return
    let stale = false
    supabase.from('player_state').select('*').eq('user_id', userId).eq('profile_id', profileId).maybeSingle()
      .then(({ data }) => { if (!stale && data) setState(data) })
    return () => { stale = true }
  }, [userId, profileId])

  const fetchFresh = useCallback(() => readPlayerState(userId, profileId), [userId, profileId])

  // The round's coins, apart from its result so a failed save can be retried
  // alone. roundKey names the round: its coins are added once however often it is sent.
  const bankCoins = useCallback(async (coinsEarned, roundKey) => {
    const coins = await awardCoins(supabase, profileId, coinsEarned, roundKey)
    setState(current => ({ ...current, coins }))
  }, [profileId])

  // The round's history row and the daily streak. Its coins go through bankCoins.
  const recordQuizResult = useCallback(async (lessonId, correctCount, totalCount, coinsEarned) => {
    const resultInsert = supabase.from('quiz_results').insert({
      user_id: userId, profile_id: profileId,
      lesson_id: lessonId,
      correct_count: correctCount,
      total_count: totalCount,
      coins_earned: coinsEarned,
    })

    const fresh = await fetchFresh()

    // Streak: playing on consecutive days grows it; a same-day round keeps it
    const today = new Date().toDateString()
    const last = fresh.last_played_at ? new Date(fresh.last_played_at).toDateString() : null
    let streak = fresh.streak_days
    if (last === today) { /* already counted today */ }
    else if (last === yesterdayString()) streak += 1
    else streak = 1

    const [result, saved] = await Promise.all([
      resultInsert,
      writePlayerState(userId, profileId, { streak_days: streak, last_played_at: new Date().toISOString() }),
    ])
    setState(current => ({ ...saved, coins: current.coins }))
    if (result.error) throw new Error('Could not save your quiz result.')
  }, [userId, profileId, fetchFresh])

  const spendCoins = useCallback(async (amount) => {
    const coins = await spendSavedCoins(supabase, profileId, amount)
    if (coins === null) {
      setState(await fetchFresh())
      return false
    }
    setState(current => ({ ...current, coins }))
    return true
  }, [profileId, fetchFresh])

  return { playerState: state, bankCoins, recordQuizResult, spendCoins }
}
