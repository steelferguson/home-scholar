import { useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import EarnedBanner from '../wallet/EarnedBanner'
import PaperPhoto from '../kid/PaperPhoto'
import {
  GENRE_ICONS, GENRE_LABELS, plannerFor, checklistFor, workItemFor, countWords, MAX_BODY, MAX_PLAN_BOX,
  examplesFor, draftFor, revisesOwn,
} from '../../lib/writing'
import { feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-orange-400 to-rose-600 text-white flex flex-col'
const bigButton = 'bg-yellow-300 hover:bg-yellow-200 text-rose-950 text-2xl font-extrabold rounded-full px-10 py-4 shadow-xl transition active:scale-95'
const quietButton = 'text-white font-bold text-lg underline underline-offset-4 px-4 py-3'

// His plan and typed words are kept on the device until he finishes, so a
// tapped X or a closed app never loses them.
function readDraft(key) {
  try { const saved = key && JSON.parse(localStorage.getItem(key)); return saved && typeof saved === 'object' ? saved : {} } catch { return {} }
}
function writeDraft(key, value) {
  if (!key) return
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key) } catch { /* private mode */ }
}

// A writing prompt: read it -> plan (optional) -> write on paper (default) or
// type it -> tick the checklist -> done. Never graded and never blocked; the
// parent reads it later in the review queue. Presentational: no Supabase here,
// so /preview.html can render it.
//
// Props:
//   content      the writing_prompt JSON
//   onExit()     leave the lesson
//   onFinish(record, photos) -> Promise<earned | null>  save and pay; throw to offer a retry.
//                record is workItemFor(...) from lib/writing.js; photos are the
//                pictures of a paper piece (PaperPhoto.jsx), [] without any
//   waitForSave  block leaving while onFinish runs (daily plan, free choice)
//   allowReplay  offer "Write another one" on the done screen
//   pieces       for `"revise": "own"` prompts: his earlier typed pieces
//                [{ id, title, body }] to pick one to make better (optional;
//                without them he finds a piece on paper)
//   canPhoto     offer a picture of a piece written on paper
//   photoStatus  shown on the done screen: how sending the pictures is going
//   draftKey     where to keep his unfinished words on this device (optional)
export default function WritingPrompt({ content, onExit, onFinish, waitForSave = false, allowReplay = true, pieces = [], canPhoto = false, photoStatus = null, draftKey }) {
  const [kept] = useState(() => readDraft(draftKey))
  const [screen, setScreen] = useState(['plan', 'write', 'check'].includes(kept.screen) ? kept.screen : 'prompt') // prompt | plan | write | check | done
  const [plan, setPlan] = useState(() => plannerFor(content).map((_, i) => String(kept.plan?.[i] ?? '')))
  const [mode, setMode] = useState(kept.mode === 'typed' ? 'typed' : 'paper') // paper | typed
  const [body, setBody] = useState(typeof kept.body === 'string' ? kept.body : '')
  const [checked, setChecked] = useState(() => checklistFor(content).map(() => false))
  const [photos, setPhotos] = useState([])
  const [save, setSave] = useState({ status: 'idle', earned: null })
  const [chosen, setChosen] = useState(null) // id of the earlier piece he is making better
  const ownPieces = revisesOwn(content) ? (Array.isArray(pieces) ? pieces : []) : []
  const chosenPiece = ownPieces.find(p => p.id === chosen) || null
  const draftText = draftFor(content) || chosenPiece?.body || ''
  const examples = examplesFor(content)

  useEffect(() => { window.scrollTo(0, 0) }, [screen])
  // Keep the draft while he works; it goes away once the piece is saved.
  const saved = save.status === 'done'
  useEffect(() => { writeDraft(draftKey, saved || (screen === 'prompt' && !body && plan.every(box => !box)) ? null : { screen: screen === 'done' ? 'check' : screen, plan, mode, body }) }, [draftKey, saved, screen, plan, mode, body])

  const finish = async () => {
    const record = workItemFor(content, { mode, body, plan, checked, draft: draftText })
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: await onFinish?.(record, mode === 'paper' ? photos : []) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }
  const toDone = () => {
    setScreen('done')
    feel('complete')
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    finish()
  }
  const restart = () => {
    setPlan(plannerFor(content).map(() => '')); setBody(''); setMode('paper')
    setChecked(checklistFor(content).map(() => false)); setSave({ status: 'idle', earned: null }); setChosen(null); setPhotos([]); setScreen('prompt')
  }
  // Typing a "make it better" prompt starts from the draft, ready to change.
  const toTyped = () => { setBody(b => b || draftText); setMode('typed') }

  const pending = waitForSave && save.status === 'saving'
  const steps = ['prompt', 'plan', 'write', 'check']
  const header = <div className="flex items-center gap-3 px-4 py-3">
    <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>
    <span className="text-lg font-bold opacity-95 truncate">{GENRE_ICONS[content.genre] || '✏️'} {GENRE_LABELS[content.genre] || 'Writing'}</span>
    {screen !== 'done' && <ol className="ml-auto flex gap-1.5" aria-label="Steps">
      {steps.map((s, i) => <li key={s} className={`w-3 h-3 rounded-full ${steps.indexOf(screen) >= i ? 'bg-yellow-300' : 'bg-white/30'}`} />)}
    </ol>}
    {screen !== 'done' && <SoundToggle onDark />}
  </div>
  const card = 'rounded-3xl bg-amber-50 text-stone-900 p-6 sm:p-8 shadow-2xl'
  const draftCard = text => <div className="rounded-2xl bg-white border-l-8 border-sky-400 px-5 py-4" data-testid="writing-draft">
    <p className="text-base font-bold text-sky-700 mb-1">{chosenPiece ? `Your piece: ${chosenPiece.title}` : 'The draft'}</p>
    <p className="text-2xl leading-snug whitespace-pre-line">{text}</p>
  </div>

  if (screen === 'prompt') return <div className={shell}>{header}
    <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-5">
      <article className={card}>
        <p className="text-6xl mb-2" aria-hidden="true">{content.icon || GENRE_ICONS[content.genre] || '✏️'}</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-rose-800 mb-4 leading-tight">{content.title}</h1>
        <p className="text-2xl leading-relaxed">{content.prompt}</p>
        {content.starter && <div className="mt-5 rounded-2xl bg-white border-l-8 border-orange-400 px-5 py-4">
          <p className="text-base font-bold text-orange-700 mb-1">Start like this if you want:</p>
          <p className="text-2xl italic leading-snug">{content.starter}</p>
        </div>}
        {examples.length > 0 && <div className="mt-5 grid gap-3" data-testid="writing-examples">
          <p className="text-base font-bold text-orange-700">See how:</p>
          {examples.map((ex, i) => <div key={i} className="rounded-2xl bg-white px-4 py-3 text-xl leading-snug">
            <p className="text-stone-500">{ex.before}</p>
            <p className="font-bold text-green-800"><span aria-hidden="true">➜ </span>{ex.after}</p>
          </div>)}
        </div>}
        {draftText && <div className="mt-5">{draftCard(draftText)}</div>}
        {revisesOwn(content) && <div className="mt-5 grid gap-2" data-testid="own-pieces">
          {ownPieces.length > 0 ? <>
            <p className="text-base font-bold text-orange-700">Pick one of your pieces to make better:</p>
            {ownPieces.map(p => <button key={p.id} type="button" aria-pressed={chosen === p.id} onClick={() => setChosen(chosen === p.id ? null : p.id)}
              className={`rounded-2xl px-4 py-3 text-left text-xl border-4 transition active:scale-[0.98] ${chosen === p.id ? 'bg-green-100 border-green-500' : 'bg-white border-white shadow'}`}>
              <b className="block">{p.title}</b>
              <span className="block text-base text-stone-600 line-clamp-2">{p.body}</span>
            </button>)}
          </> : <p className="text-xl rounded-2xl bg-white px-4 py-3">📂 Find a story you wrote before on paper, or ask Mom or Dad to help you find one.</p>}
        </div>}
        {content.goal && <p className="mt-5 text-xl font-bold text-rose-800">🎯 {content.goal}</p>}
      </article>
      <div className="flex flex-col items-center gap-2">
        <button type="button" onClick={() => setScreen('plan')} className={bigButton}>Plan it 🗺️</button>
        <button type="button" onClick={() => setScreen('write')} className={quietButton}>Skip planning</button>
      </div>
    </main>
  </div>

  if (screen === 'plan') return <div className={shell}>{header}
    <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold drop-shadow-sm">Make a plan</h1>
      <p className="text-xl -mt-2">A few words in each box is plenty. You can skip any box.</p>
      {plannerFor(content).map((box, i) => <div key={i} className="rounded-3xl bg-white text-stone-900 p-4 shadow-lg">
        <label htmlFor={`plan-${i}`} className="block text-2xl font-extrabold text-rose-800">{box.label}</label>
        {box.hint && <p className="text-lg text-stone-600 mb-2">{box.hint}</p>}
        <textarea id={`plan-${i}`} rows={2} maxLength={MAX_PLAN_BOX} value={plan[i]}
          onChange={e => setPlan(p => p.map((v, j) => (j === i ? e.target.value : v)))}
          className="w-full rounded-2xl bg-amber-50 p-3 text-xl border-4 border-orange-200 focus:border-orange-500 outline-none" />
      </div>)}
      <div className="flex flex-col items-center gap-2 pt-2">
        <button type="button" onClick={() => setScreen('write')} className={bigButton}>Now write it ✏️</button>
        <button type="button" onClick={() => setScreen('prompt')} className={quietButton}>Back to the prompt</button>
      </div>
    </main>
  </div>

  if (screen === 'write') {
    const filled = plannerFor(content).map((box, i) => ({ label: box.label, text: plan[i].trim() })).filter(b => b.text)
    const words = countWords(body)
    return <div className={shell}>{header}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4">
        <details className="rounded-2xl bg-white/15 px-4 py-3">
          <summary className="min-h-11 content-center text-lg font-bold cursor-pointer">The prompt{filled.length ? ' and your plan' : ''}</summary>
          <p className="text-xl mt-2">{content.prompt}</p>
          {content.starter && <p className="text-xl italic mt-2">{content.starter}</p>}
          {draftText && mode === 'typed' && <p className="text-xl mt-2 whitespace-pre-line"><b>The draft:</b> {draftText}</p>}
          {filled.length > 0 && <ul className="mt-2 text-xl list-disc pl-6">{filled.map(b => <li key={b.label}><b>{b.label}:</b> {b.text}</li>)}</ul>}
        </details>

        {mode === 'paper' ? <>
          <section className={`${card} text-center flex flex-col items-center gap-3`}>
            <p className="text-7xl" aria-hidden="true">📝</p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-rose-800">Write it on paper</h1>
            <p className="text-xl">Get a pencil and paper.{content.goal ? ` ${content.goal}` : ''} Take your time.</p>
            {content.starter && <p className="text-xl">You can copy the starter first: <i>{content.starter}</i></p>}
            {draftText && <div className="w-full text-left">{draftCard(draftText)}<p className="text-xl mt-2 text-center">Write it again on paper, and make it better.</p></div>}
          </section>
          <div className="flex flex-col items-center gap-2 pt-2">
            <button type="button" onClick={() => setScreen('check')} className={`${bigButton} w-full max-w-md py-6 text-3xl`}>I wrote it on paper ✅</button>
            <button type="button" onClick={toTyped} className={quietButton}>Type it instead ⌨️</button>
          </div>
        </> : <>
          <label htmlFor="writing-body" className="text-3xl font-extrabold drop-shadow-sm">{draftText ? 'Make it better here' : 'Type it here'}</label>
          <textarea id="writing-body" rows={10} maxLength={MAX_BODY} value={body} onChange={e => setBody(e.target.value)}
            placeholder={content.starter || 'Start typing...'} autoFocus
            className="w-full rounded-3xl bg-white text-stone-900 p-5 text-2xl leading-relaxed shadow-inner border-4 border-orange-200 focus:border-orange-500 outline-none min-h-72" />
          <p className="text-lg -mt-2" aria-live="polite">{words} {words === 1 ? 'word' : 'words'}</p>
          <div className="flex flex-col items-center gap-2">
            <button type="button" disabled={!body.trim()} onClick={() => setScreen('check')}
              className={`${bigButton} disabled:opacity-100! disabled:bg-white/20 disabled:text-white/80 disabled:shadow-none`}>I&apos;m done typing ✅</button>
            <button type="button" onClick={() => setMode('paper')} className={quietButton}>Write on paper instead 📝</button>
          </div>
        </>}
      </main>
    </div>
  }

  if (screen === 'check') {
    const items = checklistFor(content)
    return <div className={shell}>{header}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4">
        <h1 className="text-3xl font-extrabold drop-shadow-sm">Check your work</h1>
        <p className="text-xl -mt-2">Read it again. Tap each one you did. Fix anything you want first!</p>
        <ul className="flex flex-col gap-3">
          {items.map((item, i) => <li key={item}>
            <button type="button" aria-pressed={checked[i]} onClick={() => setChecked(c => c.map((v, j) => (j === i ? !v : v)))}
              className={`w-full flex items-center gap-4 rounded-3xl px-5 py-4 text-left text-xl sm:text-2xl font-bold shadow-lg transition active:scale-[0.98] ${checked[i] ? 'bg-green-200 text-green-950' : 'bg-white text-stone-900'}`}>
              <span className={`shrink-0 w-11 h-11 rounded-xl border-4 flex items-center justify-center text-2xl ${checked[i] ? 'bg-green-500 border-green-600 text-white' : 'border-stone-300'}`} aria-hidden="true">{checked[i] ? '✓' : ''}</span>
              {item}
            </button>
          </li>)}
        </ul>
        {canPhoto && mode === 'paper' && <section className="grid gap-3 rounded-3xl bg-white p-5 text-stone-900 shadow-lg" aria-labelledby="writing-photo">
          <h2 id="writing-photo" className="text-2xl font-extrabold text-rose-800">Show your writing</h2>
          <p className="text-lg -mt-2">Mom or Dad can read it from a picture. You can skip this.</p>
          <PaperPhoto photos={photos} onChange={setPhotos} />
        </section>}
        <div className="flex flex-col items-center gap-2 pt-2">
          <button type="button" onClick={toDone} className={bigButton}>All done! 🎉</button>
          <button type="button" onClick={() => setScreen('write')} className={quietButton}>Go back to my writing</button>
        </div>
      </main>
    </div>
  }

  return <div className={shell}>{header}
    <main className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-7xl animate-bounce-in" aria-hidden="true">🏅</p>
      <h1 className="text-4xl font-extrabold">You did it, writer!</h1>
      <p className="text-2xl max-w-md">{mode === 'paper' && !photos.length ? 'Show your paper to Mom or Dad.' : 'Mom or Dad will read it soon.'} They might send you a sticker!</p>
      <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-200" />
      {mode === 'paper' && photos.length > 0 && photoStatus}
      {pending && <p role="status">Saving your writing…</p>}
      {save.status === 'error' && <button type="button" onClick={finish} className="bg-white text-rose-900 font-bold rounded-full px-6 py-2">Retry save</button>}
      <div className="flex flex-wrap justify-center gap-4">
        {allowReplay && <button type="button" disabled={pending} onClick={restart} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Write it again</button>}
        <button type="button" disabled={pending} onClick={onExit} className={bigButton}>Done</button>
      </div>
    </main>
  </div>
}
