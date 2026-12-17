import { useCallback } from 'react'
import { supabase } from '../supabaseClient'
import { loadSkillMap } from '../lib/skillMap'
import { useQuery } from './useQuery'

// The skill map, the child's skill progress and the lessons the map points at.
// Fails soft: if skill_progress_for() is missing (setup_skills.sql not run) or
// fails, progress is empty and `open` is true, so the path shows every skill
// open and nothing locked. Only a missing map is an error.
//   courses: [{ id, slug, title, audience }]; lessons: [{ id, course_id, lesson_number, title, lesson_type }]
export function useSkills(profileId) {
  const load = useCallback(async () => {
    const map = await loadSkillMap()
    const [progress, courses, lessons] = await Promise.all([
      profileId ? supabase.rpc('skill_progress_for', { p_profile_id: profileId }).then(r => (r.error ? null : r.data), () => null) : null,
      supabase.from('courses').select('id,slug,title,audience').then(r => r.data || [], () => []),
      supabase.from('lessons').select('id,course_id,lesson_number,title,lesson_type').then(r => r.data || [], () => []),
    ])
    const byId = {}
    for (const row of progress || []) byId[row.skill_id] = { ...row, sessions: row.sessions || [], next_review: day(row.next_review), mastered_at: day(row.mastered_at), last_practiced: day(row.last_practiced) }
    return { map, progress: byId, open: progress == null, courses, lessons }
  }, [profileId])
  return useQuery(`skills/${profileId || 'none'}`, load)
}

// Dates come back as 'YYYY-MM-DD' strings from PostgREST; keep them that way.
const day = value => (value ? String(value).slice(0, 10) : null)
