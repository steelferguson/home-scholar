// Data for the parent report (scripts/setup_reports.sql). Every loader takes
// the Supabase client so the fixtures can pass their own. A missing function
// or table comes back as { missing: true } instead of an error, so the page
// can say which script to run.
import { useCallback, useEffect, useState } from 'react'
import { loadSkillMap } from '../../../lib/skillMap'
import { DECK_SLUG } from '../../../lib/mathFacts'
import { loadSlips } from '../../../lib/readingSlips'

const MISSING = /could not find the function|does not exist|schema cache|PGRST202|42883|42P01/i
export const isMissing = error => Boolean(error) && (MISSING.test(error.message || '') || MISSING.test(error.code || '') || error.status === 404)

async function rpc(client, name, args) {
  const { data, error } = await client.rpc(name, args)
  if (error) {
    if (isMissing(error)) return { missing: true }
    throw new Error(error.message || 'Could not load. Please try again.')
  }
  return { data }
}

export async function loadWeek(client, profileId, weekStart) {
  const week = await rpc(client, 'child_week_report', { p_profile_id: profileId, p_week_start: weekStart })
  // Which kinds of slips he made on passages: read beside the report, and left out when it cannot be read.
  if (week.data?.reading && !week.data.reading.slips) {
    const slips = await loadSlips(client, profileId, week.data.week_start || weekStart)
    if (slips) return { data: { ...week.data, reading: { ...week.data.reading, slips } } }
  }
  return week
}
export const loadRecords = (client, profileId, from, to) => rpc(client, 'child_records', { p_profile_id: profileId, p_from: from, p_to: to })
export const loadSettings = (client, profileId) => rpc(client, 'child_settings_get', { p_profile_id: profileId })
export const saveSettings = (client, profileId, settings) => rpc(client, 'child_settings_set', { p_profile_id: profileId, p_settings: settings })

// The skill map, the child's progress, and which lessons exist (for "coming soon").
export async function loadCoverage(client, profileId) {
  const [map, progress, courses, lessons] = await Promise.all([
    loadSkillMap(),
    client.rpc('skill_progress_for', { p_profile_id: profileId }).then(r => (r.error ? null : r.data), () => null),
    client.from('courses').select('id,slug').then(r => r.data || [], () => []),
    client.from('lessons').select('course_id,lesson_number').then(r => r.data || [], () => []),
  ])
  const byId = {}
  for (const row of progress || []) byId[row.skill_id] = row
  return { map, progress: byId, missing: progress == null, courses, lessons }
}

// Math Facts stats for one child (flashcard_progress under the math-facts deck).
export async function loadFactStats(client, profileId) {
  const { data: deck } = await client.from('flashcard_decks').select('id').eq('slug', DECK_SLUG).maybeSingle()
  if (!deck?.id) return {}
  let { data, error } = await client.from('flashcard_progress').select('card_key,correct_count,incorrect_count,fast_days,last_fast_day').eq('profile_id', profileId).eq('deck_id', deck.id)
  if (error) ({ data } = await client.from('flashcard_progress').select('card_key,correct_count,incorrect_count').eq('profile_id', profileId).eq('deck_id', deck.id))
  return Object.fromEntries((data || []).map(row => [row.card_key, row]))
}

// Runs a loader returning { data } or { missing: true } and tracks its state:
// { status: 'loading' | 'ready' | 'missing' | 'error', data, error, reload }.
// `key` changes start a new load; results of an older load are dropped.
export function useLoad(loader, key) {
  const [tick, setTick] = useState(0)
  const token = `${key}#${tick}`
  const [state, setState] = useState({ token: null, status: 'loading', data: null, error: null })
  useEffect(() => {
    let live = true
    Promise.resolve().then(loader)
      .then(result => { if (live) setState(result?.missing ? { token, status: 'missing', data: null, error: null } : { token, status: 'ready', data: result?.data ?? result, error: null }) })
      .catch(error => { if (live) setState({ token, status: 'error', data: null, error: error.message || 'Could not load. Please try again.' }) })
    return () => { live = false }
    // The loader closes over `key`; a new token (key or reload) is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])
  const reload = useCallback(() => setTick(n => n + 1), [])
  const current = state.token === token ? state : { status: 'loading', data: null, error: null }
  return { ...current, reload, loading: current.status === 'loading' }
}
