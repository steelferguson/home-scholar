import { useEffect, useState, useSyncExternalStore } from 'react'
import { photosState } from '../lib/paperPhotos'
import { outbox } from '../lib/photoOutbox'

// 'checking', 'ready', 'missing' or 'unknown' (src/lib/paperPhotos.js). Pass
// no client to skip asking.
export function usePhotosState(client) {
  const [state, setState] = useState('checking')
  useEffect(() => {
    if (!client) return undefined
    let live = true
    photosState(client).then(value => { if (live) setState(value) })
    return () => { live = false }
  }, [client])
  return state
}

// { jobs, sent }: photos waiting on this device, and how many each piece has
// had sent since the page opened.
export const useOutbox = () => useSyncExternalStore(outbox.subscribe, outbox.snapshot)
