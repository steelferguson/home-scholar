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
//   id          uuid   optional: chosen by the app when photos will follow
//   kind        'writing' | 'short_response' | 'reading_log' | 'investigation' | 'paper'
//               ('investigation' needs scripts/setup_investigation_log.sql,
//               'paper' scripts/setup_paper_photos.sql)
//   mode        'typed' | 'paper'
//   title       text   short heading for the parent (<= 200)
//   prompt      text   what the child was asked (<= 2000), or null
//   body        text   what the child typed (<= 5000), or null for paper
//   planner     jsonb  [{ label, text }] or [] (writing planner, or any notes)
//   checklist   jsonb  [{ item, checked }] or [] (the child's self-check)
//   skill       text   the skill map id the piece practices (write.story), or null
// Inserts must leave reviewed_at, sticker, parent_note, source_id and the
// rating columns empty; only the review and rating functions set them.
// Photos of paper work (the `photos` column) are attached afterwards by
// src/lib/photoOutbox.js.
//
// Rating (scripts/setup_review_rating.sql): a parent may rate a reviewed piece
// Got it / Getting there / Needs help on its skill. rate_work_item() turns the
// rating into one mastery result (RATING_ATTEMPTS questions, `correct` right),
// once per work item: rating again replaces that result instead of adding one.

import { cleanPhotos } from './paperPhotos.js'

export const STICKERS = ['🌟', '🏆', '😂', '❤️', '🚀', '👍', '🧠', '🎨']
export const KINDS = ['writing', 'short_response', 'reading_log', 'investigation', 'paper']
export const MAX_NOTE = 500
export const RATING_ATTEMPTS = 4
export const RATINGS = [
  { id: 'got_it', label: 'Got it', emoji: '🟢', correct: 4 },
  { id: 'getting_there', label: 'Getting there', emoji: '🟡', correct: 2 },
  { id: 'needs_help', label: 'Needs help', emoji: '🔴', correct: 0 },
]
const SKILL_ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/
const isMissingColumn = error => Boolean(error) && (error.code === '42703' || error.code === 'PGRST204' || /column/i.test(error.message || ''))

const isMissingTable = error => Boolean(error) && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message || ''))

// Insert one work item. Returns true when saved, false otherwise (never throws).
// With an `id`, saving the same row again counts as saved.
export async function saveWorkItem(client, row) {
  if (!client || !row?.profile_id) return false
  try {
    const insert = {
      profile_id: row.profile_id, lesson_id: row.lesson_id ?? null,
      kind: KINDS.includes(row.kind) ? row.kind : 'writing',
      mode: row.mode === 'typed' ? 'typed' : 'paper',
      title: row.title ?? null, prompt: row.prompt ?? null, body: row.body ?? null,
      planner: row.planner ?? [], checklist: row.checklist ?? [],
    }
    if (row.id) insert.id = row.id
    if (typeof row.skill === 'string' && SKILL_ID.test(row.skill)) insert.skill = row.skill
    let { error } = await client.from('work_items').insert(insert)
    // A database without the skill column (setup_review.sql not re-run yet)
    // still keeps the piece, just without its skill.
    if (error && 'skill' in insert && isMissingColumn(error)) {
      delete insert.skill
      ;({ error } = await client.from('work_items').insert(insert))
    }
    return !error || Boolean(row.id && error.code === '23505')
  } catch { return false }
}

