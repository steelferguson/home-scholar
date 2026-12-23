// Offline browser check for the parent rating of reviewed writing
// (scripts/setup_review_rating.sql, mirrored by tests/fixtures/engagement.js):
// a writing piece shows Got it / Getting there / Needs help on its skill, the
// rating is saved with the review and moves the skill, a reading log has no
// rating, and changing the rating later does not count twice.
// Usage: PORT=5191 node tests/profiles-serve.mjs & node tests/review-rating-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191; screenshots go to SCREENSHOT_DIR.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const browser = await chromium.launch()
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(`${base}/parent/review`)
  await page.evaluate(() => {
    localStorage.clear()
    const at = h => new Date(Date.now() - h * 3600e3).toISOString()
    localStorage.setItem('fixture:work_items', JSON.stringify([
      { id: 'w-story', profile_id: 'rush', lesson_id: null, kind: 'writing', mode: 'typed', title: 'The Day My Shoes Could Talk',
        prompt: 'One morning your sneakers start talking!', body: 'When I put on my shoes, the left one said, "Run to the park!" So we did.',
        planner: [], checklist: [{ item: 'I started each sentence with a capital letter.', checked: true }], skill: 'write.story',
        created_at: at(3), reviewed_at: null, sticker: null, parent_note: null, source_id: null },
      { id: 'w-log', profile_id: 'rush', lesson_id: null, kind: 'reading_log', mode: 'typed', title: 'Dog Man', prompt: null, body: 'Funny.',
        planner: { minutes: 20, stars: 5 }, checklist: [], created_at: at(5), reviewed_at: null, sticker: null, parent_note: null, source_id: null },
    ]))
  })
  await page.reload()
  // With no profile active the parent page is open (the lock guards it once a child is active).
  if (await page.getByLabel('Parent password').count()) {
    await page.getByLabel('Parent password').fill('test-parent-password')
    await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  }
  const card = page.getByTestId('review-item').filter({ hasText: 'The Day My Shoes Could Talk' })
  await card.waitFor()
  const picker = card.getByTestId('rating-picker')
  await picker.waitFor()
  assert.match(await picker.innerText(), /Write a story/)
  assert.equal(await page.getByTestId('review-item').filter({ hasText: 'Dog Man' }).getByTestId('rating-picker').count(), 0, 'a reading log has no skill to rate')
  await card.getByRole('button', { name: '🌟' }).click()
  await picker.getByRole('button', { name: /Got it/ }).click()
  await card.getByLabel('Note (optional)').fill('Great talking shoes!')
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shots}/rating-1-card.png` })
  await card.getByRole('button', { name: 'Mark reviewed' }).click()
  await page.getByText(/Reviewed \(1\)/).click()
  const rerate = page.getByTestId('re-rate')
  await rerate.getByText(/Rated Got it on Write a story/).waitFor()
  let progress = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:skill_progress:rush') || '{}'))
  assert.equal(progress['write.story']?.state, 'practicing', 'one Got it: practicing')
  assert.equal(progress['write.story']?.attempt_count, 4)
  await rerate.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shots}/rating-2-reviewed.png` })
  await rerate.getByRole('button', { name: /Getting there/ }).click()
  await rerate.getByText(/Rated Getting there/).waitFor()
  progress = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:skill_progress:rush') || '{}'))
  assert.equal(progress['write.story']?.attempt_count, 4, 'a change of mind does not count twice')
  const row = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:work_items')).find(r => r.id === 'w-story'))
  assert.equal(row.rating, 'getting_there'); assert.equal(row.sticker, '🌟'); assert.equal(row.parent_note, 'Great talking shoes!')
  await page.screenshot({ path: `${shots}/rating-3-changed.png` })
  assert.deepEqual(errors, [])
  console.log('PASS rating: rate with the review, shown on the reviewed item, change of mind stored without double counting')
} finally { await browser.close() }
