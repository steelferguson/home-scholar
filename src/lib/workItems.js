// Parent review queue: the work_items table (scripts/setup_review.sql) plus the
// typed short responses already kept in reading_responses. Every function takes
// the Supabase client as an argument so the logic runs in node tests and in
// /preview.html with a stand-in client. Everything fails soft: a missing table
// or a network error never blocks a child from finishing a lesson, and the
// parent page shows an empty queue with a note instead of crashing.
//
// work_items contract (what any feature may insert, e.g. a reading log):
//   profile_id  uuid   the child profile (required)
//   lesson_id   uuid   the lesson it came from, or null
//   kind        'writing' | 'short_response' | 'reading_log' | 'investigation'
//               ('investigation' needs scripts/setup_investigation_log.sql)
//   mode        'typed' | 'paper'
//   title       text   short heading for the parent (<= 200)
//   prompt      text   what the child was asked (<= 2000), or null
//   body        text   what the child typed (<= 5000), or null for paper
//   planner     jsonb  [{ label, text }] or [] (writing planner, or any notes)
//   checklist   jsonb  [{ item, checked }] or [] (the child's self-check)
// Inserts must leave reviewed_at, sticker, parent_note and source_id empty;
// only the review functions set them.

export const STICKERS = ['🌟', '🏆', '😂', '❤️', '🚀', '👍', '🧠', '🎨']
export const KINDS = ['writing', 'short_response', 'reading_log', 'investigation']
export const MAX_NOTE = 500

const isMissingTable = error => Boolean(error) && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message || ''))

// Insert one work item. Returns true when saved, false otherwise (never throws).
export async function saveWorkItem(client, row) {
  if (!client || !row?.profile_id) return false
  try {
    const { error } = await client.from('work_items').insert({
      profile_id: row.profile_id, lesson_id: row.lesson_id ?? null,
      kind: KINDS.includes(row.kind) ? row.kind : 'writing',
      mode: row.mode === 'typed' ? 'typed' : 'paper',
      title: row.title ?? null, prompt: row.prompt ?? null, body: row.body ?? null,
      planner: row.planner ?? [], checklist: row.checklist ?? [],
    })
    return !error
  } catch { return false }
}

