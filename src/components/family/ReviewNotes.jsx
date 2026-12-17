import { useEffect, useState } from 'react'
import { loadNotes } from '../../lib/workItems'

// Child-facing card: the latest stickers and notes a parent left in the review
// queue. Renders nothing when there are none or work_items is not set up, so
// it is safe to mount anywhere on a child's page:
//   <ReviewNotes client={supabase} profile={active} />
// `client` is the Supabase client, passed in so previews can use mock data.
export default function ReviewNotes({ client, profile, limit = 3 }) {
  const profileId = profile?.role === 'child' ? profile.id : null
  const [notes, setNotes] = useState({ for: null, rows: [] })

  useEffect(() => {
    if (!profileId) return
    let stale = false
    loadNotes(client, profileId, limit).then(rows => { if (!stale) setNotes({ for: profileId, rows }) })
    return () => { stale = true }
  }, [client, profileId, limit])

  const rows = notes.for === profileId ? notes.rows : []
  if (!rows.length) return null
  return <section aria-labelledby="review-notes-heading" data-testid="review-notes"
    className="rounded-3xl bg-gradient-to-br from-amber-100 to-pink-100 border-2 border-amber-300 p-4 shadow-md">
    <h2 id="review-notes-heading" className="text-xl font-extrabold text-rose-900 mb-2">💌 Notes from Mom and Dad</h2>
    <ul className="grid gap-2">
      {rows.map(row => <li key={row.id} className="flex items-start gap-3 rounded-2xl bg-white/80 px-3 py-2">
        <span className="text-4xl leading-none" aria-hidden="true">{row.sticker || '💬'}</span>
        <span className="flex-1">
          <span className="block text-sm font-bold text-stone-500">{row.title}</span>
          {row.parent_note && <span className="block text-lg font-semibold text-stone-900">{row.parent_note}</span>}
        </span>
      </li>)}
    </ul>
  </section>
}
