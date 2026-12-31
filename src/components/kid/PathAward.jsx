import { useCallback, useEffect, useRef } from 'react'
import { useQuery, queryData } from '../../hooks/useQuery'
import { useVisibleRefresh } from '../../hooks/useLearnerSync'
import { supabase } from '../../supabaseClient'

const awards = [
  ['comet', 'Comet Pilot', 1],
  ['dragon', 'Dragon Scout', 5],
  ['moon', 'Moon Mage', 12],
]


export default function PathAward({ id }) {
  const load = useCallback(() => queryData(supabase.rpc('my_path_suits_v1', { p_profile_id: id })), [id])
  const query = useQuery(id, load)
  useVisibleRefresh(query.error ? query.retry : query.refresh)
  const earned = query.data?.version === 1 && Array.isArray(query.data.earned)
    ? awards.filter(([key]) => query.data.earned.includes(key)) : []
  const last = earned.at(-1)
  const key = last && 'path-reveal/' + id + '/' + last[0]
  const reveal = useRef(null)
  useEffect(() => {
    if (!key) return
    try { if (sessionStorage.getItem(key)) return } catch { /* Private browsing */ }
    const dialog = reveal.current
    dialog.showModal()
    return () => dialog.close()
  }, [key])
  if (!last) return null
  const remember = () => {
    try { sessionStorage.setItem(key, 'seen') } catch { /* Private browsing */ }
  }
  const badge = <div className="path-award">
    <svg aria-hidden="true" viewBox="0 0 72 72" width="62" height="62">
      <path fill="#ff807b" d="M20 39 11 69 27 63 35 71 43 45 57 69 56 38Z"/>
      <circle cx="35" cy="29" r="26" fill="#ffce54" stroke="#fff2bc" strokeWidth="5"/>
      <path fill="#713994" d="M35 10 40 23 54 29 40 34 35 48 30 34 16 29 30 23Z"/>
    </svg>
    <div><strong>You earned {last[1]}!</strong>
      <p>{last[2] === 1 ? 'Your first path lesson!' : last[2] + ' different path lessons!'} Wear your suit in Buddy’s closet in Home Base.</p>
    </div>
  </div>
  return <>
    <aside role="status">{badge}</aside>
    <dialog ref={reveal} className="path-reveal" aria-label="Buddy milestone" onCancel={remember}>
      {badge}
      <button onClick={() => { remember(); reveal.current.close() }}>Back to my path</button>
    </dialog>
  </>
}
