// Run with tests/profiles-serve.mjs and the path to a package.json with Playwright.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { HOME_BASE } from '../src/components/family/shell/planTransfer.js'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch()
const scholar = process.env.BASE_URL || 'http://127.0.0.1:5191'
try {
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
  const share = popup.getByRole('button', { name: 'Share with Home Base' })
  await share.tap()
  await popup.getByLabel('Confirm your parent password').fill('test-parent-password')
  assert.deepEqual(await parent.evaluate(() => window.received), [])
  assert.equal(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await share.tap()
  await parent.waitForFunction(() => window.received.length > 0)
  assert.deepEqual(await parent.evaluate(() => window.received), [
    { type: 'home-scholar:linked', nonce, token: 'a'.repeat(64), name: 'Rush' },
  ])
  console.log('PASS: mobile popup runs exact-opener handshake, fresh password confirmation and one-child consent')

  const money = await context.newPage()
  await money.goto(scholar + '/parent/money')
  await money.getByRole('button', { name: 'Disconnect Home Base for Rush' }).tap()
  const password = money.getByLabel('Confirm your parent password')
  const remove = money.getByRole('button', { name: 'Remove Rush’s connection' })
  await password.fill('wrong-password')
  await remove.tap()
  await money.getByText(/Parent sign-in failed/).waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:revoked-home-base')), null)
  await password.fill('test-parent-password')
  await remove.tap()
  await money.getByText('Home Base access removed.').waitFor()
  assert.equal(await money.evaluate(() => localStorage.getItem('fixture:revoked-home-base')), 'rush')
  console.log('PASS: mobile Money confirms the parent password before removing one child’s connection')
} finally {
  await browser.close()
}
