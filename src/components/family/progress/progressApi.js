// Data for the parent's Progress section. Everything is read only except the
// semester dates. Supabase client passed in, like the reports. Skill rows,
// settings and the week report come through the report's own loaders.
import { loadCoverage, loadSettings, loadWeek } from '../report/reportApi'
import { chicagoDate } from '../../../lib/skills'
import { currentWeekStart, sourceAvailability } from '../../../lib/report'
import { DEFAULT_PLAN } from '../../../lib/dailyPlan'
import { childCourses } from '../../../lib/parentProgress'

const rows = async query => {
  const { data, error } = await query
  if (error) throw new Error('Could not load the courses. Please try again.')
  return data || []
}
const soft = promise => promise.catch(() => ({ missing: true }))

export async function loadProgress(client, profileId) {
  const today = chicagoDate()
  const [skills, courses, lessons, progress, assigned, template, settings, week] = await Promise.all([
    loadCoverage(client, profileId),
    rows(client.from('courses').select('id,slug,title,audience,sort_order')),
    rows(client.from('lessons').select('id,course_id,lesson_number,title,lesson_type,content_url')),
    rows(client.from('user_progress').select('lesson_id,status,completed_at').eq('profile_id', profileId)),
    rows(client.from('course_assignments').select('course_id').eq('profile_id', profileId)),
    client.rpc('plan_template', { p_profile_id: profileId }).then(r => (r.error ? null : r.data), () => null),
    soft(loadSettings(client, profileId)),
    soft(loadWeek(client, profileId, currentWeekStart())),
  ])
  const slots = template?.length ? template : DEFAULT_PLAN
  const report = week.missing ? null : week.data
  return {
    today, slots, report,
    map: skills.map, progress: skills.progress, skillsMissing: skills.missing,
    available: sourceAvailability(skills.courses, skills.lessons),
    courses: childCourses({ courses, lessons, progress, assigned: assigned.map(a => a.course_id), slots }),
    settings: settings.missing ? null : settings.data,
    todaySteps: report?.days?.find(d => d.day === today)?.steps || [],
  }
}

export async function loadLesson(url) {
  const response = url ? await fetch(url).catch(() => null) : null
  if (!response?.ok) throw new Error('This lesson did not load. Check the connection.')
  return { data: await response.json() }
}
