// Offline browser check for the configurable daily plan (scripts/daily_plan_v2.sql,
// mirrored by tests/fixtures/daily-plan.js): the kid page mid-plan and complete,
// ticking an off-screen card, and the parent template editor (skip today,
// any order, add a slot, paid only for Math Facts). Screenshots at phone and
// tablet sizes go to SCREENSHOT_DIR.
// Usage: node tests/profiles-serve.mjs & node tests/plan-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191.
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
  const context = await browser.newContext({ viewport: tablet, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const both = async name => {
    for (const [size, viewport] of [['phone', phone], ['tablet', tablet]]) {
      await page.setViewportSize(viewport); await page.waitForTimeout(150)
      await page.screenshot({ path: `${shots}/${name}-${size}.png`, fullPage: true })
    }
    await page.setViewportSize(tablet)
  }
  const seed = receipts => page.evaluate(async receipts => {
    const { chicagoDate } = await import('/src/lib/wallet.js')
    localStorage.setItem('fixture:plan:rush:' + chicagoDate(), JSON.stringify(receipts))
  }, receipts)
  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => localStorage.clear()); await page.reload()
  await seed([10, 10, 10])
  await page.getByRole('button', { name: /^Rush/ }).click()

  // Mid-plan: three Math Facts sets done, one Start, the rest waiting.
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '3 of 7 done')
  assert.equal(await page.getByRole('link', { name: 'Start' }).count(), 1)
  assert.match(await page.getByRole('link', { name: 'Start' }).getAttribute('href'), /math-facts\/lesson\/3$/)
  assert.equal(await page.getByRole('button', { name: 'I did it' }).count(), 0, 'off-screen cards wait their turn')
  await both('plan-mid')

  // Parent: skip the fourth math set today, allow any order, add a card.
  const unlock = async () => {
    await page.getByLabel('Parent password').fill('test-parent-password')
    await page.getByRole('button', { name: 'Unlock parent controls' }).click()
    await page.getByRole('heading', { name: 'Today', exact: true }).waitFor()
  }
  await page.getByRole('link', { name: 'Parent', exact: true }).click(); await unlock()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Plan' }).click()
  await page.getByRole('heading', { name: 'Daily plans' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Edit Zinc’s plan' }).count(), 0, 'free-choice children have no plan')
  await page.getByRole('button', { name: 'Edit Rush’s plan' }).click()
  await page.getByTestId('slot-Rush-12').waitFor()
  const editor = page.locator('.plan-editor', { has: page.locator('legend', { hasText: 'Rush' }) })
  assert.equal(await editor.getByTestId('slot-Rush-6').getByLabel(/^Pays/).isDisabled(), true, 'only Math Facts slots can pay')
  assert.equal(await editor.getByTestId('slot-Rush-1').getByLabel(/^Pays/).isChecked(), false, 'the placement check is unpaid')
  assert.equal(await editor.getByTestId('slot-Rush-2').getByLabel(/^Pays/).isChecked(), true)
  await page.screenshot({ path: `${shots}/plan-parent-editor-top-tablet.png` })
  await editor.getByTestId('today-Rush-4').getByRole('button', { name: 'Skip today' }).click()
  await editor.getByTestId('today-Rush-4').getByRole('button', { name: 'Undo skip' }).waitFor()
  await editor.getByLabel('Let Rush do steps in any order').check()
  await editor.getByText('Steps can be done in any order.').waitFor()
  await editor.getByLabel('Kind of slot to add').selectOption('offline')
  await editor.getByRole('button', { name: 'Add slot' }).click()
  const added = editor.getByTestId('slot-Rush-13')
  await added.getByLabel('Card title').fill('Build a block tower')
  await added.getByLabel(/^Label shown/).fill('Hands-on')
  await editor.getByRole('button', { name: 'Move slot 13 up' }).click()
  await editor.getByRole('button', { name: 'Save Rush’s template' }).click()
  await editor.getByText('Template saved. It starts tomorrow.').waitFor()
  assert.match(await editor.getByTestId('slot-Rush-12').innerText(), /Hands-on/)
  await both('plan-parent-editor')
  await editor.getByRole('button', { name: 'Rebuild today from the template' }).click()
  await editor.getByText('Today’s unfinished steps were rebuilt from the template.').waitFor()
  assert.match(await editor.getByTestId('today-Rush-7').innerText(), /Build a block tower/)

  // Back to Rush: the skipped step does not count, any order opens the cards.
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Family' }).click()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '3 of 7 done')
  await page.getByText('Skipped today').waitFor()
  assert.equal(await page.getByRole('button', { name: 'I did it' }).count(), 2)
  assert.equal(await page.getByRole('button', { name: 'Log my book' }).count(), 1, 'the reading card opens the reading log (tests/engagement-browser.mjs)')
  await page.getByRole('button', { name: 'I did it' }).first().click()
  await page.getByText('4 of 7 done').waitFor()
  assert.match(await page.getByRole('link', { name: 'Start' }).getAttribute('href'), /spanish-kids-1\/lesson\/1$/, 'a card was ticked before the Spanish step: any order')
  await page.goto(`${base}/course/spanish-kids-1/lesson/1`)
  await page.getByRole('button', { name: /Let.s go/ }).waitFor()
  await page.goto(`${base}/course/harmony`)
  await page.waitForURL(`${base}/`)
  await both('plan-any-order')

  // Complete: every step done; extra practice lists the plan's courses.
  await page.evaluate(() => localStorage.removeItem('fixture:plan_template:rush'))
  await page.evaluate(() => localStorage.removeItem('fixture:child_settings:rush'))
  await page.evaluate(async () => {
    const { chicagoDate } = await import('/src/lib/wallet.js')
    localStorage.removeItem('fixture:plan:rush:' + chicagoDate())
  })
  await seed([10, 10, 10, 10, 0, 0, 0]); await page.reload()
  await page.getByRole('heading', { name: 'Daily plan complete!' }).waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '7 of 7 done')
  assert.deepEqual(await page.locator('.plan-practice-link').allInnerTexts(), ['Practice Math Facts', 'Practice Spanish Quest'])
  await both('plan-complete')
  await page.getByRole('link', { name: 'Practice Math Facts' }).click()
  await page.getByRole('heading', { name: 'Math Facts' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: data-driven plan mid-way and complete, skip today, any order, add and reorder a slot, rebuild today, paid only for Math Facts, extra practice from plan courses; no page errors')
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0]
  if (page) console.log('AT FAILURE:', page.url(), '| headings:', (await page.locator('h1, h2').allInnerTexts().catch(() => [])).join(' | '), '| alerts:', (await page.getByRole('alert').allInnerTexts().catch(() => [])).join(' | '), '| page errors:', errors.join(' || '))
  throw error
} finally { await browser.close() }
