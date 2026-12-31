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
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => {
      localStorage.setItem('fixture:touched', '[]')
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForTimeout(400)
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:touched')).includes('daily_plan')), false)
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
