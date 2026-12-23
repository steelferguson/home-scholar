import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useLessonContent } from '../../hooks/useLessonContent'
import StepRenderer from './StepRenderer'
import KidLessonPlayer from './KidLessonPlayer'
import { lessonSteps } from './activity'
import { useFamily } from '../../hooks/useFamily'
import { useWordTapLog } from '../../hooks/useWordTapLog'
import { lessonMemoryKey } from '../../lib/lessonMemory'

// Kid lessons report quiz results to the skill map (docs/SKILLS.md). Loaded on
// demand so /preview.html (no family, no Supabase settings) never loads the client.
function reportSkills(profileId, lessonId, results) {
  if (!profileId || !results?.length) return
  import('../../lib/recordSkills').then(m => m.recordSkillResults(profileId, lessonId, results)).catch(() => {})
}

// The science log under a "Try it at home" card, saved as a work item for the
// parent review queue. Same on-demand load, so the preview never needs Supabase.
async function saveInvestigation(profileId, lessonId, activity, fields) {
  const [{ supabase }, { saveWorkItem }, { investigationRow }] = await Promise.all([
    import('../../supabaseClient'), import('../../lib/workItems'), import('../../lib/investigation'),
  ])
  const row = { ...investigationRow(profileId, lessonId, { activity, ...fields }), id: crypto.randomUUID() }
  const saved = await saveWorkItem(supabase, row)
  if (saved && fields.photos?.length) {
    const { outbox } = await import('../../lib/photoOutbox')
    await outbox.add(fields.photos, { profileId, workItemId: row.id })
    void outbox.flush(supabase, [profileId])
  }
  return saved
}
async function canPhoto() {
  const [{ supabase }, { photosState }] = await Promise.all([import('../../supabaseClient'), import('../../lib/paperPhotos')])
  return await photosState(supabase) === 'ready'
}

export default function VisualLessonPlayer({ lesson, savedStep, isCompleted, onSaveStep, onMarkComplete, onExit }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const active = useFamily()?.active
  const profileId = active?.id
  const onHear = useWordTapLog(active, lesson.id)
  const [stepIndex, setStepIndex] = useState(0)
  const restoredRef = useRef(false)
  const [logSaved, setLogSaved] = useState(false)
  const saveTimerRef = useRef(null)
  const saveRef = useRef({ onSaveStep, pending: null })
  saveRef.current.onSaveStep = onSaveStep

  // Kid lessons with an "activity" get a last "Try it at home" step (activity.js).
  const steps = useMemo(() => lessonSteps(content), [content])
  const badContent = content && (!steps || steps.length === 0)
  // Content "theme": "kid" switches to the full-screen kid presentation.
  // Adult lessons (no theme) render exactly as before.
  const kid = content?.theme === 'kid'

  // Resume from saved step. Progress and content load independently, so keep
  // trying until the user navigates on their own.
  useEffect(() => {
    if (!steps || restoredRef.current) return
    if (savedStep > 0 && savedStep < steps.length && !isCompleted) {
      restoredRef.current = true
      setStepIndex(savedStep)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, savedStep])

  // Debounce progress writes (arrow-key holds fire many step changes),
  // flushing any pending save on unmount
  const scheduleSave = (i) => {
    saveRef.current.pending = i
    clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveRef.current.pending = null
      saveRef.current.onSaveStep(i)
    }, 800)
  }
  useEffect(() => () => {
    clearTimeout(saveTimerRef.current)
    const { pending, onSaveStep: save } = saveRef.current
    if (pending !== null) save(pending)
  }, [])

  const stepCount = steps?.length ?? 0
  const goTo = useCallback((i) => {
    if (i < 0 || i >= stepCount) return
    restoredRef.current = true
    setStepIndex(i)
    scheduleSave(i)
  }, [stepCount])

  // Keyboard navigation (adult theme only: kid steps can hold Next until done)
  useEffect(() => {
    if (kid) return
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      if (e.key === 'ArrowRight') goTo(stepIndex + 1)
      if (e.key === 'ArrowLeft') goTo(stepIndex - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stepIndex, goTo, kid])

  if (error || badContent) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400">
        Could not load lesson content.
      </div>
    )
  }

  if (!steps) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400">
        Loading lesson...
      </div>
    )
  }

  // Clamp defensively: content re-published with fewer steps must not crash
  const current = Math.min(stepIndex, steps.length - 1)
  const isLast = current === steps.length - 1

  if (kid) {
    return (
      <KidLessonPlayer
        title={content.title}
        steps={steps}
        current={current}
        goTo={goTo}
        isCompleted={isCompleted}
        onMarkComplete={onMarkComplete}
        memoryKey={lessonMemoryKey({ profileId, lessonId: lesson.id, scope: 'visual' })}
        onExit={onExit}
        glossary={content.glossary}
        onHear={onHear}
        onSkillResults={results => reportSkills(profileId, lesson.id, results)}
        log={{
          saved: logSaved,
          onSaved: () => setLogSaved(true),
          onSave: profileId ? fields => saveInvestigation(profileId, lesson.id, content.activity, fields) : undefined,
          canPhoto: profileId ? canPhoto : undefined,
        }}
      />
    )
  }

  return (
    <div>
      {/* Progress dots */}
      <div className="flex items-center gap-1.5 mb-4 flex-wrap">
        {steps.map((_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`Step ${i + 1}`}
            className={`h-2 rounded-full transition-all ${
              i === current ? 'w-6 bg-blue-600' : i < current ? 'w-2 bg-blue-300' : 'w-2 bg-gray-200 hover:bg-gray-300'
            }`}
          />
        ))}
        <span className="text-xs text-gray-400 ml-2">{current + 1} / {steps.length}</span>
      </div>

      {/* Current step — keyed so stateful steps (quizzes, widgets) reset per step */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-4 min-h-64">
        <StepRenderer key={current} step={steps[current]} />
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => goTo(current - 1)}
          disabled={current === 0}
          className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          &larr; Back
        </button>
        <span className="text-xs text-gray-400 hidden sm:inline">Tip: use &larr; &rarr; arrow keys</span>
        {isLast ? (
          isCompleted ? (
            <span className="px-4 py-2 text-sm text-green-600 font-medium">Completed ✓</span>
          ) : (
            <button
              onClick={onMarkComplete}
              className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
            >
              Mark Complete ✓
            </button>
          )
        ) : (
          <button
            onClick={() => goTo(current + 1)}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            Next &rarr;
          </button>
        )}
      </div>
    </div>
  )
}
