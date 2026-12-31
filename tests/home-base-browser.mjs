// Run with tests/profiles-serve.mjs and the path to a package.json with Playwright.
// The Home Base origin is intercepted locally. All profiles and plans are fixtures.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { HOME_BASE } from '../src/components/family/shell/planTransfer.js'
import { chicagoDate } from '../src/lib/engagement.js'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch()
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const today = chicagoDate()

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === HOME_BASE) return route.fulfill({ contentType: 'text/html', body: '<title>Test receiver</title>' })
    return url.origin === base ? route.continue() : route.abort()
  })
  const parent = await context.newPage()
  await parent.goto(HOME_BASE)
  await parent.evaluate(url => {
    window.received = []
    window.addEventListener('message', event => { if (event.data?.type === 'home-scholar:day') window.received.push(event.data) })
    window.scholar = window.open(url)
  }, base + '/parent?from=home-base')
  const popup = context.pages().find(page => page !== parent) || await parent.waitForEvent('popup')
  await popup.waitForURL(base + '/parent?from=home-base')
  await popup.evaluate(day => {
    localStorage.clear()
    localStorage.setItem('home-scholar:profile:family', 'rush')
    localStorage.setItem('home-scholar:child:family', 'rush')
    localStorage.setItem('fixture:report', 'live')
    localStorage.setItem('fixture:plan:rush:' + day, JSON.stringify([
      { school_day: day, slot: 1, kind: 'course_lesson', label: 'Reading', title: 'Fox', paid: false, completed: true, cents: 0 },
      { school_day: day, slot: 2, kind: 'offline', label: 'Math', title: 'Sums', review_state: 'pending', note: 'Private' },
      { school_day: day, slot: 3, kind: 'offline', label: 'Art', title: 'Paint', review_state: 'correction', note: 'Private' },
    ]))
  }, today)
  await popup.reload()
  await popup.getByLabel('Parent password').fill('test-parent-password')
  const send = popup.getByRole('button', { name: 'Send Rush’s plan' })
  assert.equal(await send.count(), 0)
  await popup.getByRole('button', { name: 'Unlock parent controls' }).tap()
  await send.waitFor()
  assert.equal(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(await parent.evaluate(() => window.received), [])
  await send.tap()
  await parent.waitForFunction(() => window.received.length > 0)
  assert.deepEqual(await parent.evaluate(() => window.received), [{
    type: 'home-scholar:day', day: today, name: 'Rush', steps: [
      { label: 'Reading', title: 'Fox', status: 'done' },
      { label: 'Math', title: 'Sums', status: 'todo', review: 'pending' },
      { label: 'Art', title: 'Paint', status: 'todo', review: 'correction' },
    ],
  }])
  assert.equal(popup.isClosed(), false)
  await Promise.all([
    popup.waitForEvent('close'),
    parent.evaluate(origin => window.scholar.postMessage('home-base:received', origin), base),
  ])
  console.log('Verified the parent gate, touch layout, explicit share and acknowledgement.')
} finally {
  await browser.close()
}
