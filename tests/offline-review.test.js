import assert from 'node:assert/strict'
import test from 'node:test'
import { loadOfflineReview, reviewOffline } from '../src/components/family/shell/offlineReview.js'

const work = { step_id: 'w1', review_state: 'pending', revision: 2, slot: 3, school_day: '2026-12-18' }
function fixture(answer = { data: 'approved' }) {
  const calls = []
  const store = { unlock: async password => { calls.push('unlock'); if (password !== 'fresh') throw Error('private detail') } }
  const client = { rpc: async (name, args) => { calls.push([name, args]); return answer } }
  return { calls, client, store }
}

test('parent queue reads without making a plan and brings the oldest unresolved report to the top', async () => {
  const open = { ...work, step_id: 'w2', review_state: 'open', slot: 1 }
  const prior = { ...work, step_id: 'w3', school_day: '2026-11-20' }
  const correction = { ...prior, step_id: 'w4', review_state: 'correction' }
  const { client, calls } = fixture({data:[open, work, correction, prior]})
  assert.deepEqual(await loadOfflineReview(client, 'child-a'), {data:[prior, work, correction, open]})
  assert.deepEqual(calls, [['offline_review_queue', {p_profile_id:'child-a'}]])
})

test('an unreadable queue is different from an empty one', async () => {
  assert.deepEqual(await loadOfflineReview(fixture({data:[]}).client, 'c'), {data:[]})
  for (const answer of [{error:{message:'database details'}},{data:null}]) {
    await assert.rejects(loadOfflineReview(fixture(answer).client,'c'), /Could not check/)
  }
})

test('every decision requires fresh confirmation and sends only the chosen child, step, revision, decision and private note', async () => {
  const {client,store,calls} = fixture()
  for (const state of ['pending','correction','open']) {
    const result = await reviewOffline(client, store, 'child-a', {...work,review_state:state}, 'approve','  read aloud  ','fresh')
    assert.equal(result,'approved')
    assert.deepEqual(calls.splice(0), ['unlock',['review_offline_step', {
      p_profile_id:'child-a',p_step_id:'w1',p_revision:2,p_decision:'approve',p_note:'read aloud',
    }]])
  }
  const f = fixture({data:'correction'})
  assert.equal(await reviewOffline(f.client,f.store,'child-b',work,'correction','   ','fresh'),'correction')
  assert.equal(f.calls[1][1].p_note,null)
  assert.equal(f.calls[1][1].p_decision,'correction')
})

test('no write for the wrong password, unsupported decision, oversized note or correction without a report', async () => {
  const {client,store,calls} = fixture()
  for (const [row,action,note] of [[work,'skip',''],[work,'approve','x'.repeat(501)],[{...work,review_state:'open'},'correction','']]) {
    await assert.rejects(reviewOffline(client,store,'c',row,action,note,'fresh'))
  }
  assert.deepEqual(calls,[])
  await assert.rejects(reviewOffline(client, store,'c', work, 'approve','','wrong'),/parent password/)
  assert.deepEqual(calls,['unlock'])
})

test('a conflict or lost reply never confirms a result or exposes database details', async () => {
  for (const outcome of [{error:{message:'private detail'}},{data:null},{data:'correction'}]) {
    const {client,store} = fixture(outcome)
    await assert.rejects(reviewOffline(client,store,'c',work,'approve','','fresh'), /Check the latest/)
  }
})
