import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { loadReviewQueue } from '../../../lib/workItems'
import { SETUP_NOTE, cachedLink, cleanUpFiles, paperRow, signLinks } from '../../../lib/paperPhotos'
import { outbox } from '../../../lib/photoOutbox'
import { choices, pick, kindName, monthName, dayName, dayOf } from '../../../lib/portfolio'
import { possessive } from '../../../lib/weeklySummary'
import { usePhotosState } from '../../../hooks/usePaperPhotos'
import PaperPhoto from '../../kid/PaperPhoto'
import PhotoOutbox from '../../kid/PhotoOutbox'
import { LoadState, MissingNote } from '../report/Common'
import { useLoad } from '../report/reportApi'
import PhotoImage from '../photos/PhotoImage'
import WorkPhotos from '../photos/WorkPhotos'
import './portfolio.css'

const LIMIT = 1000 // the most rows one Supabase request gives
const STEP = 30 // pieces shown at a time on screen

// Parent page section: everything a child wrote, drew or read, newest first,
// with stickers and notes, to look back on and to print as the homeschool
// record. Mount only while parent controls are unlocked. `client` is the
// Supabase client; `profiles` are the children to choose from.
export default function Portfolio({ client, profiles }) {
  const [childId, setChildId] = useState(null)
  const child = profiles?.find(p => p.id === childId) || profiles?.[0]
  const photos = usePhotosState(client)
  useEffect(() => { if (photos === 'ready') void cleanUpFiles(client) }, [client, photos])
  if (!child) return null
  return <section className="portfolio" aria-labelledby="portfolio-heading" data-testid="portfolio">
    <h2 id="portfolio-heading">{possessive(child.name)} portfolio</h2>
    {profiles.length > 1 && <div className="pf-chips" role="group" aria-label="Whose portfolio">
      {profiles.map(p => <button key={p.id} type="button" aria-pressed={p.id === child.id} onClick={() => setChildId(p.id)}>{p.name}</button>)}
    </div>}
    <PhotoOutbox client={client} send={[child.id]} parent />
    <ChildPortfolio key={child.id} client={client} child={child} photos={photos} />
  </section>
}

function ChildPortfolio({ client, child, photos }) {
  const load = useLoad(async () => {
    const result = await loadReviewQueue(client, [child.id], undefined, LIMIT)
    return result.missing && !result.items.length ? { missing: true } : { data: result.items }
  }, child.id)
  const [adding, setAdding] = useState(false)
  const { reload } = load
  // A piece added here appears once its first picture has arrived.
  useEffect(() => outbox.onSent(() => { if (adding === 'sending') { setAdding(false); reload() } }), [adding, reload])
  return <>
    {photos === 'missing' && <p className="ph-note" data-testid="photos-missing">{SETUP_NOTE}</p>}
    {photos === 'ready' && (adding === true ? <AddPiece client={client} child={child} onClose={() => setAdding(false)} onSending={() => setAdding('sending')} />
      : <button type="button" className="pf-btn" onClick={() => setAdding(true)}>Add paper work</button>)}
    <LoadState load={load} missing={<MissingNote what="Portfolios" script="scripts/setup_review.sql" />}>
      {items => <Pieces client={client} child={child} loaded={items} photos={photos} />}
    </LoadState>
  </>
}

// Paper work that has no step in the app, such as a spelling test.
function AddPiece({ client, child, onClose, onSending }) {
  const [title, setTitle] = useState('')
  const [taken, setTaken] = useState([])
  const [busy, setBusy] = useState(false)
  const save = async event => {
    event.preventDefault()
    setBusy(true)
    const workItemId = crypto.randomUUID()
    await outbox.add(taken, { profileId: child.id, workItemId, row: paperRow(child.id, { title }) })
    onSending()
    void outbox.flush(client, [child.id])
  }
  return <form className="pf-add" onSubmit={save} data-testid="portfolio-add">
    <label htmlFor="pf-title">What is it?</label>
    <input id="pf-title" list="pf-titles" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="Spelling test" />
    <datalist id="pf-titles">{['Spelling test', 'Handwriting', 'Drawing', 'Worksheet'].map(t => <option key={t} value={t} />)}</datalist>
    <PaperPhoto photos={taken} onChange={setTaken} label="Take a picture" disabled={busy} />
    <div className="pf-row">
      <button type="submit" className="pf-btn is-primary" disabled={busy || !taken.length || !title.trim()}>Add it</button>
      <button type="button" className="pf-btn" onClick={onClose}>Cancel</button>
    </div>
  </form>
}