// One list, newest first: work items, and short responses (marked reviewed
// when a work_items row with their source_id exists).
//   workItems:  rows from work_items
//   responses:  rows from reading_responses (question_type 'short_response')
//   prompts:    { [`${lesson_id}:${question_id}`]: prompt text }
export function mergeQueue(workItems = [], responses = [], prompts = {}) {
  const bySource = new Map()
  const items = []
  for (const w of workItems) {
    if (w.source_id) { bySource.set(w.source_id, w); continue }
    items.push({
      key: `w:${w.id}`, source: 'work_item', id: w.id, profileId: w.profile_id, lessonId: w.lesson_id,
      kind: w.kind, mode: w.mode, title: w.title || 'Writing', prompt: w.prompt || '', body: w.body || '',
      planner: Array.isArray(w.planner) ? w.planner : [], checklist: Array.isArray(w.checklist) ? w.checklist : [],
      details: w.planner && typeof w.planner === 'object' && !Array.isArray(w.planner) ? w.planner : null, // reading_log: { minutes, stars }
      createdAt: w.created_at, reviewedAt: w.reviewed_at || null, sticker: w.sticker || null, note: w.parent_note || '',
    })
  }
  for (const r of responses) {
    if (!String(r.response || '').trim()) continue
    const review = bySource.get(r.id)
    items.push({
      key: `r:${r.id}`, source: 'reading_response', id: r.id, profileId: r.profile_id, lessonId: r.lesson_id,
      kind: 'short_response', mode: 'typed', title: r.lessons?.title || 'Reading answer',
      prompt: prompts[`${r.lesson_id}:${r.question_id}`] || '', body: r.response,
      planner: [], checklist: [],
      createdAt: r.created_at, reviewedAt: review?.reviewed_at || null, sticker: review?.sticker || null, note: review?.parent_note || '',
    })
  }
  return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

// { [profileId]: { waiting: [...], reviewed: [...] } }, both newest first.
export function groupByChild(items, profileIds) {
  const groups = Object.fromEntries(profileIds.map(id => [id, { waiting: [], reviewed: [] }]))
  for (const item of items) {
    const group = groups[item.profileId]
    if (group) (item.reviewedAt ? group.reviewed : group.waiting).push(item)
  }
  return groups
}

// The question prompt for each short response, from its lesson's content JSON.
export async function loadPrompts(responses, fetchJson) {
  const prompts = {}
  const byUrl = new Map()
  for (const r of responses) {
    const url = r.lessons?.content_url
    if (url && !byUrl.has(url)) byUrl.set(url, fetchJson(url).catch(() => null))
  }
  for (const r of responses) {
    const content = await byUrl.get(r.lessons?.content_url)
    const question = content?.questions?.find?.(q => q.id === r.question_id)
    if (question?.prompt) prompts[`${r.lesson_id}:${r.question_id}`] = question.prompt
  }
  return prompts
}

const defaultFetchJson = url => fetch(url).then(res => (res.ok ? res.json() : null))

// Everything the parent queue shows for these child profiles.
// Returns { items, missing } where missing is true when work_items is not set up.
export async function loadReviewQueue(client, profileIds, fetchJson = defaultFetchJson) {
  if (!client || !profileIds?.length) return { items: [], missing: false }
  let workItems = [], responses = [], missing = false
  try {
    const { data, error } = await client.from('work_items').select('*').in('profile_id', profileIds)
      .order('created_at', { ascending: false }).limit(300)
    if (error) { if (isMissingTable(error)) missing = true; else throw error }
    workItems = data || []
  } catch (error) { if (isMissingTable(error)) missing = true; else throw error }
  try {
    const { data, error } = await client.from('reading_responses')
      .select('id,profile_id,lesson_id,question_id,response,created_at,lessons(title,content_url)')
      .in('profile_id', profileIds).eq('question_type', 'short_response')
      .order('created_at', { ascending: false }).limit(300)
    if (!error) responses = data || []
  } catch { /* reading not set up yet: no short responses */ }
  const prompts = await loadPrompts(responses, fetchJson).catch(() => ({}))
  return { items: mergeQueue(workItems, responses, prompts), missing }
}

// Mark one item reviewed with an optional sticker and note. Throws a friendly
// error on failure (the parent page shows it). Parent-only in the UI: the
// database cannot tell parent from child (they share one sign-in), so the
// gate is the parent lock, as for every other parent control.
export async function reviewItem(client, item, { sticker = null, note = '' } = {}) {
  const p_sticker = STICKERS.includes(sticker) ? sticker : null
  const p_note = String(note || '').trim().slice(0, MAX_NOTE) || null
  const { error } = item.source === 'reading_response'
    ? await client.rpc('review_short_response', { p_response_id: item.id, p_sticker, p_note })
    : await client.rpc('review_work_item', { p_id: item.id, p_sticker, p_note })
  if (error) throw new Error(isMissingTable(error) || /function/i.test(error.message || '')
    ? 'Reviewing needs scripts/setup_review.sql to be run first.' : 'Could not save this review. Please try again.')
  return { ...item, reviewedAt: new Date().toISOString(), sticker: p_sticker, note: p_note || '' }
}

// The latest stickers and notes for one child, newest first. [] on any failure.
export async function loadNotes(client, profileId, limit = 3) {
  if (!client || !profileId) return []
  try {
    const { data, error } = await client.from('work_items')
      .select('id,title,sticker,parent_note,reviewed_at')
      .eq('profile_id', profileId).not('reviewed_at', 'is', null)
      .order('reviewed_at', { ascending: false }).limit(limit * 4)
    if (error) return []
    return (data || []).filter(row => row.sticker || row.parent_note).slice(0, limit)
  } catch { return [] }
}
