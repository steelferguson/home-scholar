import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { forgetLesson, recallLesson, rememberLesson } from '../lib/lessonMemory'

// The two hooks a lesson player needs (rules in lib/lessonMemory.js).
//
//   const saved = useSavedLesson(memoryKey)      // what he left, read once, or null
//   useKeepLesson(memoryKey, () => data, { onReturn })
//
// The function given to useKeepLesson says what to keep right now:
//   an object   keep this (small, plain JSON)
//   null        the attempt is finished and saved: forget it
//   undefined   leave whatever is there (intro screen, still loading)
// It runs after every render and again when the page is hidden or closed, so
// a player only has to keep its state right. onReturn runs when the app comes
// back to the front: restart the current question's clock there.
export function useSavedLesson(key) {
  return useState(() => recallLesson(key))[0]
}

export function useKeepLesson(key, snapshot, { onReturn } = {}) {
  const latest = useRef({ snapshot, onReturn })
  const last = useRef(null)
  useLayoutEffect(() => {
    latest.current = { snapshot, onReturn }
    if (!key) return
    const data = snapshot()
    if (data === undefined) return
    const text = JSON.stringify(data)
    if (text === last.current) return
    last.current = text
    if (data) rememberLesson(key, data)
    else forgetLesson(key)
  })
  useEffect(() => {
    const save = () => {
      const data = key ? latest.current.snapshot() : null
      if (data) rememberLesson(key, data)
    }
    const visible = () => { if (document.visibilityState === 'hidden') save(); else latest.current.onReturn?.() }
    const shown = event => { if (event.persisted) latest.current.onReturn?.() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pagehide', save)
    window.addEventListener('pageshow', shown)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pagehide', save)
      window.removeEventListener('pageshow', shown)
    }
  }, [key])
}
