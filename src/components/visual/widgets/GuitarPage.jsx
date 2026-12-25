import { useEffect, useRef, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'

// One page of the guitar course (the static site in public/guitar), shown in a
// frame that grows to fit it, so the lesson scrolls as one page.
export default function GuitarPage({ page }) {
  const frame = useRef(null)
  const profileId = useFamily()?.active?.id
  const [doc, setDoc] = useState(null)
  const [height, setHeight] = useState(600)

  useEffect(() => {
    if (!doc) return
    const win = doc.defaultView
    const watch = new win.ResizeObserver(() => setHeight(doc.body.offsetHeight))
    watch.observe(doc.body)
    // A link inside the page (a song) changes its length: start it at its top.
    const toTop = () => frame.current?.scrollIntoView({ block: 'start' })
    win.addEventListener('hashchange', toTop)
    return () => { watch.disconnect(); win.removeEventListener('hashchange', toTop) }
  }, [doc])

  // Learned songs live in the person's account (scripts/setup_guitar_songs.sql).
  // With nobody signed in, or before that table exists, the page keeps them in the browser.
  useEffect(() => {
    if (!doc || !profileId) return
    let stale = false
    import('../../../supabaseClient').then(async ({ supabase }) => {
      const songs = () => supabase.from('guitar_songs_learned')
      const { data } = await songs().select('song_id').eq('profile_id', profileId)
      if (stale || !data) return
      doc.defaultView?.Fretwork?.useAccount(data.map(row => row.song_id), async (songId, learned) => {
        const row = { profile_id: profileId, song_id: songId }
        const { error } = learned ? await songs().upsert(row) : await songs().delete().match(row)
        return !error
      })
    }).catch(() => {})
    return () => { stale = true }
  }, [doc, profileId])

  return (
    <iframe ref={frame} title="Guitar course" src={`/guitar/index.html?embed=1#${page}`}
      onLoad={e => setDoc(e.target.contentDocument)} style={{ height }} className="w-full border-0" />
  )
}
