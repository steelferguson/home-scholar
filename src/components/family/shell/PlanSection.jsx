import { useCallback } from 'react'
import { supabase } from '../../../supabaseClient'
import { queryData, useQuery } from '../../../hooks/useQuery'
import PlanEditor from '../PlanEditor'

export default function PlanSection({ profiles }) {
  const load = useCallback(() => queryData(supabase.from('courses').select('id,slug,title,audience').order('sort_order')), [])
  const courses = useQuery('parent-plan-courses', load)
  if (courses.loading) return <p role="status">Loading the plan…</p>
  if (courses.error) return <p role="alert">Could not load the courses. <button type="button" onClick={courses.retry}>Try again</button></p>
  return <div className="family-plan">{profiles.map(child => <PlanEditor key={child.id} child={child} courses={courses.data || []} />)}</div>
}
