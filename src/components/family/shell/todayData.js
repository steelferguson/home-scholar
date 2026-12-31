import { useCallback, useEffect, useRef, useState } from 'react'
import { loadOfflineReview } from './offlineReview.js'
import { loadSkillMap } from '../../../lib/skillMap'
import { currentWeekStart, shiftWeek, shapeReport } from '../../../lib/report'
import { chicagoDate } from '../../../lib/engagement'
import { loadReviewQueue, groupByChild } from '../../../lib/workItems'
import { loadEngagement } from '../../../hooks/useEngagement'
import { isMissing, loadWeek } from '../report/reportApi'

// One read for the Today view. Nothing here may write: the day's plan is read
// from child_week_report(), never daily_plan(), because daily_plan() builds
// and fixes the day the first time it is called, and that belongs to the child.
// Each part fails on its own: { status: 'ready' | 'missing' | 'error', data }.
const part = load => Promise.resolve().then(load).then(
  result => (result?.missing ? { status: 'missing', data: null } : { status: 'ready', data: result?.data ?? null }),
  () => ({ status: 'error', data: null }))

async function rpc(client, name, id) {
  const { data, error } = await client.rpc(name, { p_profile_id: id })
  if (error) { if (isMissing(error)) return { missing: true }; throw error }
  return { data }
}

export async function loadToday(client, children) {
  const today = chicagoDate()
  const start = currentWeekStart()
  const map = await loadSkillMap().catch(() => null)
  const report = (id, from) => part(async () => {
    const week = await loadWeek(client, id, from)
    return week.missing ? week : { data: shapeReport(week.data, map) }
  })
  const [review, rows] = await Promise.all([
    part(async () => {
      const queue = await loadReviewQueue(client, children.map(c => c.child.id))
      if (queue.missing) return queue
      const groups = groupByChild(queue.items, children.map(c => c.child.id))
      return { data: Object.fromEntries(Object.entries(groups).map(([id, group]) => [id, group.waiting.length])) }
    }),
    Promise.all(children.map(async ({ child, planned }) => {
      const none = { status: 'ready', data: null }
      const [offline, runs, week, lastWeek, checks, screen, engagement, facts, template] = await Promise.all([
        part(() => loadOfflineReview(client, child.id)),
        part(() => rpc(client, 'checkpoint_runs_for', child.id)),
        ...(planned ? [
          report(child.id, start), report(child.id, shiftWeek(start, -1)),
          part(() => rpc(client, 'fluency_checks_for', child.id)),
          part(() => rpc(client, 'child_screen_time_today', child.id)),
          loadEngagement(client, child.id),
          // For the times tables suggestion: his skills, and whether the plan has them already (read only).
          part(() => rpc(client, 'skill_progress_for', child.id)), part(() => rpc(client, 'plan_template', child.id)),
        ] : [none, none, none, none, null, none, none]),
      ])
      return { child, planned, offline, runs, week, lastWeek, checks, screen, engagement, facts, template }
    })),
  ])
  const parts = [review, ...rows.flatMap(r => [r.runs, r.week, r.lastWeek, r.checks])]
  return { today, review, rows, at: new Date(), failed: parts.some(p => p.status === 'error') }
}

// Loads on mount, again every minute and whenever the page comes back into
// view, and keeps showing the last answer while a new one loads.
export function useToday(client, children, onRefresh) {
  const key = children.map(c => `${c.child.id}:${c.planned}`).join(',')
  const [state, setState] = useState({ key: null, data: null })
  const [busy, setBusy] = useState(false)
  const latest = useRef({ children, onRefresh })
  useEffect(() => { latest.current = { children, onRefresh } })
  const run = useRef(0)
  const load = useCallback(async () => {
    const mine = ++run.current
    setBusy(true)
    const data = await loadToday(client, latest.current.children).catch(() => null)
    if (mine !== run.current) return
    setState(previous => ({ key, data: data || (previous.key === key ? previous.data : null), error: !data }))
    setBusy(false)
  }, [client, key])
  useEffect(() => {
    void Promise.resolve().then(load)
    const again = () => { if (!document.hidden) { void load(); latest.current.onRefresh?.() } }
    const timer = setInterval(again, 60000)
    window.addEventListener('focus', again)
    const runs = run
    return () => { runs.current++; clearInterval(timer); window.removeEventListener('focus', again) }
  }, [load])
  const current = state.key === key ? state : { data: null, error: false }
  return { data: current.data, error: current.error, busy, refresh: () => { void load(); latest.current.onRefresh?.() } }
}
