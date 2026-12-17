import { useState, useEffect, useCallback } from 'react'
import { useFamily } from './useFamily'
import { supabase } from '../supabaseClient'
import { DECK_SLUG, statRows } from '../lib/wordWork'

// Per-profile spelling stats for Word Work, stored in flashcard_progress
// under the spelling-2 deck (card_key = the word). Modeled on useFactStats:
// stats only steer which words come up, so a missing deck, no profile or a
// failed read falls back to an even mix and never blocks the lesson.
export function useSpellingStats() {
  const family = useFamily()
  const profileId = family?.active?.id || null
  const [loaded, setLoaded] = useState(null) // { deckId, stats }

  useEffect(() => {
    let stale = false
    ;(async () => {
      try {
        if (!profileId) throw new Error('no profile')
        const { data: deck } = await supabase.from('flashcard_decks').select('id').eq('slug', DECK_SLUG).maybeSingle()
        if (!deck?.id) throw new Error('no deck')
        const { data } = await supabase.from('flashcard_progress').select('card_key,correct_count,incorrect_count')
          .eq('profile_id', profileId).eq('deck_id', deck.id)
        const stats = Object.fromEntries((data || []).map(row => [row.card_key, row]))
        if (!stale) setLoaded({ deckId: deck.id, stats })
      } catch { if (!stale) setLoaded({ deckId: null, stats: {} }) }
    })()
    return () => { stale = true }
  }, [profileId])

  // spelling = summary.spelling from the WordWork player.
  const record = useCallback(async spelling => {
    if (!loaded?.deckId || !profileId) return
    const now = new Date().toISOString()
    const rows = statRows(spelling, loaded.stats).map(row => ({ ...row, profile_id: profileId, deck_id: loaded.deckId, last_seen_at: now, updated_at: now }))
    if (!rows.length) return
    const { error } = await supabase.from('flashcard_progress').upsert(rows, { onConflict: 'profile_id,deck_id,card_key' })
    if (!error) setLoaded({ deckId: loaded.deckId, stats: { ...loaded.stats, ...Object.fromEntries(rows.map(row => [row.card_key, row])) } })
  }, [loaded, profileId])

  return { ready: loaded !== null, stats: loaded?.stats || {}, record }
}
