// Run with tests/profiles-serve.mjs and the path to a package.json with Playwright.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { HOME_BASE } from '../src/components/family/shell/planTransfer.js'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch()
const scholar = process.env.BASE_URL || 'http://127.0.0.1:5191'
try {
  for (const enableReports of [true, false]) await exerciseLink(enableReports)
} finally {
  await browser.close()
}

async function exerciseLink(enableReports) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === HOME_BASE) return route.fulfill({ contentType: 'text/html', body: '<title>Test receiver</title>' })
    return url.origin === scholar ? route.continue() : route.abort()
  })
  const parent = await context.newPage()
  await parent.goto(HOME_BASE)
  const nonce = '33e320a2-08ae-4713-b95a-ea7b863f7787'
  const [popup] = await Promise.all([
    parent.waitForEvent('popup'),
    parent.evaluate(({ scholar, nonce }) => {
      window.received = []
      window.addEventListener('message', event => {
        if (event.origin !== scholar || event.source !== window.scholar) return
        if (event.data === 'home-scholar:ready') window.scholar.postMessage({ type: 'home-base:link', nonce }, scholar)
        if (event.data?.type === 'home-scholar:linked') window.received.push(event.data)
      })
      window.scholar = window.open(scholar + '/parent?from=home-base&connect=1')
    }, { scholar, nonce }),
  ])
  const choose = popup.getByRole('combobox', { name: 'Scholar student' })
  await choose.selectOption({ label: 'Rush' })
  await popup.getByRole('checkbox', { name: /Also share money and stars history/ }).check()
  const reports = popup.getByRole('checkbox', { name: /Let Buddy report/ })
  assert.equal(await reports.count(), 1)
  assert.equal(await reports.isChecked(), false)
  await reports.check()
  await choose.selectOption('')
  await choose.selectOption({ label: 'Rush' })
  assert.equal(await reports.isChecked(), false)
  if (enableReports) await reports.check()
  await popup.getByRole('checkbox', { name: /Also share money and stars history/ }).check()
  const suits = popup.getByRole('checkbox', { name: /Share earned Buddy suits/ })
  assert.equal(await suits.isChecked(), false)
  await suits.check()
  await popup.getByText(/Imported entries stay/).waitFor()
  const share = popup.getByRole('button', { name: 'Share with Home Base' })
  await share.tap()
  await popup.getByLabel('Confirm your parent password').fill('test-parent-password')
  assert.equal(await popup.evaluate(() => localStorage.getItem('fixture:home-base-scope')), null)
  assert.deepEqual(await parent.evaluate(() => window.received), [])
  assert.equal(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await share.tap()
  await parent.waitForFunction(() => window.received.length > 0)
  assert.equal(await popup.evaluate(() => localStorage.getItem('fixture:home-base-scope')), 'history')
  assert.deepEqual(await parent.evaluate(() => window.received), [
    { type: 'home-scholar:linked', nonce, token: 'a'.repeat(64), name: 'Rush' },
  ])
  assert.deepEqual(await popup.evaluate(() => JSON.parse(localStorage.getItem('fixture:buddy-consent'))), { p_profile_id: 'rush', p_history: true, ...(enableReports ? { p_suits: true } : {}) })
  console.log('PASS: mobile popup runs exact-opener handshake, fresh password confirmation and one-child consent')

  if (enableReports) {
    await context.close()
    return
  }
  const money = await context.newPage()
  await money.goto(scholar + '/parent/money')
  const rush = money.getByRole('group', { name: 'Rush', exact: true })
  const sharing = rush.getByRole('button', { name: /Buddy suit sharing for Rush/ })
  const panel = rush.getByRole('region', { name: 'Buddy connections for Rush' })
  await sharing.tap()
  await panel.getByText('Suit sharing is off').waitFor()
  await panel.getByText('Turn on suit sharing').tap()
  const confirmation = panel.getByLabel('Parent password for suit sharing')
  await confirmation.fill('wrong-password')
  await panel.getByText('Confirm sharing on').tap()
  await panel.getByText(/Parent sign-in failed/).waitFor()
  assert.equal(await confirmation.inputValue(), '')
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:sharing')), null)
  await confirmation.fill('test-parent-password')
  await panel.getByText('Confirm sharing on').tap()
  await panel.getByText('Suit sharing is on').waitFor()
  await money.reload()
  await sharing.tap()
  await panel.getByText('Suit sharing is on').waitFor()
  await panel.getByText('Refresh connections').tap()
  await panel.getByText('Suit sharing is on').waitFor()
  if (process.env.SCREENSHOT_DIR) {
    for (const width of [810, 390]) {
      await money.setViewportSize({ width, height: width === 810 ? 1080 : 844 })
      assert.ok(await money.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await panel.screenshot({ path: process.env.SCREENSHOT_DIR + '/share-' + width + '.png' })
    }
  }
  await panel.getByText('Turn off suit sharing').tap()
  await confirmation.fill('test-parent-password')
  await panel.getByText('Confirm sharing off').tap()
  await panel.getByText('Suit sharing is off').waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:revoked-home-base')), null)
  console.log('PASS: parent changes only suit sharing, with password checks, refresh and reload')
  await money.getByRole('button', { name: 'Disconnect Home Base for Rush' }).tap()
  const password = rush.getByLabel('Confirm your parent password')
  const remove = money.getByRole('button', { name: 'Remove Rush’s connection' })
  await password.fill('wrong-password')
  await remove.tap()
  await money.getByText(/Parent sign-in failed/).waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:revoked-home-base')), null)
  await password.fill('test-parent-password')
  await remove.tap()
  await money.getByText('Home Base access removed.').waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:revoked-home-base')), 'rush')
  assert.deepEqual(await popup.evaluate(() => JSON.parse(localStorage.getItem('fixture:buddy-consent'))), { p_profile_id: 'rush', p_history: true, ...(enableReports ? { p_suits: true } : {}) })
  console.log('PASS: mobile Money confirms the parent password before removing one child’s connection')

  await rush.getByRole('button', { name: 'Assign money or stars' }).tap()
  await rush.getByLabel('Today’s activity').selectOption({ label: '1. Math Facts' })
  await rush.getByLabel('Money in dollars').fill('2.50')
  await rush.getByLabel('Home Base stars').fill('4')
  const rewardPassword = rush.getByLabel('Confirm your parent password')
  await rewardPassword.fill('wrong-password')
  await rush.getByRole('button', { name: 'Save reward' }).tap()
  await rush.getByText(/Parent sign-in failed/).waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:wallet-rewards:rush')), null)
  await rewardPassword.fill('test-parent-password')
  await rush.getByRole('button', { name: 'Save reward' }).tap()
  await rush.getByText('Reward saved.').waitFor()
  const step = (await money.evaluate(() => JSON.parse(localStorage.getItem('fixture:wallet-rewards:rush')))).steps[0]
  assert.equal(step.cents, 250)
  assert.equal(step.stars, 4)
  await rush.getByLabel('Reward for').selectOption({ label: 'A specific lesson' })
  await rush.getByLabel('Course', { exact: true }).selectOption({ label: 'Math Facts' })
  await rush.getByLabel('Lesson', { exact: true }).selectOption({ label: '1. Addition' })
  await rush.getByLabel('Home Base stars').fill('3')
  await rewardPassword.fill('test-parent-password')
  await rush.getByRole('button', { name: 'Save reward' }).tap()
  await rush.getByText('Reward saved.').waitFor()
  const assigned = (await money.evaluate(() => JSON.parse(localStorage.getItem('fixture:wallet-rewards:rush')))).lessons[0]
  assert.equal(assigned.id, 'math-1')
  assert.equal(assigned.cents, null)
  assert.equal(assigned.stars, 3)
  await rush.getByLabel('Change (cents, minus to take away)').fill('100')
  await rush.getByLabel('Reason', { exact: true }).fill('Saved birthday money')
  await rush.getByLabel('Parent password for adjustment').fill('test-parent-password')
  await rush.getByRole('button', { name: 'Adjust Rush’s balance' }).tap()
  await rush.getByText('Saved birthday money').waitFor()
  assert.equal(await money.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(await popup.evaluate(() => JSON.parse(localStorage.getItem('fixture:buddy-consent'))), { p_profile_id: 'rush', p_history: true, ...(enableReports ? { p_suits: true } : {}) })
  console.log('PASS: mobile Money can configure money and stars and record a password-confirmed adjustment')
  await context.close()
}
