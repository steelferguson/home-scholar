import { useEffect, useState } from 'react'
import { streakFrom, questProgress, chicagoDate } from '../lib/engagement'

// child_engagement() (scripts/setup_engagement.sql) for one child profile.
// Returns null while loading and whenever the RPC is missing or fails, so
// every engagement card can render nothing instead of an error.
// `refresh` reloads it (for example the number of plan steps done).
export function useEngagement(client, profile, refresh = 0) {
  const profileId = profile?.role === 'child' ? profile.id : null
  const [state, setState] = useState({ key: null, data: null })
  const key = `${profileId}/${refresh}`
  useEffect(() => {
    if (!profileId || !client?.rpc) return
    let stale = false
    loadEngagement(client, profileId).then(data => { if (!stale) setState({ key, data }) })
    return () => { stale = true }
  }, [client, profileId, key])
  // Keep showing the last good data while a refresh loads.
  return state.data && state.key?.startsWith(`${profileId}/`) ? state.data : null
}

// Never throws. Fills anything missing from an older function with defaults.
export async function loadEngagement(client, profileId) {
  try {
    const { data, error } = await client.rpc('child_engagement', { p_profile_id: profileId })
    if (error || !data || typeof data !== 'object') return null
    const today = data.today || chicagoDate()
    return {
      today,
      streak: data.streak?.week ? data.streak : streakFrom({}, today),
      quest: Array.isArray(data.quest?.parts) ? data.quest : questProgress({}),
      badges: Array.isArray(data.badges) ? data.badges : [],
    }
  } catch { return null }
}
