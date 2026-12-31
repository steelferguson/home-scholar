// Run with tests/profiles-serve.mjs and a package.json with Playwright.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { HOME_BASE } from '../src/components/family/shell/planTransfer.js'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch()
const scholar = process.env.BASE_URL || 'http://127.0.0.1:5191'
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).origin === scholar ? route.continue() : route.abort())
  const page = await context.newPage()
  await page.goto(scholar + '/parent/money')
  const invite = page.getByRole('complementary', { name: 'Money tour invitation' })
  const launch = page.getByRole('button', { name: 'Take a tour' })
  await invite.waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0)

  const lessonForm = page.getByRole('group', { name: 'Zinc', exact: true })
  const draft = lessonForm.getByLabel('Reason', { exact: true })
  await draft.fill('Keep this draft')
  await launch.tap()
  const dialog = page.getByRole('dialog')
  const title = dialog.getByRole('heading', { level: 2 })
  const next = dialog.getByRole('button', { name: 'Next', exact: true })

  const steps = [
    ['School earnings', 'balance'],
    ['Set money or stars', 'award'],
    ['Correct the Scholar balance', 'adjust'],
    ['Approve wallet sharing', 'connect'],
    ['Record spending in Home Base', 'spending'],
  ]
  async function expectStep([name, anchor]) {
    await dialog.getByRole('heading', { name }).waitFor()
    assert.equal(await title.evaluate(el => el === document.activeElement), true, 'focus follows the tour step')
    const card = dialog.locator('.pd-money-tour-card')
    const ring = dialog.locator('.pd-money-tour-ring')
    const target = page.locator(`[data-money-tour="${anchor}"]`).first()
    await ring.waitFor({ state: 'attached' })
    const [cardRect, ringRect, targetRect] = await Promise.all([card.boundingBox(), ring.boundingBox(), target.boundingBox()])
    assert.ok(cardRect && ringRect && targetRect, 'the tip points to the existing control')
    assert.ok(cardRect.x >= 0 && cardRect.x + cardRect.width <= 390 && cardRect.y >= 0 && cardRect.y + cardRect.height <= 844, 'tip fits on a phone')
    assert.ok(ringRect.x <= targetRect.x && ringRect.x + ringRect.width >= targetRect.x + targetRect.width, 'outline contains the target')
    assert.ok(cardRect.y >= ringRect.y + ringRect.height || ringRect.y >= cardRect.y + cardRect.height, 'tip leaves the highlighted control visible')
    for (const button of await dialog.getByRole('button').all()) {
      assert.ok((await button.boundingBox()).height >= 44, 'tour controls are sized for touch')
    }
  }
  await expectStep(steps[0])
  await page.keyboard.press('Shift+Tab')
  assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true, 'focus stays inside')
  await next.tap()
  await expectStep(steps[1])
  await dialog.getByRole('button', { name: 'Back', exact: true }).tap()
  await expectStep(steps[0])
  for (const step of steps.slice(1)) {
    await next.tap()
    await expectStep(step)
  }
  await dialog.getByRole('button', { name: 'Done' }).tap()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await launch.evaluate(el => el === document.activeElement), true, 'focus returns to the launcher')
  assert.equal(await draft.inputValue(), 'Keep this draft')
  assert.equal(await page.evaluate(() => localStorage.getItem('fixture:wallet_entries')), null)
  assert.equal(await page.evaluate(() => localStorage.getItem('fixture:home-base-scope')), null)
  assert.equal(await page.evaluate(() => localStorage.getItem('fixture:wallet-rewards:zinc')), null)
  assert.deepEqual(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes('money-tour'))),
    [['home-scholar:money-tour:v1:family', 'seen']])

  await page.reload()
  await launch.waitFor()
  assert.equal(await invite.count(), 0, 'invitation stays dismissed on reload')
  await launch.tap()
  await expectStep(steps[0])
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await launch.evaluate(el => el === document.activeElement), true)
  await launch.tap()
  await dialog.getByRole('button', { name: 'Skip tour' }).tap()
  await dialog.waitFor({ state: 'hidden' })

  const skip = await context.newPage()
  await skip.goto(scholar + '/parent/money')
  await skip.evaluate(() => localStorage.clear())
  await skip.reload()
  await skip.getByRole('complementary', { name: 'Money tour invitation' }).getByRole('button', { name: 'Dismiss invitation' }).tap()
  assert.equal(await skip.getByRole('dialog').count(), 0)
  await skip.reload()
  await skip.getByRole('button', { name: 'Take a tour' }).waitFor()
  assert.equal(await skip.getByRole('complementary', { name: 'Money tour invitation' }).count(), 0)

  const links = await page.getByRole('link').all()
  const destinations = await Promise.all(links.map(link => link.getAttribute('href')))
  assert.ok(destinations.includes(HOME_BASE + '/app/money'))
  assert.ok(destinations.includes(HOME_BASE + '/app/school'))

  // Resize and enlarge text while a tour is open. The popup remains within the new viewport.
  await launch.tap()
  await next.tap()
  await page.setViewportSize({ width: 640, height: 360 })
  await page.addStyleTag({ content: 'html { font-size: 140%; }' })
  const tip = dialog.locator('.pd-money-tour-card')
  await page.waitForFunction(() => {
    const box = document.querySelector('.pd-money-tour-card').getBoundingClientRect()
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
  })
  await tip.getByRole('button', { name: 'Next', exact: true }).tap()
  await dialog.getByRole('heading', { name: 'Correct the Scholar balance' }).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })

  // A small browser window or page zoom may leave no room beside the anchor.
  // Keep the navigation visible and usable even when the explanation scrolls.
  await page.setViewportSize({ width: 390, height: 182 })
  await page.addStyleTag({ content: 'html { font-size: 170%; }' })
  await launch.focus()
  await page.keyboard.press('Enter')
  await dialog.getByRole('heading', { name: 'School earnings' }).waitFor()
  const instructions = dialog.getByRole('region', { name: 'Tour instructions' })
  await instructions.focus()
  await page.keyboard.press('End')
  await page.waitForFunction(() => document.querySelector('.pd-money-tour-copy').scrollTop > 0)
  for (const [index, [name]] of steps.entries()) {
    await dialog.getByRole('heading', { name }).waitFor()
    const geometry = await dialog.evaluate(el => {
      const rect = el.querySelector('.pd-money-tour-card').getBoundingClientRect()
      const ring = el.querySelector('.pd-money-tour-ring')
      const rim = ring.getBoundingClientRect()
      const separated = ring.hidden || rect.top >= rim.bottom || rect.bottom <= rim.top
      const controls = [...el.querySelectorAll('button')].map(button => {
        const box = button.getBoundingClientRect()
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return box.top >= rect.top && box.bottom <= rect.bottom && box.bottom <= innerHeight && button.contains(hit)
      })
      return { separated, controls }
    })
    assert.equal(geometry.separated, true, 'a tight viewport never covers a highlighted control')
    assert.ok(geometry.controls.every(Boolean), 'all tour buttons stay visible and tappable in a very short viewport')
    await dialog.getByRole('button', { name: index === steps.length - 1 ? 'Done' : 'Next', exact: true }).tap()
  }
  await dialog.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Lock parent controls' }).tap()
  await page.getByLabel('Parent password').waitFor()
  assert.equal(await launch.count(), 0, 'locked accounts never see the parent tour')
  console.log('PASS: Money tour on mobile and a short zoomed screen, live anchors, instructions and buttons, keyboard focus, no wallet writes')
} finally {
  await browser.close()
}
