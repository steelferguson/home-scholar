import assert from 'node:assert/strict'

// Simulate a parent decision in the offline browser fixture, then reopen the
// child's plan. Each call acts on the oldest pending report for this child.
export async function reviewReport(page, decision = 'approve') {
  const result = await page.evaluate(async decision => {
    const { supabase } = await import('/tests/profile-backend.js')
    const profile = { p_profile_id: 'rush' }
    const { data } = await supabase.rpc('offline_review_queue', profile)
    const report = data.find(step => step.review_state === 'pending')
    if (!report || report.completed || !report.reported_at) throw Error('Expected a pending report')
    const args = { ...profile, p_step_id: report.step_id, p_revision: report.revision, p_decision: decision, p_note: 'Private parent note' }
    await supabase.auth.signInWithPassword({ password: 'test-parent-password' })
    const result = await supabase.rpc('review_offline_step', args)
    return result.data
  }, decision)
  assert.equal(result, decision === 'approve' ? 'approved' : 'correction')
  await page.reload()
}
