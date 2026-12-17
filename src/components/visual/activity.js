// A kid lesson may carry a top-level "activity": a hands-on idea for a
// parent (title, materials, steps, talk, safety). The kid player shows it
// as one last "Try it at home" step. Pure, no DOM.

export function validActivity(a) {
  return Boolean(a && typeof a === 'object' && typeof a.title === 'string' && a.title
    && Array.isArray(a.materials) && Array.isArray(a.steps) && a.steps.length > 0)
}

// The steps the kid player shows: the lesson's own, plus the activity card
// at the end when there is a valid one. Adult lessons are left alone.
export function lessonSteps(content) {
  const steps = Array.isArray(content?.steps) ? content.steps : null
  if (!steps || content.theme !== 'kid' || !validActivity(content.activity)) return steps
  return [...steps, { type: 'activity', activity: content.activity, say: `Try it at home: ${content.activity.title}. Ask a grown-up to help.` }]
}
