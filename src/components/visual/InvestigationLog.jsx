import { useEffect, useState } from 'react'
import { MAX_TEXT, DREW_ITEM, predictPrompt, investigationProblem } from '../../lib/investigation'
import PaperPhoto from '../kid/PaperPhoto'

// Investigation log under the "Try it at home" card: after the activity the
// child writes what they predicted and what happened, or ticks that they drew
// it on paper. Saved for the parent review queue (src/lib/investigation.js).
//   log.onSave(fields) -> Promise<boolean>   missing in /preview.html (no sign-in)
//                                             fields.photos: pictures of the drawing
//   log.canPhoto() -> Promise<boolean>        may he add a picture? (optional)
//   log.saved, log.onSaved()                  so a saved log stays saved this visit
export default function InvestigationLog({ activity, log = {} }) {
  const [open, setOpen] = useState(false)
  const [predicted, setPredicted] = useState('')
  const [happened, setHappened] = useState('')
  const [drew, setDrew] = useState(false)
  const [photos, setPhotos] = useState([])
  const [canPhoto, setCanPhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [previewDone, setPreviewDone] = useState(false)

  const { canPhoto: ask } = log
  useEffect(() => {
    if (!open || !ask) return undefined
    let live = true
    ask().then(ok => { if (live) setCanPhoto(ok) }, () => {})
    return () => { live = false }
    // Asked once, when the log opens: `ask` is a new function each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (log.saved || previewDone) {
    return <p role="status" data-testid="investigation-saved" className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-3 text-lg font-bold text-emerald-800">
      ✅ {previewDone ? 'Logged! (This preview does not save. In the app, your grown-up sees it.)' : 'Your science log is saved. Your grown-up can see it.'}
    </p>
  }
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} data-testid="investigation-open"
      className="min-h-14 rounded-2xl bg-violet-600 px-4 text-xl font-black text-white shadow-[0_4px_0_#5B21B6] active:translate-y-1 active:shadow-none">
      🔬 I did it! Log my investigation
    </button>
  }

  const save = async event => {
    event.preventDefault()
    const issue = investigationProblem({ happened, drew })
    setProblem(issue)
    if (issue) return
    if (!log.onSave) { setPreviewDone(true); return }
    setBusy(true)
    const ok = await log.onSave({ predicted, happened, drew, photos: drew ? photos : [] }).catch(() => false)
    setBusy(false)
    if (ok) log.onSaved?.()
    else setProblem('Could not save your log. Try again.')
  }

  return <form onSubmit={save} className="grid gap-4 rounded-2xl border-2 border-violet-200 bg-violet-50 p-3" data-testid="investigation-log">
    <h3 className="text-2xl font-black text-violet-900">🔬 My science log</h3>
    <div className="grid gap-1">
      <label htmlFor="log-predict" className="text-lg font-extrabold text-slate-800">🔮 What did you predict?</label>
      <p className="text-base font-semibold text-slate-600">{predictPrompt(activity)}</p>
      <textarea id="log-predict" rows={2} value={predicted} maxLength={MAX_TEXT} onChange={e => setPredicted(e.target.value)}
        placeholder="I thought..." className="w-full rounded-2xl border-2 border-slate-300 bg-white px-3 py-2 text-[20px] focus:border-violet-500" />
    </div>
    <div className="grid gap-1">
      <label htmlFor="log-happened" className="text-lg font-extrabold text-slate-800">👀 What happened?</label>
      <textarea id="log-happened" rows={2} value={happened} maxLength={MAX_TEXT} onChange={e => { setHappened(e.target.value); setProblem(null) }}
        placeholder="I saw..." className="w-full rounded-2xl border-2 border-slate-300 bg-white px-3 py-2 text-[20px] focus:border-violet-500" />
    </div>
    <label className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-3 text-lg font-bold text-slate-800 shadow-sm">
      <input type="checkbox" checked={drew} onChange={e => { setDrew(e.target.checked); setProblem(null) }} className="h-7 w-7 accent-violet-600" />
      ✏️ {DREW_ITEM}
    </label>
    {drew && canPhoto && <PaperPhoto photos={photos} onChange={setPhotos} label="Take a picture of your drawing" disabled={busy} />}
    {problem && <p role="alert" className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-3 py-2 text-lg font-bold text-amber-900">{problem}</p>}
    <button type="submit" disabled={busy} className="min-h-14 rounded-2xl bg-emerald-600 text-xl font-extrabold text-white shadow-[0_4px_0_#047857]">
      {busy ? 'Saving...' : 'Save my log'}
    </button>
  </form>
}