function Pieces({ client, child, loaded, photos }) {
  const [items, setItems] = useState(loaded)
  const [kind, setKind] = useState('all')
  const [month, setMonth] = useState('all')
  const [count, setCount] = useState(STEP)
  const onPhotos = useCallback((item, next) => setItems(list => list.map(i => (i.key === item.key ? { ...i, photos: next } : i))), [])
  const { kinds, months } = useMemo(() => choices(items), [items])
  const shown = pick(items, { kind, month })
  const print = usePrint(client, shown)
  if (!items.length) return <p className="pf-muted">Nothing here yet. Writing, science logs, book logs and pictures of paper work are added as they are done.</p>
  const heading = `${possessive(child.name)} work${kind === 'all' ? '' : `: ${kinds.find(k => k.id === kind)?.name || ''}`}`
  const period = month === 'all' ? (months.length > 1 ? `${monthName(months.at(-1).id)} to ${monthName(months[0].id)}` : months[0]?.name) : monthName(month)
  const filter = set => value => { set(value); setCount(STEP) }
  return <>
    <div className="pf-filters">
      <label>Kind<select value={kind} onChange={e => filter(setKind)(e.target.value)}>
        <option value="all">All work ({items.length})</option>{kinds.map(k => <option key={k.id} value={k.id}>{k.name} ({k.count})</option>)}
      </select></label>
      <label>Month<select value={month} onChange={e => filter(setMonth)(e.target.value)}>
        <option value="all">All months</option>{months.map(m => <option key={m.id} value={m.id}>{m.name} ({m.count})</option>)}
      </select></label>
      <button type="button" className="pf-btn is-primary" disabled={!shown.length || print.busy} onClick={print.run}>{print.busy ? 'Getting it ready…' : 'Print or save'}</button>
    </div>
    {loaded.length >= LIMIT && <p className="pf-muted">These are the newest {LIMIT} pieces.</p>}
    {print.lost > 0 && <p role="status" className="ph-note">{print.lost === 1 ? '1 picture' : `${print.lost} pictures`} could not be loaded, so the printout is missing {print.lost === 1 ? 'it' : 'them'}. Check the connection and print again.</p>}
    {shown.length === 0 && <p className="pf-muted">No work of that kind in that month.</p>}
    <ol className="pf-list">{shown.slice(0, count).map(item => <li key={item.key} className="pf-piece" data-testid="portfolio-piece">
      <Piece client={client} item={item}><WorkPhotos client={client} item={item} onPhotos={onPhotos} state={photos} small /></Piece>
    </li>)}</ol>
    {shown.length > count && <button type="button" className="pf-btn" onClick={() => setCount(count + STEP)}>Show more ({shown.length - count} left)</button>}
    {print.on && createPortal(<div className="pf-print" data-testid="portfolio-print" aria-hidden="true">
      <h1>{heading}</h1>
      <p className="pf-period">{period} · {shown.length} {shown.length === 1 ? 'piece' : 'pieces'}</p>
      {shown.map(item => <article key={item.key} className={`pf-piece${(item.body || '').length < 600 ? ' is-whole' : ''}`}>
        <Piece item={item} print>{item.photos.length > 0 && <div className="pf-photos" data-count={item.photos.length}>
          {item.photos.map((photo, i) => <PhotoImage key={photo.path} client={client} photo={photo} alt={`${item.title}, picture ${i + 1}`} maxHeight={item.photos.length > 1 ? '85mm' : '125mm'} />)}
        </div>}</Piece>
      </article>)}
      <p className="pf-foot">Printed from Home Scholar</p>
    </div>, document.body)}
  </>
}

// One piece, on screen and on paper. `children` are its pictures.
function Piece({ item, print = false, children }) {
  const stars = Math.min(5, Number(item.details?.stars) || 0)
  return <>
    <p className="pf-meta"><span>{kindName(item.kind)}</span> <time dateTime={dayOf(item)}>{dayName(dayOf(item))}</time></p>
    <h3>{item.title}</h3>
    {item.prompt && (print || !item.body ? <p className="pf-prompt">{item.prompt}</p> : <details><summary>What was asked</summary><p className="pf-prompt">{item.prompt}</p></details>)}
    {item.kind === 'reading_log' && <p>{Number(item.details?.minutes) || '?'} minutes{stars > 0 && <>, {stars} of 5 stars</>}</p>}
    {item.body && <p className="pf-body">{item.body}</p>}
    {children}
    {!item.body && !item.photos.length && item.kind !== 'reading_log' && <p className="pf-muted">Done on paper.</p>}
    {(item.sticker || item.note) ? <p className="pf-note"><span>{item.sticker}</span> {item.note}</p> : !print && !item.reviewedAt && <p className="pf-muted">Not reviewed yet.</p>}
  </>
}

// Printing works as in the weekly summary: a copy straight under <body>, only
// while printing. The full pictures are fetched first, so none is left blank.
function usePrint(client, items) {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [lost, setLost] = useState(0)
  useEffect(() => {
    // Cmd+P: with what is here already, unless another section prints itself.
    const before = () => { if (!document.querySelector('.parent-report, .weekly-summary')) flushSync(() => setOn(true)) }
    const after = () => setOn(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after) }
  }, [])
  const run = async () => {
    setBusy(true)
    const paths = items.flatMap(item => item.photos.map(photo => photo.path))
    await signLinks(client, paths).catch(() => {})
    const keep = [] // held until printed, so the browser does not fetch again
    const results = await Promise.all(paths.map(path => {
      const img = new Image()
      keep.push(img)
      img.src = cachedLink(path) || ''
      return img.decode().then(() => true, () => false)
    }))
    setLost(results.filter(ok => !ok).length)
    flushSync(() => { setBusy(false); setOn(true) })
    const imgs = [...document.querySelectorAll('.pf-print img')]
    await Promise.all(imgs.map(img => img.decode().catch(() => {})))
    // Two frames: each picture's shape is known once it has loaded.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    window.print()
    keep.length = 0
  }
  return { on, busy, lost, run }
}
