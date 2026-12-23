import { useState } from 'react'
import { paperRow } from '../../lib/paperPhotos'
import { outbox } from '../../lib/photoOutbox'
import { usePhotosState } from '../../hooks/usePaperPhotos'
import Sheet from './Sheet'
import PaperPhoto from './PaperPhoto'
import './paper.css'

// Which cards have had a picture sent, so a finished card does not ask twice.
const key = (profile, step) => `paper-photo:${profile.id}:${step.school_day}:${step.title}`
const wasSent = k => { try { return localStorage.getItem(k) === '1' } catch { return false } }

// The camera on a plan card that is done on paper (handwriting, any other
// off-screen card). Sending a picture also ticks the card; "I did it" next to
// it still ticks it without one. Shows nothing until photos are set up.
//   onDone()  tick the card (left out once it is done)
export default function PaperStep({ client, profile, step, disabled, onDone }) {
  const state = usePhotosState(client)
  const [open, setOpen] = useState(false)
  const [photos, setPhotos] = useState([])
  const [saving, setSaving] = useState(false)
  const [sent, setSent] = useState(() => wasSent(key(profile, step)))
  if (state !== 'ready') return null
  if (sent) return <span className="pp-stepnote"><span aria-hidden="true">📷</span> Picture added</span>

  const close = () => { setOpen(false); setPhotos([]) }
  const send = async () => {
    setSaving(true)
    const workItemId = crypto.randomUUID()
    await outbox.add(photos, { profileId: profile.id, workItemId, row: paperRow(profile.id, { title: step.title, prompt: step.note }) })
    void outbox.flush(client, [profile.id])
    try { localStorage.setItem(key(profile, step), '1') } catch { /* private mode */ }
    setSent(true); setSaving(false); close()
    if (!step.completed) onDone?.()
  }
  return <>
    <button type="button" className="pp-step" disabled={disabled} onClick={() => setOpen(true)}><span aria-hidden="true">📷</span> Add a picture</button>
    {open && <Sheet title={step.title} onClose={close} testId="paper-step-sheet">
      <div className="pp-sheet">
        <p>Put your paper flat in good light. Get all of it in the picture.</p>
        <PaperPhoto photos={photos} onChange={setPhotos} disabled={saving} />
        {photos.length > 0 && <button type="button" className="pp-send" disabled={saving} onClick={send}>{saving ? 'Saving…' : step.completed ? 'Send it' : 'Send it, I’m done!'}</button>}
      </div>
    </Sheet>}
  </>
}
