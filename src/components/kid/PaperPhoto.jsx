import { useEffect, useRef, useState } from 'react'
import { MAX_PHOTOS } from '../../lib/paperPhotos'
import { preparePhoto } from '../../lib/paperImage'
import './paper.css'

// Take or choose pictures of a paper: camera or photo library, a look at the
// picture ("Use this picture" / "Take it again"), up to three. Only collects
// them; the owner keeps the list and sends it (src/lib/photoOutbox.js).
//   photos     [{ id, full, thumb, width, height }] from preparePhoto()
//   onChange   (photos) => void
//   max        how many this piece can still take
//   label      the first camera button
export default function PaperPhoto({ photos, onChange, max = MAX_PHOTOS, label = 'Take a picture of your paper', disabled = false }) {
  const camera = useRef(null), library = useRef(null)
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState(null) // the picture to look at before it counts
  const [from, setFrom] = useState(null) // the input used last, for "Take it again"
  const [problem, setProblem] = useState(null)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const open = input => {
    setFrom(input === camera.current ? 'camera' : 'library'); setProblem(null)
    // A web view without camera access may refuse, or do nothing at all: the
    // hint below then points to the photo library.
    try { input.click() } catch { setProblem('The camera did not open. Tap “Choose a photo” instead.') }
  }
  const picked = async event => {
    const file = event.target.files?.[0]
    event.target.value = '' // the same picture can be chosen again
    if (!file) return
    setBusy(true); setProblem(null)
    try { const photo = await preparePhoto(file); if (live.current) setTaken(photo) }
    catch (error) { if (live.current) setProblem(error.message) }
    finally { if (live.current) setBusy(false) }
  }
  const use = () => { onChange([...photos, taken]); setTaken(null); setFrom(null) }
  const again = () => { setTaken(null); open(from === 'library' ? library.current : camera.current) }

  return <div className="pp" data-testid="paper-photo">
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={picked} data-testid="paper-camera" />
    <input ref={library} type="file" accept="image/*" hidden onChange={picked} data-testid="paper-library" />
    {photos.length > 0 && !taken && <ul className="pp-taken" aria-label="Your pictures">
      {photos.map((photo, i) => <li key={photo.id}>
        <Picture bytes={photo.thumb} alt={`Picture ${i + 1}`} />
        <button type="button" className="pp-x" disabled={disabled} aria-label={`Take out picture ${i + 1}`} onClick={() => onChange(photos.filter(p => p !== photo))}>✕</button>
      </li>)}
    </ul>}
    {busy ? <p role="status" className="pp-status">Getting your picture ready…</p>
      : taken ? <div className="pp-look" data-testid="paper-confirm">
        <Picture bytes={taken.full} alt="The picture you took" />
        <p className="pp-ask">Can you read all your words?</p>
        <div className="pp-row">
          <button type="button" className="pp-btn is-yes" autoFocus onClick={use}>Use this picture</button>
          <button type="button" className="pp-btn" onClick={again}>Take it again</button>
        </div>
      </div>
      : photos.length < max ? <div className="pp-row">
        <button type="button" className="pp-btn is-camera" disabled={disabled} onClick={() => open(camera.current)}><span aria-hidden="true">📷</span> {photos.length ? 'Add another page' : label}</button>
        <button type="button" className="pp-btn" disabled={disabled} onClick={() => open(library.current)}>Choose a photo</button>
      </div>
      : <p className="pp-status">That is all the pictures that fit.</p>}
    {problem && <p role="alert" className="pp-problem">{problem}</p>}
    {!busy && !taken && !problem && from === 'camera' && <p className="pp-hint">No camera? Tap “Choose a photo”, or ask a grown-up.</p>}
  </div>
}

// A picture held in memory.
function Picture({ bytes, alt }) {
  const img = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }))
    img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [bytes])
  return <img ref={img} alt={alt} />
}
