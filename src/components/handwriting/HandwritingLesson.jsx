import { useState } from 'react'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { practiceSet, resumeIndex } from '../../lib/handwriting/course'
import { glyphs } from '../../lib/handwriting/glyphs'
import EarnedBanner from '../wallet/EarnedBanner'
import SoundToggle from '../kid/SoundToggle'
import HandwritingPlayer from './HandwritingPlayer'

const shell = 'min-h-dvh bg-[#eff6fc] text-[#153456] flex flex-col items-center p-3 sm:p-4'
const button = 'min-h-12 rounded-full px-6 py-3 font-bold text-lg bg-[#1956ce] text-white'

export default function HandwritingLesson({ lesson, ...props }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const set = practiceSet(content)
  if (!set) return <div className={shell + ' justify-center gap-4'}>
    <p role="status">{error || content ? 'This handwriting lesson couldn’t open.' : 'Getting your paper ready…'}</p>
    <button className={button} onClick={props.onExit}>Go back</button>
  </div>
  return <Practice {...props} set={set} content={content} />
}

function Practice({ content, set, memoryKey, onComplete, earned, onExit }) {
  const saved = useSavedLesson(memoryKey)
  const [index, setIndex] = useState(() => resumeIndex(saved, set))
  const [stage, setStage] = useState(index ? 'welcome' : 'trace')
  useKeepLesson(memoryKey, () => stage === 'done' || index === 0 ? null : { set, index })

  async function finish() {
    setIndex(set.length)
    setStage('saving')
    try {
      const ok = onComplete ? await onComplete() : true
      setStage(ok ? 'done' : 'retry')
    } catch {
      setStage('retry')
    }
  }

  return <div className={shell}>
    <header className="flex items-center justify-between gap-2 w-full max-w-2xl">
      <button aria-label="Exit" disabled={stage === 'saving'} onClick={onExit}
        className="size-12 shrink-0 rounded-full bg-white shadow text-2xl font-bold">×</button>
      <h1 className="text-center font-bold text-base sm:text-xl">{content.title}</h1>
      <SoundToggle />
    </header>
    {stage === 'trace' ? <HandwritingPlayer characters={content.characters} rounds={content.rounds}
      startIndex={index} onAdvance={setIndex} onComplete={finish} />
      : <div role="status" className="my-auto grid justify-items-center gap-5 text-center max-w-lg py-6">
        {stage === 'welcome' && index < set.length && <>
          <h2 className="text-3xl font-bold">Ready for {set[index]}?</h2>
          <button className={button} onClick={() => setStage('trace')}>Keep going</button>
          <button className="min-h-12 font-bold underline" onClick={() => { setIndex(0); setStage('trace') }}>Start over</button>
        </>}
        {stage === 'saving' && <p>Saving your work…</p>}
        {(stage === 'retry' || (stage === 'welcome' && index === set.length)) && <>
          <p className="text-xl font-bold">Tracing finished! Your work still needs to be saved.</p>
          <button className={button} onClick={finish}>Save my work</button>
        </>}
        {stage === 'done' && <>
          <h2 className="text-3xl font-bold">You wrote them all!</h2>
          <div className="flex justify-center flex-wrap gap-1">
            {[...content.characters].map((ch, i) => <svg key={i} viewBox="0 0 300 340" aria-label={ch}
              className="w-14 sm:w-16 bg-white rounded-xl shadow-sm" fill="none" stroke="#04796b" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round">
              {glyphs[ch].map(({ d }) => <path key={d} d={d} />)}
            </svg>)}
          </div>
          <EarnedBanner earned={earned} />
          <button className={button} onClick={onExit}>All done</button>
        </>}
      </div>}
  </div>
}
