// Writing prompts (lesson type `writing_prompt`): content defaults, the record
// a finished prompt produces for the parent review queue, and the content
// validator. Pure functions; no Supabase here.
//
// Content shape:
// {
//   schema_version: 1, type: 'writing_prompt', title, icon?, week (1-18),
//   genre: one of GENRES, skill: 'write.*',
//   prompt: 'What to write about',
//   starter?: 'An optional first line to begin with',
//   goal?: 'Write 4 to 6 sentences.',
//   planner?: [{ label: 'First', hint: 'What happens first?' }, ...]   (2 to 5 boxes)
//   checklist?: ['I started each sentence with a capital letter.', ...] (defaults below)
//   examples?: [{ before: 'The cat sleeps.', after: 'The cat sleeps on my bed.' }]  (1 to 4 models)
//   draft?: 'my dog is nice. he likes to play.'   a weak draft to make better (<= 1000)
//   revise?: 'own'   make one of his own earlier typed pieces better (the lesson
//                    wrapper passes them as `pieces`; on paper he finds one)
// }
// The three optional fields are additive: an older app ignores them and still
// shows the prompt, planner and checklist.
// Writing is never graded and never blocked: every step can be skipped.

export const SCHEMA_VERSION = 1
export const GENRES = ['story', 'informational', 'letter', 'opinion', 'how-to', 'poem', 'thank-you note', 'sentences', 'revise']
export const GENRE_LABELS = {
  story: 'Story', informational: 'Facts', letter: 'Letter', opinion: 'Opinion',
  'how-to': 'How-to', poem: 'Poem', 'thank-you note': 'Thank-you note', sentences: 'Sentences', revise: 'Make it better',
}
export const GENRE_ICONS = {
  story: '📖', informational: '🔎', letter: '✉️', opinion: '💬', 'how-to': '🛠️', poem: '🎵', 'thank-you note': '💌',
  sentences: '🧱', revise: '🔧',
}
export const MAX_DRAFT = 1000
export const MAX_EXAMPLES = 4
export const SKILL_ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/
export const DEFAULT_CHECKLIST = [
  'I started each sentence with a capital letter.',
  'I ended each sentence with a . ! or ?',
  'I read it again and it makes sense.',
  'I used my best handwriting (or neat typing).',
]
export const DEFAULT_PLANNER = [
  { label: 'First', hint: 'What happens first?' },
  { label: 'Next', hint: 'What happens next?' },
  { label: 'Last', hint: 'How does it end?' },
]
export const MAX_BODY = 5000
export const MAX_PLAN_BOX = 300
export const EM_DASH = '\u2014'

export const plannerFor = content => (Array.isArray(content?.planner) && content.planner.length ? content.planner : DEFAULT_PLANNER)
export const checklistFor = content => (Array.isArray(content?.checklist) && content.checklist.length ? content.checklist : DEFAULT_CHECKLIST)

export const examplesFor = content => (Array.isArray(content?.examples) ? content.examples.filter(e => e && typeof e.before === 'string' && typeof e.after === 'string') : [])
export const draftFor = content => (typeof content?.draft === 'string' ? content.draft.trim() : '')
export const revisesOwn = content => content?.revise === 'own'

export const countWords = text => (String(text || '').trim().match(/[A-Za-z0-9']+/g) || []).length

// The planner as saved: only the boxes he filled, trimmed, in order.
export function plannerRecord(content, values) {
  return plannerFor(content)
    .map((box, i) => ({ label: box.label, text: String(values?.[i] ?? '').trim().slice(0, MAX_PLAN_BOX) }))
    .filter(box => box.text)
}

// The work_items row for a finished prompt (without profile_id / lesson_id,
// which the lesson wrapper adds). mode 'paper' keeps the planner and no body.
// `draft` is the text he started from (the content's draft, or the earlier
// piece he chose to make better); the parent sees it under the prompt.
export function workItemFor(content, { mode, body, plan, checked, draft }) {
  const items = checklistFor(content)
  const from = String(draft || '').trim()
  return {
    kind: 'writing',
    mode: mode === 'typed' ? 'typed' : 'paper',
    title: String(content?.title || 'Writing').slice(0, 200),
    prompt: [content?.prompt, content?.starter ? `Story starter: ${content.starter}` : null, from ? `Draft to make better:\n${from}` : null]
      .filter(Boolean).join('\n').slice(0, 2000),
    skill: typeof content?.skill === 'string' && SKILL_ID.test(content.skill) ? content.skill : null,
    body: mode === 'typed' ? String(body || '').trim().slice(0, MAX_BODY) : null,
    planner: plannerRecord(content, plan),
    checklist: items.map((item, i) => ({ item, checked: Boolean(checked?.[i]) })),
  }
}

// Problems with one prompt file, as strings; [] means it is fine.
export function validateWritingPrompt(content) {
  const errors = []
  const add = msg => errors.push(msg)
  if (!content || typeof content !== 'object') return ['not an object']
  if (content.type !== 'writing_prompt') add('type must be writing_prompt')
  if (content.schema_version !== SCHEMA_VERSION) add('schema_version must be 1')
  for (const field of ['title', 'prompt']) if (typeof content[field] !== 'string' || !content[field].trim()) add(`needs ${field}`)
  if (!GENRES.includes(content.genre)) add(`unknown genre ${content.genre}`)
  if (typeof content.skill !== 'string' || !content.skill.startsWith('write.')) add('skill must be a write.* id')
  if (!Number.isInteger(content.week) || content.week < 1 || content.week > 18) add('week must be 1 to 18')
  if (content.starter !== undefined && (typeof content.starter !== 'string' || !content.starter.trim())) add('starter must be text')
  if (content.planner !== undefined) {
    if (!Array.isArray(content.planner) || content.planner.length < 2 || content.planner.length > 5) add('planner needs 2 to 5 boxes')
    else {
      for (const box of content.planner) if (typeof box?.label !== 'string' || !box.label.trim()) add('every planner box needs a label')
      if (new Set(content.planner.map(b => b?.label)).size !== content.planner.length) add('planner labels must be different')
    }
  }
  if (content.checklist !== undefined && (!Array.isArray(content.checklist) || content.checklist.length < 2 || content.checklist.some(c => typeof c !== 'string' || !c.trim()))) add('checklist needs 2 or more items')
  if (content.examples !== undefined) {
    if (!Array.isArray(content.examples) || content.examples.length < 1 || content.examples.length > MAX_EXAMPLES) add(`examples needs 1 to ${MAX_EXAMPLES} pairs`)
    else if (content.examples.some(e => typeof e?.before !== 'string' || !e.before.trim() || typeof e?.after !== 'string' || !e.after.trim())) add('every example needs before and after text')
  }
  if (content.draft !== undefined && (typeof content.draft !== 'string' || !content.draft.trim() || content.draft.length > MAX_DRAFT)) add(`draft must be text of at most ${MAX_DRAFT} characters`)
  if (content.revise !== undefined && content.revise !== 'own') add('revise must be "own"')
  if (content.revise !== undefined && content.draft !== undefined) add('use draft or revise, not both')
  if (JSON.stringify(content).includes(EM_DASH)) add('contains an em dash')
  return errors
}
