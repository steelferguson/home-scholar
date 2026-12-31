import { test } from 'node:test'
import assert from 'node:assert/strict'
import { homeBaseDay } from '../src/lib/homeBaseDay.js'

test('Home Base opens the current learner’s next available step and never picks a profile or arbitrary destination', () => {
  const search = new URLSearchParams('from=home-base&focus=next&student=somebody&slot=9&return=https://example.org')
  const steps = [{ slot: 1, free: true }, { slot: 2, completed: true }, { slot: 3, skipped: true }, { slot: 4 }]
  const day = homeBaseDay(search, steps)
  assert.equal(day.next, steps[3])
  assert.equal(day.back, 'https://home-base-seven-beta.vercel.app/buddy#my-day')
  assert.equal(homeBaseDay(search, [{ completed:true }]).next, null)
  assert.equal(homeBaseDay(new URLSearchParams(), steps), null)
})
