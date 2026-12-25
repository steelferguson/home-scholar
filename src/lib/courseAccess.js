export function hasFreeChoice(active) {
  return active?.role === 'child' && Boolean(active.free_choice_profiles?.profile_id)
}
// Only a family child without free choice is on a daily plan; a child of a
// public account always picks freely from their courses.
export function isPlanned(active, isFamily) {
  return isFamily && active?.role === 'child' && !hasFreeChoice(active)
}
export function picksFreely(active, isFamily) {
  return active?.role === 'child' && (!isFamily || hasFreeChoice(active))
}
// Coins a public child earns per finish (finish_free_choice returns 0 or -1).
export const COINS_FIRST = 10
export const COINS_REPEAT = 5
export function isAssigned(active, assignments, courseId) {
  if (!active || active.role !== 'child') return true
  return (assignments[active.id] || []).includes(courseId)
}

export function visibleCourses(courses, active, assignments) {
  return courses.filter(course => isAssigned(active, assignments, course.id))
}
