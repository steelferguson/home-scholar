import { useEffect, useRef, useState } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { supabase } from '../../supabaseClient'
import { saveWorkItem, loadOwnPieces } from '../../lib/workItems'
import { revisesOwn } from '../../lib/writing'
import { outbox } from '../../lib/photoOutbox'
import { usePhotosState } from '../../hooks/usePaperPhotos'
import PhotoOutbox from '../kid/PhotoOutbox'
import WritingPrompt from './WritingPrompt'

const shell = 'min-h-screen bg-gradient-to-b from-orange-400 to-rose-600 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'writing_prompt': loads the content, saves
// the piece for the parent review queue (fails soft when work_items is not set
// up), and pays through the same path as the other kid lessons.
export default function WritingPromptLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)
  const savedFor = useRef(null)
  const photosState = usePhotosState(supabase)
  const [pieceId, setPieceId] = useState(null) // the piece just saved, for how its pictures are doing
  const [pieces, setPieces] = useState([])
  const own = revisesOwn(content)
  const profileId = active?.id

  // "Make it better" prompts offer his own earlier typed pieces (fails soft to none).
  useEffect(() => {
    if (!own || !profileId) return undefined
    let stale = false
    loadOwnPieces(supabase, profileId).then(list => { if (!stale) setPieces(list) })
    return () => { stale = true }
  }, [own, profileId])

  const onFinish = async (record, photos = []) => {
    attempt.current ??= crypto.randomUUID()
    // Save once per attempt, even if paying needs a retry.
    if (savedFor.current !== attempt.current) {
      savedFor.current = attempt.current
      const row = { ...record, id: attempt.current, profile_id: active?.id, lesson_id: lesson.id }
      const saved = await saveWorkItem(supabase, row)
      if (photos.length && active?.id) {
        // Kept on the device first, then sent while he goes on. A piece that
        // could not be saved is kept with its pictures and saved with them.
        await outbox.add(photos, { profileId: active.id, workItemId: row.id, row: saved ? null : row })
        setPieceId(row.id)
      }
    }
    let earned
    if (freeFinish) earned = await freeFinish(lesson.id, attempt.current)
    else if (finishPlan) earned = await finishPlan(lesson.id)
    else earned = await wallet.award(active, 'lesson', lesson.id)
    try { if (!freeFinish) await onComplete() } catch { /* progress notice shows the failure */ }
    attempt.current = null // writing another one is a new attempt
    return earned
  }

  if (error) return <div className={shell}>
    <p className="text-2xl font-bold">Oops! This writing prompt wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-rose-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content) return <div className={shell}><div className="text-3xl animate-bounce">✏️ Loading...</div></div>

  return <WritingPrompt content={content} onExit={onExit} onFinish={onFinish}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)} pieces={pieces}
    canPhoto={photosState === 'ready' && Boolean(profileId)} photoStatus={pieceId && <PhotoOutbox client={supabase} send={[profileId]} workItemId={pieceId} />}
    draftKey={profileId ? `writing-draft:${profileId}:${lesson.id}` : undefined} />
}
