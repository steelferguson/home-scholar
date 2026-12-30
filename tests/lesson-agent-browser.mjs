// Run against tests/profiles-serve.mjs with an optional path to Playwright's project.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort())
  await page.goto(base + '/parent/family')
  const card = page.getByRole('region', { name: 'Lesson API access' })
  const select = card.getByRole('combobox')
  const click = name => card.getByRole('button', { name, exact: true }).click()
  const password = card.getByLabel('Confirm your parent password')
  await select.selectOption('rush')
  await click('Create key')
  await password.fill('wrong')
  await click('Create key for Rush')
  await card.getByText(/Parent sign-in failed/).waitFor()
  assert.equal(await password.inputValue(), '')
  await password.fill('test-parent-password')
  await click('Create key for Rush')
  const key = card.getByLabel('Lesson API key')
  assert.equal(await key.inputValue(), 'hs_lessons_' + 'a'.repeat(64))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('hs_lessons_')), false)
  await select.selectOption('zinc')
  await card.getByText('No active key for Zinc.').waitFor()
  assert.equal(await key.count(), 0)
  await select.selectOption('rush')
  await click('Revoke key')
  await password.fill('test-parent-password')
  await click('Confirm revocation')
  await card.getByText('Access revoked for Rush.').waitFor()
  await page.evaluate(() => localStorage.setItem('fixture:account', 'stranger'))
  await page.reload()
  await page.getByRole('button', { name: /^Sam/ }).waitFor()
  assert.equal(await card.count(), 0)
  console.log('PASS: mobile lesson key issuance, reauthentication, child switching, revocation and family-only controls')
} finally {
  await browser.close()
}
