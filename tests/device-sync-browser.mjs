// With tests/profiles-serve.mjs, local-only saves stand in for another device.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  for (const shell of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort())
    if (shell) await page.addInitScript(() => {
      window.ReactNativeWebView = { postMessage() {} }
      window.__HS_SHELL__ = { version: 2 }
    })
    await page.goto(base + '/parent/family')
    await page.getByRole('button', { name: /^Rush/ }).click()
    await page.getByText('0 of 7 done').waitFor()
    await page.evaluate(async () => {
      const { chicagoDate } = await import('/src/lib/wallet.js')
      localStorage.setItem('fixture:plan:rush:' + chicagoDate(), '[10,10,10]')
      window.dispatchEvent(new Event('focus'))
    })
    await page.getByText('3 of 7 done').waitFor()
    await page.getByRole('link', { name: 'Start', exact: true }).click()
    await page.waitForURL('**/lesson/3')
    await page.getByRole('button', { name: 'Start', exact: true }).waitFor()
    await page.evaluate(() => {
      localStorage.setItem('fixture:touched', '[]')
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForTimeout(400)
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:touched')).some(name => ['rpc:daily_plan', 'rpc:daily_plan_with_review'].includes(name))), false)
    // The parent approves on another device. The returning child gets both
    // the approved plan and the updated, server-determined balance.
    await page.evaluate(async () => {
      const { chicagoDate } = await import('/src/lib/wallet.js')
      localStorage.setItem('fixture:plan:rush:' + chicagoDate(), '[10,10,10,10,0,0]')
    })
    await page.goto(base)
    await page.getByRole('button', { name: 'I did it' }).click()
    await page.getByText('Waiting for a parent').waitFor()
    assert.equal(await page.getByTestId('plan-progress').innerText(), '6 of 7 done')
    assert.equal(await page.getByTestId('wallet-balance').innerText(), '$0.00')
    await page.evaluate(async () => {
      const { chicagoDate } = await import('/src/lib/wallet.js')
      const key = 'fixture:plan:rush:' + chicagoDate()
      const steps = JSON.parse(localStorage.getItem(key))
      Object.assign(steps[6], { review_state: 'approved', completed: true, revision: 2, cents: 12 })
      localStorage.setItem(key, JSON.stringify(steps))
      localStorage.setItem('fixture:wallet_entries', JSON.stringify([{ profile_id: 'rush', kind: 'custom', cents: 12, created_at: new Date().toISOString() }]))
      window.dispatchEvent(new Event('focus'))
    })
    await page.getByText('7 of 7 done').waitFor()
    await page.getByTestId('wallet-balance').filter({ hasText: '$0.12' }).waitFor()
    await page.evaluate(() => localStorage.setItem('home-scholar:profile:family', 'zinc'))
    await page.goto(base)
    await page.getByText(/No courses yet/).waitFor()
    await page.evaluate(() => {
      localStorage.setItem('fixture:course_assignments', JSON.stringify([{ profile_id: 'zinc', course_id: 'math' }, { profile_id: 'rush', course_id: 'kids' }]))
      localStorage.setItem('fixture:user_progress', JSON.stringify([
        { user_id: 'family', profile_id: 'zinc', lesson_id: 'math-1', status: 'completed' },
        { user_id: 'family', profile_id: 'rush', lesson_id: 'math-2', status: 'completed' },
      ]))
      window.dispatchEvent(new Event('online'))
    })
    await page.getByText('1 / 3 complete').waitFor()
    assert.equal(await page.locator('.course-button').count(), 1)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(shell ? 'Simulated native bridge passed' : 'Browser passed')
  }
} finally {
  await browser.close()
}
