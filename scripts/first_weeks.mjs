// Prints what the default daily plan serves a new second grader, school day by
// school day (every step finished every day, starting on a Monday). It runs the
// offline plan (tests/fixtures/daily-plan.js, the mirror of
// scripts/daily_plan_v2.sql) with a pretend clock, so no database is needed.
//   node scripts/first_weeks.mjs [days=10] [--json]
// tests/walkthrough-*.mjs import firstWeeks() to know which lessons to play.
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function firstWeeks(days = 10, monday = '2027-01-04') {
  const root = resolve(import.meta.dirname, '..')
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  // A plain object with hidden methods, so Object.keys() lists the stored keys as in a browser.
  const store = {}
  for (const [name, value] of Object.entries({
    getItem: key => (Object.hasOwn(store, key) ? store[key] : null),
    setItem: (key, text) => { store[key] = String(text) },
    removeItem: key => { delete store[key] },
  })) Object.defineProperty(store, name, { value, enumerable: false })
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true })
  store.setItem('fixture:grade2', '1')
  const RealDate = Date
  let clock = 0
  const server = await createServer({ root, configFile: false, envFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })
  const out = []
  try {
    const { planRpc } = await server.ssrLoadModule('/tests/fixtures/daily-plan.js')
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [clock])) }
      static now() { return clock }
    }
    for (let i = 0; i < days; i++) {
      // Noon in Texas; five school days, then the weekend off.
      clock = RealDate.parse(`${monday}T18:00:00Z`) + (Math.floor(i / 5) * 7 + (i % 5)) * 864e5
      const id = 'example-learner'
      const { data: steps } = await planRpc('daily_plan_with_review', { p_profile_id: id })
      out.push({ schoolDay: i + 1, date: steps[0].school_day, steps: steps.map(s => ({ slug: s.slug, lesson: s.lesson_number, type: s.lesson_type, title: s.title, label: s.label, kind: s.kind, paid: s.paid })) })
      for (const s of steps) {
        const { error } = s.kind === 'offline'
          ? await planRpc('review_offline_step', { p_profile_id: id, p_step_id: s.step_id, p_revision: s.revision, p_decision: 'approve' })
          : await planRpc('finish_daily_step', { p_profile_id: id, p_day: s.school_day, p_slot: s.slot, p_lesson_id: s.lesson_id }, async kind => (kind ? { data: [{ cents: 0 }] } : { earnedToday: 0 }))
        if (error) throw new Error(`day ${i + 1} ${s.title}: ${error.message}`)
      }
    }
  } finally {
    globalThis.Date = RealDate
    await server.close()
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage
  }
  return out
}

// Each lesson once, in the order he meets it.
export function lessonList(plan) {
  const seen = new Map()
  for (const day of plan) for (const s of day.steps) if (s.slug && !seen.has(`${s.slug}/${s.lesson}`)) seen.set(`${s.slug}/${s.lesson}`, { ...s, schoolDay: day.schoolDay })
  return [...seen.values()]
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = await firstWeeks(Number(process.argv[2]) || 10)
  if (process.argv.includes('--json')) console.log(JSON.stringify(plan, null, 1))
  else for (const day of plan) {
    console.log(`\nDay ${day.schoolDay} (${new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })})`)
    for (const s of day.steps) console.log(`  ${s.slug ? `${s.slug} ${s.lesson}`.padEnd(22) : 'off screen'.padEnd(22)} ${s.title}${s.paid ? ' (pays)' : ''}`)
  }
}
