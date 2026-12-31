const PRIORITY = { pending: 0, correction: 1, open: 2 }

// Earlier unresolved work is part of the queue. Never limit it to this week's report.
export async function loadOfflineReview(client, profileId) {
  const { data, error } = await client.rpc('offline_review_queue', { p_profile_id: profileId })
  if (error || !Array.isArray(data)) throw new Error('Could not check offline work.')
  return { data: [...data].sort((a, b) => PRIORITY[a.review_state] - PRIORITY[b.review_state]
    || a.school_day.localeCompare(b.school_day) || a.slot - b.slot) }
}

export async function reviewOffline(client, store, profileId, step, decision, note, password) {
  if (!Object.hasOwn(PRIORITY, step.review_state) || (decision !== 'approve' && !(decision === 'correction' && step.review_state === 'pending'))) {
    throw new Error('Check the latest report before reviewing this work.')
  }
  if (note.length > 500) throw new Error('Keep your note to 500 characters or fewer.')
  try {
    await store.unlock(password)
  } catch {
    throw new Error('Check your parent password and connection, then try again.')
  }
  try {
    const { data, error } = await client.rpc('review_offline_step', {
      p_profile_id: profileId,
      p_step_id: step.step_id,
      p_revision: step.revision,
      p_decision: decision,
      p_note: note.trim() || null,
    })
    if (!error && data === (decision === 'approve' ? 'approved' : 'correction')) return data
  } catch { /* The write may have landed even if the response was lost. */ }
  throw Object.assign(new Error('Could not confirm this change. Check the latest report before trying again.'), { refresh: true })
}