// One list, newest first: work items, and short responses (marked reviewed
// when a work_items row with their source_id exists).
//   workItems:  rows from work_items
//   responses:  rows from reading_responses (question_type 'short_response')
//   prompts:    { [`${lesson_id}:${question_id}`]: prompt text }
//   skills:     { [`${lesson_id}:${question_id}`]: the question's skill id }
// Each item carries `skill` (what a rating would count toward), `rating` and
// `workItemId` (the work_items row that holds the review, if any).
export function mergeQueue(workItems = [], responses = [], prompts = {}, skills = {}) {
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
      skill: w.rating_skill || w.skill || null, rating: w.rating || null, workItemId: w.id,
      photos: cleanPhotos(w.photos),
    })
  }
  for (const r of responses) {
    if (!String(r.response || '').trim()) continue
    const review = bySource.get(r.id)
    items.push({
      key: `r:${r.id}`, source: 'reading_response', id: r.id, profileId: r.profile_id, lessonId: r.lesson_id,
      kind: 'short_response', mode: 'typed', title: r.lessons?.title || 'Reading answer',
      prompt: prompts[`${r.lesson_id}:${r.question_id}`] || '', body: r.response,
      planner: [], checklist: [], photos: [],
      createdAt: r.created_at, reviewedAt: review?.reviewed_at || null, sticker: review?.sticker || null, note: review?.parent_note || '',
      skill: review?.rating_skill || skills[`${r.lesson_id}:${r.question_id}`] || null, rating: review?.rating || null, workItemId: review?.id || null,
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
// Pass `skills` (an object) to also collect each question's skill id.
export async function loadPrompts(responses, fetchJson, skills = null) {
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
    if (skills && typeof question?.skill === 'string') skills[`${r.lesson_id}:${r.question_id}`] = question.skill
  }
  return prompts
}

const defaultFetchJson = url => fetch(url).then(res => (res.ok ? res.json() : null))

// Everything the parent queue shows for these child profiles.
// Returns { items, missing } where missing is true when work_items is not set up.
export async function loadReviewQueue(client, profileIds, fetchJson = defaultFetchJson, limit = 300) {
  if (!client || !profileIds?.length) return { items: [], missing: false }
  let workItems = [], responses = [], missing = false
  try {
    const { data, error } = await client.from('work_items').select('*').in('profile_id', profileIds)
      .order('created_at', { ascending: false }).limit(limit)
    if (error) { if (isMissingTable(error)) missing = true; else throw error }
    workItems = data || []
  } catch (error) { if (isMissingTable(error)) missing = true; else throw error }
  try {
    const { data, error } = await client.from('reading_responses')
      .select('id,profile_id,lesson_id,question_id,response,created_at,lessons(title,content_url)')
      .in('profile_id', profileIds).eq('question_type', 'short_response')
      .order('created_at', { ascending: false }).limit(limit)
    if (!error) responses = data || []
  } catch { /* reading not set up yet: no short responses */ }
  const skills = {}
  const prompts = await loadPrompts(responses, fetchJson, skills).catch(() => ({}))
  return { items: mergeQueue(workItems, responses, prompts, skills), missing }
}

// Mark one item reviewed with an optional sticker and note. Throws a friendly
// error on failure (the parent page shows it). Parent-only in the UI: the
// database cannot tell parent from child (they share one sign-in), so the
// gate is the parent lock, as for every other parent control.
export async function reviewItem(client, item, { sticker = null, note = '' } = {}) {
  const p_sticker = STICKERS.includes(sticker) ? sticker : null
  const p_note = String(note || '').trim().slice(0, MAX_NOTE) || null
  const { data, error } = item.source === 'reading_response'
    ? await client.rpc('review_short_response', { p_response_id: item.id, p_sticker, p_note })
    : await client.rpc('review_work_item', { p_id: item.id, p_sticker, p_note })
  if (error) throw new Error(isMissingTable(error) || /function/i.test(error.message || '')
    ? 'Reviewing needs scripts/setup_review.sql to be run first.' : 'Could not save this review. Please try again.')
  const row = Array.isArray(data) ? data[0] : data
  return { ...item, reviewedAt: new Date().toISOString(), sticker: p_sticker, note: p_note || '', workItemId: row?.id || item.workItemId || (item.source === 'work_item' ? item.id : null) }
}

// The skill a rating counts toward: the map id for a content id or alias
// (`map` from loadSkillMap, optional), or the id itself. null when unusable.
export function ratingSkill(item, map) {
  const id = item?.skill
  if (typeof id !== 'string') return null
  for (const skill of map?.skills || []) if (skill.id === id) return id
  for (const skill of map?.skills || []) if ((skill.aliases || []).includes(id)) return skill.id
  return SKILL_ID.test(id) ? id : null
}

// Rate a reviewed item on its skill (`rating`: a RATINGS id, or null to take
// the rating back). Feeds mastery once per work item through
// rate_work_item(); rating again replaces the earlier result. Throws a
// friendly error. Returns the item with its new rating.
export async function rateItem(client, item, rating, skill = ratingSkill(item)) {
  const p_rating = RATINGS.some(r => r.id === rating) ? rating : null
  const id = item?.workItemId || (item?.source === 'work_item' ? item.id : null)
  if (!id) throw new Error('Mark it reviewed first, then rate it.')
  if (!skill) throw new Error('This piece has no skill to rate.')
  const { data, error } = await client.rpc('rate_work_item', { p_id: id, p_rating, p_skill: skill })
  if (error) throw new Error(/function|does not exist|schema cache/i.test(error.message || '')
    ? 'Rating needs scripts/setup_review_rating.sql to be run first.' : 'Could not save this rating. Please try again.')
  const row = Array.isArray(data) ? data[0] : data
  return { ...item, workItemId: id, rating: p_rating, skill: row?.skill_id || skill, skillState: row?.state || null, newlyMastered: Boolean(row?.newly_mastered) }
}

// A child's own typed writing pieces, newest first, for "make it better"
// prompts. [] on any failure.
export async function loadOwnPieces(client, profileId, limit = 6) {
  if (!client || !profileId) return []
  try {
    const { data, error } = await client.from('work_items').select('id,title,body,created_at')
      .eq('profile_id', profileId).eq('kind', 'writing').eq('mode', 'typed')
      .order('created_at', { ascending: false }).limit(limit)
    if (error) return []
    return (data || []).filter(row => String(row.body || '').trim()).map(row => ({ id: row.id, title: row.title || 'My writing', body: String(row.body).trim() }))
  } catch { return [] }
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
