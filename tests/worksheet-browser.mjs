// Run against tests/profiles-serve.mjs with an optional Playwright package.json.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const base = 'http://127.0.0.1:' + (process.env.PORT || 5191)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo', hasTouch: true })
  await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort())
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const setTime = async date => {
    await page.clock.setFixedTime(new Date(date))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  }
  const shot = async name => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/' + name + '.png' })
  }
  const button = name => page.getByRole('button', { name, exact: true })
  const parent = async () => {
    await page.getByRole('link', { name: 'Parent', exact: true }).click()
    await page.getByLabel('Parent password', { exact: true }).fill('test-parent-password')
    await button('Unlock parent controls').click()
    await page.getByRole('heading', { name: 'Today', exact: true }).waitFor()
  }
  await setTime('2027-01-16T05:59:50Z')
  await page.goto(base)
  await page.evaluate(() => {
    localStorage.setItem('home-scholar:profile:family', 'rush')
    localStorage.setItem('fixture:plan_template:rush', JSON.stringify(['Friday book', 'Math worksheet #23', 'Reading passage #1']
      .map((title, i) => ({ kind: 'offline', config: { title, iso_days: [5+i] }, paid: false }))))
  })
  await page.reload()
  const titles = page.locator('ol.plan-list h2')
  const check = async title => {
    await titles.filter({ hasText: title }).waitFor()
    assert.deepEqual(await titles.allInnerTexts(), [title])
  }
  await check('Friday book')
  await setTime('2027-01-16T06:00:01Z')
  await check('Math worksheet #23')
  await shot('worksheet-phone')
  await button('I did it').click()
  await page.getByText('Waiting for a parent').waitFor()
  await page.reload()
  await page.getByText('Waiting for a parent').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '0 of 1 done')
  await setTime('2027-01-17T06:00:01Z')
  await check('Reading passage #1')
  await page.setViewportSize({ width: 810, height: 1080 })
  await button('I did it').waitFor()
  assert.equal(await button('Log my book').count(), 0)
  await shot('worksheet-tablet')
  await parent()
  const panel = page.getByRole('region', { name: 'Offline work for Rush' })
  await panel.getByText('1 ready to review').waitFor()
  await panel.scrollIntoViewIfNeeded()
  await shot('worksheet-queue')
  for (const [name, text] of [['Math worksheet #23', 'Sheet 23'], ['Reading passage #1', 'The Pancake Surprise']]) {
    await panel.getByRole('link', { name: 'Open ' + name + ' to print' }).click()
    await page.locator('.print-page').first().waitFor()
    const sheets = page.locator('.print-sheets')
    assert.ok((await sheets.innerText()).includes(text))
    assert.match(await sheets.innerText(), /Answer key/)
    await page.goBack()
    await panel.getByText('1 ready to review').waitFor()
  }
  await button('Approve work').click()
  await panel.getByLabel('Parent password', { exact: true }).fill('test-parent-password')
  await button('Confirm completion').click()
  await panel.getByText('Math worksheet #23', { exact: true }).waitFor({ state: 'detached' })
  await panel.getByText('Reading passage #1', { exact: true }).waitFor()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Plan' }).click()
  await button('Edit Rush’s plan').click()
  await page.getByLabel(/^Number \(1/).fill('47')
  await button('Add worksheet').click()
  await button('Save Rush’s template').click()
  await page.getByText('Template saved. It starts tomorrow.').first().waitFor()
  await page.getByTestId('slot-Rush-4').getByRole('link', { name: 'Open Math worksheet #47 to print' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: Chicago midnight, independent days, report, reprint, approval and saved worksheet')
} finally { await browser.close() }
