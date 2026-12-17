// The second grade skill map ships with the app as content. Loaded once per
// page load and shared; a failed load can be retried.
export const SKILL_MAP_URL = '/content/skills/grade2.json'
let pending = null

export function loadSkillMap() {
  pending ??= fetch(SKILL_MAP_URL)
    .then(response => (response.ok ? response.json() : Promise.reject(new Error('skill map unavailable'))))
    .catch(error => { pending = null; throw error })
  return pending
}
