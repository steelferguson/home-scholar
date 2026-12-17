import { useState, useEffect, useCallback } from 'react'
import { useFamily } from './useFamily'
import { supabase } from '../supabaseClient'
import { DECK_SLUG, statRows } from '../lib/mathFacts'

const BASE = 'card_key,correct_count,incorrect_count'
// The child's school day, on the same Chicago clock as the wallet.
export const schoolDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })

// Per-profile miss counts for Math Facts, stored in flashcard_progress under
// the math-facts deck. Stats only steer which facts come up, so a missing
// deck or a failed read falls back to an even mix and never blocks practice.
// Speed (fast_days, last_fast_day from scripts/setup_fact_speed.sql) is
// optional: without those columns the speed measure is simply off.
export function useFactStats() {
  const { active } = useFamily()
  const profileId = active.id
  const [loaded, setLoaded] = useState(null) // { deckId, stats, speed }

  useEffect(() => {
    let stale = false
    ;(async () => {
      try {
        const { data: deck } = await supabase.from('flashcard_decks').select('id').eq('slug', DECK_SLUG).maybeSingle()
        if (!deck?.id) throw new Error('no deck')
        const read = columns => supabase.from('flashcard_progress').select(columns).eq('profile_id', profileId).eq('deck_id', deck.id)
        let speed = true
        let { data, error } = await read(`${BASE},fast_days,last_fast_day`)
        if (error) { speed = false; ({ data } = await read(BASE)) }
        const stats = Object.fromEntries((data || []).map(row => [row.card_key, row]))
        if (!stale) setLoaded({ deckId: deck.id, stats, speed })
      } catch { if (!stale) setLoaded({ deckId: null, stats: {}, speed: false }) }
    })()
    return () => { stale = true }
  }, [profileId])

  const record = useCallback(async summary => {
    if (!loaded?.deckId) return
    const rows = statRows(summary, loaded.stats, loaded.speed ? { day: schoolDay() } : {}).map(row => ({ ...row, profile_id: profileId, deck_id: loaded.deckId, last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() }))
    const { error } = await supabase.from('flashcard_progress').upsert(rows, { onConflict: 'profile_id,deck_id,card_key' })
    if (!error) setLoaded({ ...loaded, stats: { ...loaded.stats, ...Object.fromEntries(rows.map(row => [row.card_key, row])) } })
  }, [loaded, profileId])

  return { ready: loaded !== null, stats: loaded?.stats || {}, record }
}
