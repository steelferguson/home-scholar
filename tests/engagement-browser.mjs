// Offline browser check for the engagement layer (scripts/setup_engagement.sql,
// mirrored by tests/fixtures/engagement.js): streak and weekly quest on the kid
// plan, notes from Mom and Dad, the reading log from the plan's reading card
// and My books, the badge shelf, the streak pill on the path, the parent
// review queue showing a reading log, and the parent-run fluency check.
// Screenshots at phone and tablet sizes go to SCREENSHOT_DIR.
// Usage: node tests/profiles-serve.mjs & node tests/engagement-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191.
import { reviewReport } from './fixtures/plan-review.mjs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch()
const errors = []
const phone = { width: 390, height: 844 }, tablet = { width: 810, height: 1080 }
try {
  const context = await browser.newContext({ viewport: phone, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const both = async (name, { full = true } = {}) => {
    for (const [size, viewport] of [['phone', phone], ['tablet', tablet]]) {
      await page.setViewportSize(viewport); await page.waitForTimeout(200)
      await page.screenshot({ path: `${shots}/${name}-${size}.png`, fullPage: full })
    }
    await page.setViewportSize(phone)
  }
  const setup = async (engagement, receipts = [10, 10, 10]) => {
    await page.evaluate(async ({ engagement, receipts }) => {
      localStorage.clear()
      localStorage.setItem('fixture:engagement', engagement)
      localStorage.setItem('fixture:skill-courses', '1')
      localStorage.setItem('fixture:skills', 'sample')
      const { chicagoDate } = await import('/src/lib/wallet.js')
      localStorage.setItem('fixture:plan:rush:' + chicagoDate(), JSON.stringify(receipts))
    }, { engagement, receipts })
  }
  await page.goto(`${base}/parent/family`)
  await setup('sample')
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()

  // 1. The plan page: streak, folded quest, notes; Start still leads.
  await page.getByTestId('streak-bar').waitFor()
  const streak = Number(await page.getByTestId('streak-count').innerText())
  assert.ok(streak >= 1, `a sample streak, got ${streak}`)
  assert.doesNotMatch(await page.getByTestId('streak-message').innerText(), /lost|broke|missed/i)
  await page.getByTestId('quest-card').waitFor()
  assert.equal(await page.getByTestId('quest-plan_days').count(), 0, 'the quest starts folded')
  await page.getByTestId('review-notes').getByText('I love that you read to Biscuit!').waitFor()
  const start = await page.getByRole('link', { name: 'Start' }).boundingBox()
  assert.ok(start && start.y < phone.height, `Start shows on the first phone screen (y ${start?.y})`)
  await both('eng-plan')
  await page.setViewportSize(tablet)
  const startTablet = await page.getByRole('link', { name: 'Start' }).boundingBox()
  assert.ok(startTablet.y + startTablet.height < tablet.height, 'Start is on the first tablet screen')
  await page.setViewportSize(phone)

  // 2. The quest opened, with the badge shelf.
  await page.getByTestId('quest-card').getByRole('button').first().click()
  await page.getByTestId('quest-books').waitFor()
  const booksBefore = Number((await page.getByTestId('quest-books').innerText()).match(/(\d+)\/3/)[1])
  assert.equal(await page.getByTestId('badge-shelf').locator('li').count(), 3, 'three earlier badges')
  await page.getByTestId('quest-card').scrollIntoViewIfNeeded()
  await both('eng-quest-open')

  // 3. The reading card opens the log (any order, so it can be done now).
  await page.evaluate(() => localStorage.setItem('fixture:child_settings:rush', JSON.stringify({ any_order: true })))
  await page.reload()
  await page.getByRole('button', { name: 'Log my book' }).click()
  const sheet = page.getByTestId('reading-log-sheet')
  await sheet.waitFor()
  await sheet.getByRole('button', { name: 'Save my book' }).click()
  await sheet.getByText('Write the name of your book.').waitFor()
  await sheet.getByRole('button', { name: /Frog and Toad/ }).click()
  assert.equal(await sheet.getByLabel('What book did you read?').inputValue(), 'Frog and Toad Are Friends', 'one tap picks an earlier book')
  await sheet.getByLabel('What book did you read?').fill('The Wild Robot')
  await sheet.getByRole('button', { name: '5 minutes more' }).click()
  await sheet.getByRole('button', { name: '5 minutes more' }).click()
  assert.equal(await sheet.getByTestId('log-minutes').innerText(), '30\nminutes')
  await sheet.getByRole('button', { name: 'Save my book' }).click()
  await sheet.getByText('Tap the stars to say how much you liked it.').waitFor()
  await sheet.getByRole('radio', { name: '4 stars' }).click()
  await sheet.getByLabel(/One sentence about it/).fill('Roz the robot learns to talk to the animals.')
  await both('eng-reading-log', { full: false })
  const doneBefore = await page.getByTestId('plan-progress').innerText()
  await page.evaluate(() => localStorage.setItem('fixture:fail-plan-report', '1'))
  await sheet.getByRole('button', { name: 'Save my book' }).click()
  await sheet.waitFor({ state: 'detached' })
  await page.getByText('Couldn’t confirm your report. Try again.').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), doneBefore)
  await page.evaluate(() => localStorage.removeItem('fixture:fail-plan-report'))
  await page.getByRole('button', { name: 'Send again' }).click()
  await page.getByText('Waiting for a parent').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), doneBefore)
  await reviewReport(page)
  await page.getByText(doneBefore.replace(/^3/, '4')).waitFor()
  await page.getByTestId('quest-card').getByRole('button').first().click()
  assert.match(await page.getByTestId('quest-books').innerText(), new RegExp(`${Math.min(3, booksBefore + 1)}/3`), 'the log counts toward the quest')

  // 4. My books.
  await page.getByTestId('my-books-button').click()
  const books = page.getByTestId('my-books')
  await books.getByTestId('book-list').waitFor()
  assert.equal(await books.getByTestId('book-list').locator('li').count(), 4)
  assert.match(await books.getByTestId('book-list').locator('li').first().innerText(), /The Wild Robot[\s\S]*30 min/)
  await both('eng-my-books', { full: false })
  await books.getByRole('button', { name: 'Close' }).click()

  // 5. The path header shows the streak pill.
  await page.goto(`${base}/path`)
  await page.getByTestId('streak-chip').waitFor()
  assert.match(await page.getByTestId('streak-chip').getAttribute('aria-label'), /Streak: \d+ school day/)
  await page.screenshot({ path: `${shots}/eng-path-phone.png` })

  // 6. Quest complete: badge earned, a fourth medal.
  await page.evaluate(() => { localStorage.setItem('fixture:engagement', 'complete'); localStorage.removeItem('fixture:engagement_badges:rush') })
  await page.goto(`${base}/`)
  await page.getByText('Quest complete! Badge earned!').waitFor()
  await page.getByTestId('quest-card').getByRole('button').first().click()
  assert.equal(await page.getByTestId('badge-shelf').locator('li').count(), 4)
  await page.getByTestId('badge-shelf').scrollIntoViewIfNeeded()
  await both('eng-badges', { full: false })

  // 7. Parent: the reading log in the review queue, then a fluency check.
  await page.getByRole('link', { name: 'Parent', exact: true }).click()
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('heading', { name: 'Today', exact: true }).waitFor()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Review' }).click()
  const robot = page.getByTestId('review-item').filter({ hasText: 'The Wild Robot' })
  await robot.waitFor()
  assert.match(await robot.getByTestId('log-details').innerText(), /30 minutes/)
  assert.equal(await robot.getByTestId('log-details').locator('[aria-label="4 of 5 stars"]').count(), 1)
  assert.match(await robot.innerText(), /Roz the robot/)
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Check-ups' }).click()
  await page.getByRole('button', { name: 'Fluency check' }).click()
  const fluency = page.getByTestId('fluency-check')
  await fluency.getByLabel('Child').selectOption({ label: 'Rush' })
  await fluency.getByTestId('fluency-history').waitFor()
  assert.equal(await fluency.locator('tbody tr').count(), 4, 'sample checks')
  await fluency.getByLabel('Passage').selectOption({ label: '3. The Lion and the Mouse' })
  await fluency.scrollIntoViewIfNeeded()
  await both('eng-fluency-setup', { full: false })
  await fluency.getByRole('button', { name: 'Start a fluency check' }).click()
  const run = page.getByTestId('fluency-run')
  await run.waitFor()
  await page.clock.install()
  await run.getByRole('button', { name: 'Start the minute' }).click()
  for (const i of [4, 11, 19, 11]) await run.locator(`[data-word="${i}"]`).click()
  assert.equal(await run.getByTestId('fluency-misses').innerText(), '2 missed', 'a second tap undoes a miss')
  await page.clock.fastForward(20000)
  await both('eng-fluency-mid', { full: false })
  await page.clock.fastForward(41000)
  await run.getByText('Time! Tap the last word Rush read.').waitFor()
  await run.locator('[data-word="64"]').click()
  await run.getByTestId('fluency-result').waitFor()
  assert.equal(await run.getByTestId('fluency-wcpm').innerText(), '63', '65 words read, 2 missed, in 60 seconds')
  await both('eng-fluency-result', { full: false })
  await run.getByRole('button', { name: 'Save this check' }).click()
  await run.waitFor({ state: 'detached' })
  await fluency.locator('tbody tr').nth(4).waitFor()
  assert.match(await fluency.locator('tbody tr').first().innerText(), /The Lion and the Mouse\s+63\s+97%/)
  await fluency.getByTestId('fluency-history').scrollIntoViewIfNeeded()
  await both('eng-fluency-history', { full: false })

  // 8. Fail soft: no engagement SQL, no cards, no errors.
  await page.evaluate(() => localStorage.setItem('fixture:engagement', 'missing'))
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Family' }).click()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByTestId('plan-progress').waitFor()
  await page.getByTestId('review-notes').waitFor()
  assert.equal(await page.getByTestId('streak-bar').count(), 0)
  assert.equal(await page.getByTestId('quest-card').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS: streak and folded quest above the plan with Start on the first screen, notes from Mom and Dad, reading log from the plan card waits for approval and counts toward the quest, My books, path streak pill, quest complete badge, reading log in the review queue, fluency check timed, scored and saved, fail-soft without the SQL; no page errors')
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0]
  if (page) console.log('AT FAILURE:', page.url(), '| headings:', (await page.locator('h1, h2').allInnerTexts().catch(() => [])).join(' | '), '| alerts:', (await page.getByRole('alert').allInnerTexts().catch(() => [])).join(' | '), '| page errors:', errors.join(' || '))
  throw error
} finally { await browser.close() }
