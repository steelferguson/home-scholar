import process from 'node:process'
import { canStart, planState } from '../../src/lib/dailyPlan.js'
import grade2 from '../../public/content/skills/grade2.json' with { type: 'json' }

// Only curriculum labels from the public map, never assessment or answer data.
const skills = new Map()
for (const { id, name, sources } of grade2.skills) {
  for (const { course, lesson_number } of sources) {
    if (!course || !lesson_number) continue
    const key = `${course}/${lesson_number}`
    if (!skills.has(key)) skills.set(key, new Map())
    skills.get(key).set(id, { id, name })
  }
}

function lessonInfo(lesson) {
  if (!lesson) return null
  const { id, title, type, number, courseSlug, courseTitle } = lesson
  return { id, title, type, number, courseSlug, courseTitle,
    skills: Array.from(skills.get(`${courseSlug}/${number}`)?.values() ?? []) }
}

function snapshot({ child, day, isToday, asOf, anyOrder, steps, additionalCompletions }) {
  const current = isToday && !child.freeChoice
  const rows = steps.map(step => ({
    ...step, any_order: anyOrder,
    review_state: step.kind === 'offline' && !step.completed && !step.skipped
      && (step.review === 'pending' || step.review === 'correction') ? step.review : null,
  }))
  const state = planState(rows)
  const status = !rows.length ? (child.freeChoice ? 'free_choice' : 'missing')
    : !state.total ? 'skipped' : state.complete ? 'complete' : 'open'
  return {
    child: { id: child.id, name: child.name, freeChoice: child.freeChoice },
    day, isToday, asOf, timeZone: 'America/Chicago',
    plan: {
      status, total: state.total, completed: state.done, remaining: state.total - state.done,
      nextStepId: current ? state.next?.id ?? null : null,
      steps: rows.map(step => ({
        id: step.id, slot: step.slot, kind: step.kind, label: step.label, title: step.title,
        status: step.skipped ? 'skipped' : step.completed ? 'completed' : 'remaining',
        ...(step.review_state ? { review: step.review_state } : {}),
        completedAt: step.completedAt, canStart: current && canStart(step, state),
        lesson: lessonInfo(step.lesson),
      })),
    },
    additionalCompletions: additionalCompletions.map(({ lesson, completedAt }) =>
      ({ lesson: lessonInfo(lesson), completedAt })),
  }
}

export default async function lessons(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'Authorization')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method_not_allowed' })
  }
  const token = /^Bearer (hs_lessons_[0-9a-f]{64})$/.exec(req.headers.authorization)?.[1]
  const unauthorized = () => {
    res.setHeader('WWW-Authenticate', 'Bearer')
    return res.status(401).json({ error: 'invalid_token' })
  }
  if (!token) return unauthorized()

  const params = new URL(req.url, 'https://scholar.invalid').searchParams
  const day = params.get('day')
  if (params.size > 1 || (params.size && (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)
    || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day))) {
    return res.status(400).json({ error: 'expected_optional_day_YYYY_MM_DD' })
  }

  const unavailable = () => res.status(503).json({ error: 'lessons_unavailable' })
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: apikey } = process.env
  if (!url || !apikey) return unavailable()
  try {
    const response = await fetch(new URL('/rest/v1/rpc/lesson_snapshot_v1', url), {
      method: 'POST', headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token, p_day: day }),
      redirect: 'error', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return unavailable()
    const data = await response.json()
    if (data === null) return unauthorized()
    return res.status(200).json(snapshot(data))
  } catch {
    return unavailable()
  }
}
