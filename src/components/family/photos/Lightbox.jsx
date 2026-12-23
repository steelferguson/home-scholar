import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PhotoImage from './PhotoImage'

const ZOOMS = [1, 2, 3]

// One picture over the whole screen. Tap it (or the buttons) to zoom and drag
// to move around; pinching works too, as on any page.
//   onTurn(photo), onDelete(photo) -> Promise   optional
export default function Lightbox({ client, photos, start = 0, title, onClose, onTurn, onDelete }) {
  const [at, setAt] = useState(start)
  const [zoom, setZoom] = useState(1)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false) // delete, for sure?
  const close = useRef(null), stage = useRef(null), latest = useRef(onClose)
  useEffect(() => { latest.current = onClose })
  useEffect(() => {
    const before = document.activeElement, overflow = document.body.style.overflow
    close.current.focus()
    document.body.style.overflow = 'hidden'
    const key = event => { if (event.key === 'Escape') latest.current() }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = overflow; before?.focus?.() }
  }, [])
  const index = Math.min(at, photos.length - 1)
  const photo = photos[index]
  const show = i => { setAt(i); setZoom(1); setAsking(false) }
  // Zooming keeps the middle of the view (or the place tapped) in the middle.
  const zoomTo = (next, event) => {
    const el = stage.current, box = el.getBoundingClientRect()
    const x = (el.scrollLeft + (event ? event.clientX - box.left : box.width / 2)) / el.scrollWidth
    const y = (el.scrollTop + (event ? event.clientY - box.top : box.height / 2)) / el.scrollHeight
    setZoom(next)
    requestAnimationFrame(() => el.scrollTo(x * el.scrollWidth - box.width / 2, y * el.scrollHeight - box.height / 2))
  }
  const change = async run => { setBusy(true); setAsking(false); try { await run(photo) } finally { setBusy(false) } }
  return createPortal(<div className="ph-light" role="dialog" aria-modal="true" aria-label={title} data-testid="photo-lightbox">
    <div className="ph-lightbar">
      <button type="button" disabled={zoom === ZOOMS.at(-1)} onClick={() => zoomTo(ZOOMS[ZOOMS.indexOf(zoom) + 1])}>Zoom in</button>
      <button type="button" disabled={zoom === 1} onClick={() => zoomTo(ZOOMS[ZOOMS.indexOf(zoom) - 1])}>Zoom out</button>
      {onTurn && <button type="button" disabled={busy} onClick={() => change(onTurn)}>Turn</button>}
      {onDelete && (asking ? <>
        <span>Delete for good?</span>
        <button type="button" onClick={() => change(onDelete)}>Yes, delete</button>
        <button type="button" onClick={() => setAsking(false)}>Keep it</button>
      </> : <button type="button" disabled={busy} onClick={() => setAsking(true)}>Delete</button>)}
      {photos.length > 1 && <>
        <button type="button" disabled={index === 0} onClick={() => show(index - 1)} aria-label="Picture before">‹</button>
        <span>{index + 1} of {photos.length}</span>
        <button type="button" disabled={index === photos.length - 1} onClick={() => show(index + 1)} aria-label="Next picture">›</button>
      </>}
      <button type="button" ref={close} className="ph-close" onClick={onClose}>Close</button>
    </div>
    <div className="ph-stage" ref={stage} data-zoom={zoom} onClick={event => (event.target.closest('.ph-frame') ? zoomTo(zoom === 1 ? 2 : 1, event) : onClose())}>
      <PhotoImage key={photo.path} client={client} photo={photo} alt={`${title}, picture ${index + 1}`} maxHeight="calc(100dvh - 84px)" zoom={zoom} />
    </div>
  </div>, document.body)
}
