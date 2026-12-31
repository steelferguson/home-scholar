import { useEffect, useEffectEvent } from 'react'
import { useFamily } from './useFamily'
import { useProgress } from './useProgress'

// A WebView can stay mounted across many visits. Refresh read-only views
// without reloading the page, switching profiles or resetting the player.
export function useVisibleRefresh(refresh, enabled = true) {
  const run = useEffectEvent(refresh)
  useEffect(() => {
    if (!enabled) return
    let timer
    const schedule = () => {
      clearTimeout(timer)
      if (document.hidden || !navigator.onLine) return
      // A single return can emit visibility, pageshow and focus together.
      timer = setTimeout(() => {
        if (document.hidden || !navigator.onLine) return
        run()
        timer = setTimeout(schedule, 60000)
      }, 150)
    }
    const restore = event => { if (event.persisted) schedule() }
    timer = setTimeout(schedule, 60000)
    document.addEventListener('visibilitychange', schedule)
    window.addEventListener('focus', schedule)
    window.addEventListener('online', schedule)
    window.addEventListener('pageshow', restore)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
      window.removeEventListener('focus', schedule)
      window.removeEventListener('online', schedule)
      window.removeEventListener('pageshow', restore)
    }
  }, [enabled])
}

export function useLearnerSync(refresh, enabled = true) {
  const { store } = useFamily()
  const saved = useProgress()
  useVisibleRefresh(() => {
    void store.refreshAssignments()
    void saved.refresh()
    refresh?.()
  }, enabled)
}
