import { useEffect } from 'react'
import { outbox } from '../../lib/photoOutbox'
import { useOutbox } from '../../hooks/usePaperPhotos'
import './paper.css'

// Sends photos kept on this device when it appears and when the connection
// comes back, and says how it is going. Nothing is shown when nothing waits.
//   send         profile ids whose photos may be sent (the family's children)
//   show         profile ids whose photos are mentioned (default: `send`); a
//                child is only told about their own
//   workItemId   only this piece, and say so when its pictures have arrived
//   parent       plain words, and a way to delete waiting photos
export default function PhotoOutbox({ client, send, show = send, workItemId = null, parent = false }) {
  const { jobs, sent } = useOutbox()
  const ids = send.join(',')
  useEffect(() => {
    if (!ids) return undefined
    const flush = () => { void outbox.flush(client, ids.split(',')) }
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
  }, [client, ids])

  const mine = jobs.filter(job => (workItemId ? job.workItemId === workItemId : show.includes(job.profileId)))
  const sending = mine.find(job => job.status === 'sending')
  const failed = mine.some(job => job.status === 'failed')
  const pictures = n => (n === 1 ? '1 picture' : `${n} pictures`)
  if (!mine.length) {
    return workItemId && sent[workItemId] ? <p role="status" className="pp-outbox is-sent" data-testid="photo-sent"><span aria-hidden="true">✅</span> {pictures(sent[workItemId])} sent{parent ? '' : ' to your grown-up'}!</p> : null
  }
  return <div className="pp-outbox" data-testid="photo-outbox">
    {sending ? <>
      <p role="status"><span aria-hidden="true">📷</span> Sending {pictures(mine.length)}…</p>
      <div className="pp-bar" role="progressbar" aria-label="Sending the picture" aria-valuemin={0} aria-valuemax={100} aria-valuenow={sending.progress}><span style={{ width: `${sending.progress}%` }} /></div>
    </> : <>
      <p role="status"><span aria-hidden="true">📷</span> {pictures(mine.length)} waiting to send. {parent
        ? 'They are kept on this device and sent when there is a connection.'
        : mine.length === 1 ? 'It is safe on this device.' : 'They are safe on this device.'}</p>
      <div className="pp-row">
        {failed && <button type="button" className="pp-btn is-small" onClick={() => outbox.flush(client, send)}>Try again</button>}
        {parent && failed && <button type="button" className="pp-btn is-small" onClick={() => mine.forEach(job => outbox.forget(job.key))}>Delete from this device</button>}
      </div>
    </>}
  </div>
}
