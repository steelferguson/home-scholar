// Investigation log: after a science lesson's "Try it at home" activity the
// child writes what they predicted and what happened (and can tick that they
// drew it on paper). It is saved as a work_items row of kind 'investigation'
// (scripts/setup_investigation_log.sql widens the kind check) so it lands in
// the parent review queue next to writing and the reading log. Pure, so the
// rules are unit tested (tests/investigation.test.js).
//
// Content: a kid lesson's "activity" may carry "predict", the question asked
// before the activity ("Which ice cube will melt first?"). The log is shown
// for every valid activity unless the activity says "log": false.

export const MAX_TEXT = 300
export const DREW_ITEM = 'I drew it on paper'
export const DEFAULT_PREDICT = 'What do you think will happen?'

export const hasLog = activity => Boolean(activity && typeof activity === 'object' && activity.log !== false)
export const predictPrompt = activity => (typeof activity?.predict === 'string' && activity.predict.trim()) || DEFAULT_PREDICT

const clean = text => String(text || '').trim().slice(0, MAX_TEXT)

// A message for the child, or null when the log can be saved: what happened,
// or a drawing on paper, is enough.
export function investigationProblem({ happened, drew } = {}) {
  if (!clean(happened) && !drew) return 'Tell what happened, or tick that you drew it.'
  return null
}

// The work_items row (see src/lib/workItems.js for the contract).
export function investigationRow(profileId, lessonId, { activity, predicted, happened, drew } = {}) {
  const title = String(activity?.title || 'Science investigation').trim()
  const p = clean(predicted), h = clean(happened)
  const lines = [p && `I predicted: ${p}`, h && `What happened: ${h}`].filter(Boolean)
  const prompt = [`Try it at home: ${title}`, `Predict: ${predictPrompt(activity)}`, activity?.talk && `Talk about it: ${activity.talk}`].filter(Boolean).join('\n')
  return {
    profile_id: profileId, lesson_id: lessonId ?? null, kind: 'investigation',
    mode: lines.length ? 'typed' : 'paper',
    title: `Science log: ${title}`.slice(0, 200),
    prompt: prompt.slice(0, 2000),
    body: lines.length ? lines.join('\n') : null,
    planner: [],
    checklist: [{ item: DREW_ITEM, checked: Boolean(drew) }],
  }
}
