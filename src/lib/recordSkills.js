import { supabase } from '../supabaseClient'
import { loadSkillMap } from './skillMap'
import { expandResults, sanitizeResults } from './skills'
import { feel } from './feedback'

// Reports one finished lesson's first-try results per skill:
//   recordSkillResults(profileId, lessonId, [{ skill, correct, attempts }])
// Aliases and credited_by from the skill map are applied here, so content can
// use its own skill ids. Fails soft: never throws and never blocks finishing a
// lesson (a missing table, a parent profile or a network error just returns
// null). Call it without awaiting: void recordSkillResults(...).
// See docs/SKILLS.md.
export async function recordSkillResults(profileId, lessonId, results) {
  try {
    if (!profileId || !Array.isArray(results) || results.length === 0) return null
    const map = await loadSkillMap().catch(() => null)
    const list = sanitizeResults(map ? expandResults(map, results) : results)
    if (list.length === 0) return null
    const { data, error } = await supabase.rpc('record_skill_results', { p_profile_id: profileId, p_lesson_id: lessonId ?? null, p_results: list })
    if (!error && data?.some?.(row => row.newly_mastered)) feel('mastered')
    return error ? null : data || []
  } catch {
    return null
  }
}
