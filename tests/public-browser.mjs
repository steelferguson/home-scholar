// Offline browser check for a public (non-family) account at iPad size: no
// money, wallet, plan, printables, reports, check-ups or review queue anywhere;
// the child lands on the course dashboard with only the free courses; a Math
// Facts set earns 10 coins, a repeat 5, and a Spanish Quest round only its own
// game coins. Then the mirror for the family account: Rush on the plan page,
// Zinc's wallet card and cents. The fixture mirrors setup_public_access.sql and
// the public branch of finish_free_choice() (tests/profile-backend.js).
// Usage: node tests/profiles-serve.mjs & node tests/public-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191; screenshots go to SCREENSHOT_DIR.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
const errors = []
// "money" alone is not here: the math path names curriculum units like "Time and money".
const FAMILY_WORDS = /\$|¢|wallet|allowance|My money|Printables|daily plan|Today’s plan|check-up|review queue|report/i
try {
  const context = await browser.newContext({ viewport: { width: 810, height: 1080 }, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const body = () => page.locator('body').innerText()
  const noFamilyWords = async where => {
    const text = await body()
    assert.doesNotMatch(text, FAMILY_WORDS, `${where} shows a family feature:\n${text}`)
  }
  const signIn = async account => {
    await page.goto(`${base}/parent`)
    await page.evaluate(account => {
      localStorage.clear()
      if (account === 'stranger') {
        localStorage.setItem('fixture:account', 'stranger')
        // An account from the open web sign-up: an old wallet row and a family course ticked.
        localStorage.setItem('fixture:wallet_entries', JSON.stringify([{ id: 'old', user_id: 'stranger', profile_id: 'sam', cents: 25, kind: 'practice', created_at: new Date().toISOString() }]))
        localStorage.setItem('fixture:course_assignments', JSON.stringify([{ profile_id: 'sam', course_id: 'kids' }, { profile_id: 'sam', course_id: 'math' }, { profile_id: 'sam', course_id: 'harmony' }]))
      } else localStorage.setItem('fixture:course_assignments', JSON.stringify([{ profile_id: 'zinc', course_id: 'kids' }, { profile_id: 'zinc', course_id: 'math' }]))
    }, account)
    await page.reload()
    await page.getByRole('heading', { name: 'Family profiles' }).or(page.getByRole('heading', { name: 'Your courses' })).first().waitFor()
    await page.evaluate(() => localStorage.removeItem('fixture:touched')); await page.reload()
  }
  const openChild = async name => {
    await page.goto(`${base}/parent`)
    await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  }
  const finishMathFactsSet = async ({ fromIntro = true } = {}) => {
    const answer = page.getByTestId('answer')
    if (fromIntro) await page.getByRole('button', { name: 'Start', exact: true }).click()
    for (let i = 0; i < 25; i++) {
      if (await page.getByRole('heading', { name: 'Set complete!' }).count()) break
      await page.getByRole('button', { name: 'Check answer' }).waitFor()
      const [a, op, b] = await answer.locator('xpath=..').locator('span').allInnerTexts()
      const value = op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)
      for (const ch of String(value)) await page.getByRole('button', { name: ch, exact: true }).click()
      await page.getByRole('button', { name: 'Check answer' }).click()
      await page.getByText('Yes!').or(page.getByRole('heading', { name: 'Set complete!' })).first().waitFor(); await page.waitForTimeout(550)
    }
    await page.getByRole('heading', { name: 'Set complete!' }).waitFor()
  }
  const coins = async () => { await page.getByTestId('coin-count').waitFor(); await page.waitForTimeout(300); return page.getByTestId('coin-count').innerText() }

  // Public account: the parent page has none of the family features.
  await signIn('stranger')
  await page.goto(`${base}/parent`)
  await page.getByRole('heading', { name: 'Family profiles' }).waitFor()
  await page.waitForTimeout(500)
  await noFamilyWords('public parent page')
  for (const heading of ['Money', 'Daily plans']) assert.equal(await page.getByRole('heading', { name: heading }).count(), 0, `no ${heading} section`)
  await page.screenshot({ path: `${shots}/home-scholar-public-parent.png`, fullPage: true })

  // The child lands on the dashboard (not a plan), sees only free courses and coins.
  await openChild('Sam')
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.getByRole('link', { name: /Math Facts/ }).waitFor()
  assert.deepEqual(await page.locator('.course-button h2').allTextContents(), ['Spanish Quest', 'Math Facts'])
  assert.equal(await coins(), '0 🪙')
  assert.equal(await page.getByTestId('plan-progress').count(), 0)
  assert.equal(await page.getByRole('link', { name: /My path/ }).count(), 0, 'the path is a family feature')
  await noFamilyWords('public child dashboard')
  await page.screenshot({ path: `${shots}/home-scholar-public-dashboard.png`, fullPage: true })

  // Typed URLs: printables stays behind the parent lock; the path and a family course show nothing family.
  await page.goto(`${base}/parent/print`)
  await page.getByRole('heading', { name: 'Parent access' }).waitFor()
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('heading', { name: 'Family profiles' }).waitFor()
  await page.waitForTimeout(300)
  await noFamilyWords('/parent/print for a public parent')
  await page.getByRole('button', { name: /^Sam/ }).click()
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.goto(`${base}/path`)
  await page.waitForURL(`${base}/`)
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.waitForTimeout(500)
  assert.doesNotMatch(await body(), /Time and money|Earning money|My path/, 'no second grade path units for a public child')
  await noFamilyWords('public child after /path')
  await page.goto(`${base}/course/harmony`)
  await page.waitForTimeout(800)
  assert.doesNotMatch(await body(), /Harmony/, 'a family course stays hidden by row security')

  // Math Facts: +10 coins for a first finish, +5 for a repeat, no money.
  await page.goto(`${base}/course/math-facts/lesson/1`)
  await finishMathFactsSet()
  await page.getByTestId('earned').waitFor()
  assert.equal(await page.getByTestId('earned').innerText(), '+10 coins 🪙')
  await noFamilyWords('public Math Facts results')
  await page.screenshot({ path: `${shots}/home-scholar-public-math-earned.png` })
  await page.getByRole('button', { name: 'Play again' }).click()
  await finishMathFactsSet({ fromIntro: false })
  await page.getByTestId('earned').waitFor()
  assert.equal(await page.getByTestId('earned').innerText(), '+5 coins 🪙')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.goto(`${base}/`)
  assert.equal(await coins(), '15 🪙')

  // Spanish Quest: the round banks its own coins (5 per first-try answer), with no second award.
  await page.goto(`${base}/course/spanish-kids-1/lesson/1`)
  await page.getByRole('button', { name: /Let.s go/ }).click()
  for (const emoji of ['🐱', '🐶']) {
    await page.getByRole('button', { name: emoji }).first().waitFor()
    await page.getByRole('button', { name: emoji }).first().click()
    await page.waitForTimeout(1300)
  }
  await page.getByText('2 / 2 first try').waitFor()
  await page.getByText('+10 🪙').waitFor()
  await page.getByRole('button', { name: 'All done for today' }).and(page.locator(':enabled')).waitFor()
  assert.equal(await page.getByTestId('earned').count(), 0, 'no second coin award for the round')
  await noFamilyWords('public Spanish Quest results')
  await page.goto(`${base}/`)
  assert.equal(await coins(), '25 🪙')
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:user_progress') || '[]').filter(r => r.status === 'completed').map(r => r.lesson_id).sort())
  assert.deepEqual(progress, ['kids-1', 'math-1'], 'finishes are recorded as progress')

  // The public parent can play a set too: nothing is paid and nothing breaks.
  await page.goto(`${base}/parent`)
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('button', { name: /^Parent/ }).click()
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.goto(`${base}/course/math-facts/lesson/1`)
  await finishMathFactsSet()
  await page.getByRole('button', { name: 'Done' }).and(page.locator(':enabled')).waitFor()
  assert.equal(await page.getByTestId('earned').count(), 0, 'a parent earns nothing')
  assert.equal(await page.getByRole('alert').count(), 0, `a parent's set saves: ${await body()}`)
  assert.deepEqual(errors, [])

  // Nothing on a public screen loaded the wallet or a plan.
  const touched = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:touched') || '[]'))
  for (const name of ['wallet_entries', 'rpc:wallet_summary', 'rpc:award_wallet', 'rpc:daily_plan', 'rpc:plan_template'])
    assert.ok(!touched.includes(name), `public account loaded ${name}: ${touched.join(', ')}`)
  assert.ok(touched.includes('rpc:finish_free_choice') && touched.includes('player_state'), `finish and coins went through: ${touched.join(', ')}`)

  // Family mirror: nothing changed.
  await signIn('family')
  await page.goto(`${base}/parent`)
  await page.getByRole('heading', { name: 'Money' }).waitFor()
  await page.getByRole('link', { name: /^Printables/ }).waitFor()
  await openChild('Rush')
  await page.getByTestId('plan-progress').waitFor()
  await page.getByRole('heading', { name: 'My money' }).waitFor()
  await page.goto(`${base}/`)
  await page.getByLabel('Switch kid').selectOption('zinc')
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.getByRole('heading', { name: 'My money' }).waitFor()
  assert.equal(await page.getByTestId('coin-count').count(), 0)
  await page.getByRole('link', { name: /My path/ }).waitFor()
  await page.goto(`${base}/course/math-facts/lesson/1`)
  await finishMathFactsSet()
  await page.getByTestId('earned').waitFor()
  assert.equal(await page.getByTestId('earned').innerText(), '+10¢ 💵')
  const familyTouched = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:touched') || '[]'))
  assert.ok(familyTouched.includes('rpc:wallet_summary') && familyTouched.includes('rpc:daily_plan'), 'the family still loads its wallet and plan')

  assert.deepEqual(errors, [])
  console.log('PASS: public account sees no money, wallet, plan, printables, reports, check-ups or review queue; child lands on free courses; Math Facts +10 then +5 coins; Spanish Quest only its own round coins; a public parent set saves unpaid; no wallet or plan loads; family unchanged (Rush plan, Zinc cents); no page errors')
} finally { await browser.close() }
