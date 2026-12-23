import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useFactStats } from '../../hooks/useFactStats'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { recordSkillResults } from '../../lib/recordSkills'
import { factSkillResults } from '../../lib/skills'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import MathSet from './MathSet'

// Wires a Math Facts set to the family, wallet, plan and per-fact stats.
// The set itself (screens, rules) lives in MathSet so the content preview can
// run it without Supabase.
export default function MathPractice({ lesson, onExit, onComplete, finishPlan, extraPractice, factGrid }) {
  const stats = useFactStats()
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const finishRound = attemptId => {
    if (freeFinish) return freeFinish(lesson.id, attemptId)
    if (finishPlan) return finishPlan(lesson.id)
    return wallet.award(active, 'practice', lesson.id)
  }
  return <MathSet lesson={lesson} stats={stats} finishRound={finishRound} waitsForSave={Boolean(finishPlan || freeFinish)}
    completes={!freeFinish} canReplay={!finishPlan || extraPractice} onExit={onExit} onComplete={onComplete} factGrid={factGrid}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })}
    onResults={(summary, content) => void recordSkillResults(active?.id, lesson.id, factSkillResults(content, summary))} />
}
