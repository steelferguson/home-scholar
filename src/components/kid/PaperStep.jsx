import { useState } from 'react'
import { paperRow } from '../../lib/paperPhotos'
import { outbox } from '../../lib/photoOutbox'
import { usePhotosState } from '../../hooks/usePaperPhotos'
import Sheet from './Sheet'
import PaperPhoto from './PaperPhoto'
import './paper.css'

// Which cards have had a picture sent, so a finished card does not ask twice.
const key = (profile, step) => `paper-photo:${profile.id}:${step.school_day}:${step.step_id || step.title}`
function wasSent(profile, step) {
  try {
    const sent = localStorage.getItem(key(profile, step))
    // A parent can ask for changes even after a photo was submitted.
    return step.review_state === 'correction' ? sent === String(step.revision) : sent !== null
  } catch { return false }
}

// The camera on a plan card that is done on paper (handwriting, any other
// off-screen card). Sending a picture also reports the card; "I did it" next to
// it still reports it without one. Shows nothing until photos are set up.
//   onDone()  report the card (left out while pending or done)
export default function PaperStep({ client, profile, step, disabled, onDone }) {
  const state = usePhotosState(client)
  const [open, setOpen] = useState(false)
  const [photos, setPhotos] = useState([])
  const [saving, setSaving] = useState(false)
  const [sent, setSent] = useState(() => wasSent(profile, step))
  if (state !== 'ready') return null
  if (sent) return <span className="pp-stepnote">Picture added</span>

  const close = () => { setOpen(false); setPhotos([]) }
  const send = async () => {
    setSaving(true)
    const workItemId = crypto.randomUUID()
    await outbox.add(photos, { profileId: profile.id, workItemId, row: paperRow(profile.id, { title: step.title, prompt: step.note }) })
    void outbox.flush(client, [profile.id])
    try { localStorage.setItem(key(profile, step), String(step.revision ?? 0)) } catch { /* private mode */ }
    setSent(true); setSaving(false); close()
    if (!step.completed) onDone?.()
  }
  return <>
    <button type="button" className="pp-step" disabled={disabled} onClick={() => setOpen(true)}>
      <svg aria-hidden="true" className="inline-block align-middle mr-1" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M2 7h5l2-3h6l2 3h5v13H2z" /><circle cx="12" cy="13" r="4" />
      </svg>
      Add a picture
    </button>
    {open && <Sheet title={step.title} onClose={close} testId="paper-step-sheet">
      <div className="pp-sheet">
        <p>Put your paper flat in good light. Get all of it in the picture.</p>
        <PaperPhoto photos={photos} onChange={setPhotos} disabled={saving} />
        {photos.length > 0 && <button type="button" className="pp-send" disabled={saving} onClick={send}>{saving ? 'Saving…' : onDone ? 'Send it, I’m done!' : 'Send it'}</button>}
      </div>
    </Sheet>}
  </>
}
