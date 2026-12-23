import { useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../../../supabaseClient'
import { queryData, useQuery } from '../../../hooks/useQuery'
import PlanEditor from '../PlanEditor'

// /parent/plan#times-tables (from Today) opens the editor at that suggestion.
export default function PlanSection({ profiles }) {
  const { hash } = useLocation()
  const load = useCallback(() => queryData(supabase.from('courses').select('id,slug,title,audience').order('sort_order')), [])
  const courses = useQuery('parent-plan-courses', load)
  if (courses.loading) return <p role="status">Loading the plan…</p>
  if (courses.error) return <p role="alert">Could not load the courses. <button type="button" onClick={courses.retry}>Try again</button></p>
  return <div className="family-plan">{profiles.map(child => <PlanEditor key={child.id} child={child} startOpen={hash === '#times-tables'} courses={courses.data || []} />)}</div>
}
