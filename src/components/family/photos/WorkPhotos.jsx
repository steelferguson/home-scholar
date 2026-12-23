import { useEffect, useState } from 'react'
import { MAX_PHOTOS, SETUP_NOTE, turnPhoto, deletePhoto } from '../../../lib/paperPhotos'
import { outbox } from '../../../lib/photoOutbox'
import { useOutbox } from '../../../hooks/usePaperPhotos'
import PaperPhoto from '../../kid/PaperPhoto'
import PhotoImage from './PhotoImage'
import Lightbox from './Lightbox'
import './photos.css'

// The pictures of one piece for the parent: read, zoom, turn, delete, add.
//   item       from mergeQueue() (src/lib/workItems.js)
//   onPhotos   (item, photos) => void   after any change
//   state      usePhotosState(client)
//   small      thumbnails in a row (reviewed work); tap to read
export default function WorkPhotos({ client, item, onPhotos, state, small = false }) {
  const { photos } = item
  const [open, setOpen] = useState(null)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(null) // the path being asked about
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const { jobs } = useOutbox()
  const waiting = jobs.filter(job => job.workItemId === item.workItemId).length
  const room = MAX_PHOTOS - photos.length - waiting

  useEffect(() => outbox.onSent(done => { if (done.workItemId === item.workItemId) onPhotos(item, done.photos) }), [item, onPhotos])

  const change = async run => {
    setBusy(true); setError(null)
    try { onPhotos(item, await run()); setDeleting(null) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const remove = photo => change(() => deletePhoto(client, item.workItemId, photo)).then(() => { if (photos.length === 1) setOpen(null) })
  const turn = photo => change(() => turnPhoto(client, item.workItemId, photo))
  // A parent's picture is sent as soon as it is accepted.
  const add = async taken => {
    if (!taken.length) return
    setAdding(false)
    await outbox.add(taken, { profileId: item.profileId, workItemId: item.workItemId })
    void outbox.flush(client, [item.profileId])
  }
  const canAdd = item.mode === 'paper' || item.kind === 'investigation' || photos.length > 0
  if (!photos.length && !canAdd) return null
  return <div className={`ph-photos${small ? ' is-small' : ''}`} data-testid="work-photos">
    {photos.length > 0 && <ul className="ph-list">{photos.map((photo, i) => <li key={photo.path}>
      <button type="button" className="ph-open" onClick={() => setOpen(i)} aria-label={`Zoom picture ${i + 1} of ${item.title}`}>
        <PhotoImage client={client} photo={photo} thumb={small} tight={small} alt={`${item.title}, picture ${i + 1}`} maxHeight={small ? '110px' : '75vh'} />
      </button>
      {!small && <div className="ph-tools">
        {deleting === photo.path ? <>
          <span>Delete this picture for good?</span>
          <button type="button" disabled={busy} onClick={() => remove(photo)}>Yes, delete</button>
          <button type="button" disabled={busy} onClick={() => setDeleting(null)}>Keep it</button>
        </> : <>
          <span>Tap the picture to zoom.</span>
          <button type="button" disabled={busy} onClick={() => turn(photo)}>Turn</button>
          <button type="button" disabled={busy} onClick={() => setDeleting(photo.path)}>Delete</button>
        </>}
      </div>}
    </li>)}</ul>}
    {error && <p role="alert">{error}</p>}
    {canAdd && (state === 'missing' ? <p className="ph-note" data-testid="photos-missing">{SETUP_NOTE}</p>
      : state === 'ready' && room > 0 && (adding ? <PaperPhoto photos={[]} onChange={add} max={room} label="Take a picture" />
        : <button type="button" className="ph-add" onClick={() => setAdding(true)}>{photos.length ? 'Add another picture' : 'Add a picture'}</button>))}
    {open !== null && photos.length > 0 && <Lightbox client={client} photos={photos} start={open} title={item.title} onClose={() => setOpen(null)} onTurn={turn} onDelete={remove} />}
  </div>
}
