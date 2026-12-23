// Which kind of slip he makes on passage questions, for the parent's report
// and Friday summary. The kind of a first wrong answer is kept in
// reading_responses.response, which graded questions never used, as
// 'slip:<kind>' ('slip:other' when no kind fits), so no database update is
// needed. Misses from before this was added have nothing there and are left out.
import { addDays, chicagoDate } from './skills.js'

const PREFIX = 'slip:'
export const slipResponse = result => (result?.tries > 0 && !result.firstTry ? `${PREFIX}${result.slip || 'other'}` : null)

// In parent words, to follow "5 of 8 first-try misses this week were".
export const SLIP_LABELS = {
  not_in_text: 'made-up facts (the text never says them)',
  opposite: 'the opposite of what the text says',
  wrong_part: 'details from the text that answered a different question',
  too_small: 'one small detail in place of the big idea',
  overlooked: '“It does not say” when the text does say it',
  meaning: 'word meanings that did not fit the sentence',
  order: 'events put in the wrong order',
}

// rows: reading_responses rows of one week. earlier: rows from before it for
// the same lessons. Only the first time through a passage counts (a second
// reading already knows the answers), the same rule as child_week_report().
export function tallySlips(rows, earlier = []) {
  const first = new Map()
  for (const row of [...(earlier || []), ...(rows || [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    if (!first.has(row.lesson_id)) first.set(row.lesson_id, row.attempt_id ?? null)
  }
  const kinds = {}
  let misses = 0
  for (const row of rows || []) {
    if (row.first_try !== false || row.question_type === 'short_response' || first.get(row.lesson_id) !== (row.attempt_id ?? null)) continue
    if (typeof row.response !== 'string' || !row.response.startsWith(PREFIX)) continue
    misses++
    const kind = row.response.slice(PREFIX.length)
    kinds[kind] = (kinds[kind] || 0) + 1
  }
  return { misses, kinds }
}

// The kind he makes most, as one line, or null when there is too little to
// say (under 3 misses, or no kind twice). A tie goes to made-up facts.
export function slipLine(slips) {
  const { misses = 0, kinds = {} } = slips || {}
  const order = Object.keys(SLIP_LABELS)
  const top = order.filter(k => kinds[k]).sort((a, b) => kinds[b] - kinds[a] || order.indexOf(a) - order.indexOf(b))[0]
  if (misses < 3 || !top || kinds[top] < 2) return null
  return `${kinds[top]} of ${misses} first-try misses this week were ${SLIP_LABELS[top]}.`
}

// Tally one week (Monday `start`) from the database, or null when it cannot
// be read. The Supabase client is passed in, as in family/report/reportApi.js.
export async function loadSlips(client, profileId, start) {
  try {
    const columns = 'lesson_id,attempt_id,question_type,first_try,response,created_at'
    // A day more on each side in UTC, then the Chicago days of the week.
    const { data, error } = await client.from('reading_responses').select(columns).eq('profile_id', profileId)
      .gte('created_at', `${addDays(start, -1)}T00:00:00Z`).lt('created_at', `${addDays(start, 8)}T00:00:00Z`)
    if (error || !Array.isArray(data)) return null
    const day = row => chicagoDate(new Date(row.created_at))
    const rows = data.filter(r => day(r) >= start && day(r) <= addDays(start, 6))
    if (!rows.some(r => typeof r.response === 'string' && r.response.startsWith(PREFIX))) return { misses: 0, kinds: {} }
    const lessons = [...new Set(rows.map(r => r.lesson_id))]
    const before = await client.from('reading_responses').select('lesson_id,attempt_id,created_at').eq('profile_id', profileId)
      .in('lesson_id', lessons).lt('created_at', `${addDays(start, 1)}T00:00:00Z`)
    const earlier = (Array.isArray(before.data) ? before.data : []).filter(r => day(r) < start)
    return tallySlips(rows, earlier)
  } catch { return null }
}
