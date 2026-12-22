import { useCallback } from 'react'

// onHear for a lesson: saves which word he asked for, for the parent page
// (lib/wordTaps.js). Best effort: nothing waits for it, and a missing table or
// a dropped network changes nothing for him. Loaded on demand, so
// /preview.html (no family) never loads the Supabase client.
export function useWordTapLog(profile, lessonId) {
  const profileId = profile?.role === 'child' ? profile.id : null
  return useCallback((word, meaning) => {
    if (!profileId || !lessonId) return
    Promise.all([import('../supabaseClient'), import('../lib/wordTaps')])
      .then(([{ supabase }, { logWordTap }]) => logWordTap(supabase, { profileId, lessonId, word, meaning }))
      .catch(() => {})
  }, [profileId, lessonId])
}
