// Offline browser check for a public (non-family) account at iPad size: no
// money, wallet, plan, printables, reports, check-ups or review queue anywhere;
// the child lands on the course dashboard with only the free courses; a Math
// Facts set earns 10 coins, a repeat 5, and a Spanish Quest round only its own
// game coins. A brand-new public account adds a child by nickname with the free
// courses ticked, the sign-in view sends one neutral "Forgot password?" link, and the sign-up view shows the privacy line. Delete account needs the password (the account email for a Google sign-up) and ends on sign-in. The parent page is main's shell with only Family, Account and Support for a public account; every family section's URL typed directly lands on Family. The unlocked parent page (Support for a public account, the Guide for the family; never the locked Parent access screen or a child screen) links Privacy and Help, and both static pages load. Then the mirror for the family account (no delete): Rush on the plan page,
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
      } else if (account === 'newcomer') localStorage.setItem('fixture:account', 'newcomer')
      else localStorage.setItem('fixture:course_assignments', JSON.stringify([{ profile_id: 'zinc', course_id: 'kids' }, { profile_id: 'zinc', course_id: 'math' }]))
    }, account)
    await page.reload()
    await page.getByRole('heading', { name: 'Family profiles' }).or(page.getByRole('heading', { name: 'Your courses' })).or(page.getByRole('heading', { level: 1, name: 'Today', exact: true })).first().waitFor()
    await page.evaluate(() => localStorage.removeItem('fixture:touched')); await page.reload()
  }
  const openChild = async name => {
    await page.goto(`${base}/parent/family`)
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
  await page.waitForURL(`${base}/parent/family`)
  await page.getByRole('heading', { name: 'Family profiles' }).waitFor()
  await page.waitForTimeout(500)
  await noFamilyWords('public parent page')
  for (const heading of ['Money', 'Daily plans']) assert.equal(await page.getByRole('heading', { name: heading }).count(), 0, `no ${heading} section`)
  const sections = page.getByRole('navigation', { name: 'Parent sections' })
  assert.deepEqual(await sections.getByRole('link').allInnerTexts(), ['Family', 'Account', 'Support'], 'only the public sections')
  assert.equal(await sections.getByRole('button', { name: 'More' }).count(), 0, 'nothing under More')
  const helpLinks = () => Promise.all(['Privacy', 'Help'].map(name => page.getByRole('link', { name, exact: true }).count()))
  assert.deepEqual(await helpLinks(), [0, 0], 'the links sit in Support, not Family')
  // Every family section, and anything else under /parent, typed directly lands on Family.
  for (const path of ['/parent', '/parent/week', '/parent/review', '/parent/progress', '/parent/plan', '/parent/reports', '/parent/checkups', '/parent/money', '/parent/print', '/parent/guide', '/parent/today', '/parent/nope']) {
    await page.goto(`${base}${path}`)
    await page.getByRole('heading', { name: 'Family profiles' }).or(page.getByRole('heading', { name: 'Parent access' })).first().waitFor()
    if (await page.getByRole('heading', { name: 'Parent access' }).count()) {
      await page.getByLabel('Parent password').fill('test-parent-password')
      await page.getByRole('button', { name: 'Unlock parent controls' }).click()
    }
    await page.waitForURL(`${base}/parent/family`)
    await page.getByRole('heading', { name: 'Family profiles' }).waitFor()
    await page.waitForTimeout(300)
    await noFamilyWords(`${path} for a public parent`)
  }
  for (const [nav, heading] of [['Account', 'Your account'], ['Support', 'Privacy and help']]) {
    await sections.getByRole('link', { name: nav, exact: true }).click()
    await page.getByRole('heading', { level: 1, name: heading }).waitFor()
    await page.getByRole('button', { name: 'Delete account' }).or(page.getByRole('link', { name: 'Privacy', exact: true })).first().waitFor()
    await noFamilyWords(`public ${nav} section`)
  }
  assert.deepEqual(await helpLinks(), [1, 1], 'Support links Privacy and Help')
  assert.equal(await page.getByRole('link', { name: 'Privacy', exact: true }).getAttribute('href'), '/privacy.html')
  assert.equal(await page.getByRole('link', { name: 'Help', exact: true }).getAttribute('href'), '/support.html')
  await page.screenshot({ path: `${shots}/home-scholar-public-parent.png`, fullPage: true })

  // The child lands on the dashboard (not a plan), sees only free courses and coins.
  await openChild('Sam')
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.getByRole('link', { name: /Math Facts/ }).waitFor()
  assert.deepEqual(await page.locator('.course-button h2').allTextContents(), ['Spanish Quest', 'Math Facts'])
  assert.equal(await coins(), '0 💎')
  assert.equal(await page.getByTestId('plan-progress').count(), 0)
  assert.equal(await page.getByRole('link', { name: /My path/ }).count(), 0, 'the path is a family feature')
  await noFamilyWords('public child dashboard')
  assert.deepEqual(await helpLinks(), [0, 0], 'a child screen has no Privacy or Help link')
  await page.screenshot({ path: `${shots}/home-scholar-public-dashboard.png`, fullPage: true })

  // Typed URLs: printables stays behind the parent lock; the path and a family course show nothing family.
  await page.goto(`${base}/parent/print`)
  await page.getByRole('heading', { name: 'Parent access' }).waitFor()
  assert.deepEqual(await helpLinks(), [0, 0], 'the locked Parent access screen has no Privacy or Help link')
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.waitForURL(`${base}/parent/family`)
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
  assert.equal(await page.getByTestId('earned').innerText(), '+10 gems 💎')
  await noFamilyWords('public Math Facts results')
  await page.screenshot({ path: `${shots}/home-scholar-public-math-earned.png` })
  await page.getByRole('button', { name: 'Play again' }).click()
  // The repeat's coins are saved but the response is lost: the retry must not add them again (15 below, not 20).
  await page.evaluate(() => localStorage.setItem('fixture:lose-award', '1'))
  await finishMathFactsSet({ fromIntro: false })
  await page.getByRole('button', { name: 'Retry save' }).click()
  await page.getByTestId('earned').waitFor()
  assert.equal(await page.getByTestId('earned').innerText(), '+5 gems 💎')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.goto(`${base}/`)
  assert.equal(await coins(), '15 💎')

  // Spanish Quest: the round banks its own coins (5 per first-try answer), with no second award.
  // The coins are saved but the response is lost: "Retry save" sends only the coins again and shows the true balance.
  await page.goto(`${base}/course/spanish-kids-1/lesson/1`)
  await page.evaluate(() => localStorage.setItem('fixture:lose-award', '1'))
  await page.getByRole('button', { name: /Let.s go/ }).click()
  for (const emoji of ['🐱', '🐶']) {
    await page.getByRole('button', { name: emoji }).first().waitFor()
    await page.getByRole('button', { name: emoji }).first().click()
    await page.waitForTimeout(1300)
  }
  await page.getByText('2 / 2 first try').waitFor()
  await page.getByRole('button', { name: 'Retry save' }).click()
  await page.getByText('+10 💎').waitFor()
  await page.getByText('💎 25', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Retry save' }).count(), 0)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:quiz_results')).length), 1, 'the retry does not save the result twice')
  await page.getByRole('button', { name: 'All done for today' }).and(page.locator(':enabled')).waitFor()
  assert.equal(await page.getByTestId('earned').count(), 0, 'no second coin award for the round')
  await noFamilyWords('public Spanish Quest results')
  await page.goto(`${base}/`)
  assert.equal(await coins(), '25 💎')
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
  for (const name of ['wallet_entries', 'rpc:wallet_summary', 'rpc:award_wallet', 'rpc:daily_plan', 'rpc:plan_template',
    'rpc:daily_plan_with_review', 'rpc:offline_review_queue', 'rpc:review_offline_step', 'rpc:report_offline_step', 'work_items',
    'rpc:child_word_taps', 'rpc:child_settings_get', 'rpc:child_week_report', 'rpc:child_records', 'rpc:child_screen_time_today',
    'rpc:checkpoint_runs_for', 'rpc:fluency_checks_for', 'rpc:child_engagement'])
    assert.ok(!touched.includes(name), `public account loaded ${name}: ${touched.join(', ')}`)
  assert.ok(touched.includes('rpc:finish_free_choice') && touched.includes('player_state'), `finish and coins went through: ${touched.join(', ')}`)

  // A brand-new public family: "Who is learning?" comes first, the five free courses ticked.
  const FREE_TITLES = ['Spanish Quest', 'Math Facts', 'Times Tables', 'Easy Math', 'Easy Spanish']
  const card = page.getByRole('form', { name: 'Who is learning?' })
  const cardIsFirst = () => page.evaluate(() => {
    const card = document.querySelector('[aria-labelledby="who-is-learning-heading"]')
    const intro = [...document.querySelectorAll('p')].find(p => p.textContent.startsWith('Choose who will use this device'))
    return Boolean(card.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  const expectFreshCard = async () => {
    await card.waitFor()
    assert.equal(await card.getByLabel('Nickname').inputValue(), '')
    const boxes = card.getByRole('checkbox')
    await boxes.nth(4).waitFor()
    assert.deepEqual(await card.locator('label:has(input[type=checkbox])').allInnerTexts(), FREE_TITLES)
    for (let i = 0; i < 5; i++) assert.ok(await boxes.nth(i).isChecked(), `${FREE_TITLES[i]} is ticked`)
    await card.getByRole('button', { name: 'Add', exact: true }).waitFor()
    const labels = await page.locator('label').allInnerTexts()
    assert.ok(!labels.some(label => /\bname\b/i.test(label)), `no field is labelled name: ${labels.join(', ')}`)
  }
  await signIn('newcomer')
  // A failed course list says so and offers a retry; Add stays off until the list loads.
  await page.evaluate(() => localStorage.setItem('fixture:fail-courses', '1'))
  await page.goto(`${base}/parent`)
  await card.getByRole('alert').filter({ hasText: /^We couldn’t load the courses\./ }).waitFor()
  assert.equal(await card.getByRole('checkbox').count(), 0)
  assert.ok(await card.getByRole('button', { name: 'Add', exact: true }).isDisabled(), 'no child without courses because the list failed')
  await page.screenshot({ path: `${shots}/home-scholar-public-courses-failed.png`, fullPage: true })
  await page.evaluate(() => localStorage.removeItem('fixture:fail-courses'))
  await card.getByRole('button', { name: 'Try again' }).click()
  await expectFreshCard()
  assert.equal(await card.getByRole('alert').count(), 0)
  await page.goto(`${base}/parent`)
  await expectFreshCard()
  assert.ok(await cardIsFirst(), 'with no children the card comes first')
  await noFamilyWords('new public parent page')
  await page.screenshot({ path: `${shots}/home-scholar-public-who-is-learning.png`, fullPage: true })
  await card.getByLabel('Nickname').fill('Ava')
  // A double tap adds one child: two clicks in one task, before React re-renders.
  await card.getByRole('button', { name: 'Add', exact: true }).evaluate(button => { button.click(); button.click() })
  await page.getByRole('button', { name: /^Ava/ }).waitFor()
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:profiles')).filter(p => p.name === 'Ava').length), 1, 'a double click adds one child')
  assert.equal(await page.getByRole('alert').count(), 0)
  await expectFreshCard()
  assert.equal(await cardIsFirst(), false, 'with a child, the card moves below the profiles')
  // Each child's courses can be changed later from the same list.
  const avaCourses = page.getByRole('group', { name: 'Ava' })
  for (const title of FREE_TITLES) assert.ok(await avaCourses.getByLabel(title).isChecked(), `Ava has ${title}`)
  await page.getByRole('button', { name: /^Ava/ }).click()
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.locator('.course-button h2').nth(4).waitFor()
  assert.deepEqual((await page.locator('.course-button h2').allTextContents()).sort(), [...FREE_TITLES].sort())
  await page.goto(`${base}/parent`)
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await expectFreshCard()
  await card.getByLabel('Nickname').fill('Leo')
  await card.getByLabel('Easy Spanish').uncheck()
  await card.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: /^Leo/ }).waitFor()
  const leoCourses = page.getByRole('group', { name: 'Leo' })
  assert.equal(await leoCourses.getByLabel('Easy Spanish').isChecked(), false)
  await leoCourses.getByLabel('Math Facts').click()
  await leoCourses.locator('label:has-text("Math Facts") input:not(:checked)').waitFor()
  await page.screenshot({ path: `${shots}/home-scholar-public-two-children.png`, fullPage: true })
  const leoIds = await page.evaluate(() => { const leo = JSON.parse(localStorage.getItem('fixture:profiles')).find(p => p.name === 'Leo').id
    return JSON.parse(localStorage.getItem('fixture:course_assignments')).filter(r => r.profile_id === leo).map(r => r.course_id).sort() })
  assert.deepEqual(leoIds, ['easy-math', 'kids', 'times-tables'])
  await page.reload()
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  const leoAfterReload = page.getByRole('group', { name: 'Leo' })
  await leoAfterReload.getByLabel('Spanish Quest').waitFor()
  assert.deepEqual(await Promise.all(FREE_TITLES.map(title => leoAfterReload.getByLabel(title).isChecked())), [true, false, true, true, false], "Leo's ticks persist after a reload")
  // Sign-up shows the privacy line; sign-in does not.
  await page.getByRole('banner').getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  assert.equal(await page.getByText('By creating an account').count(), 0)
  // Forgot password? on the sign-in view: the same setup link as the parent page, one neutral reply.
  const resetEmails = () => page.evaluate(() => JSON.parse(localStorage.getItem('fixture:reset-emails') || '[]'))
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('alert').filter({ hasText: 'Enter your email first.' }).waitFor()
  assert.deepEqual(await resetEmails(), [], 'no email typed: nothing sent')
  await page.getByLabel('Email').fill('parent@example.test')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('status').filter({ hasText: 'If that email has an account, we sent a link to reset your password.' }).waitFor()
  assert.deepEqual(await resetEmails(), [['parent@example.test', { redirectTo: `${base}/` }]], 'one reset with the typed email and the root callback')
  await page.screenshot({ path: `${shots}/home-scholar-forgot-password.png`, fullPage: true })
  await page.evaluate(() => localStorage.setItem('fixture:fail-reset', '1'))
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('alert').filter({ hasText: 'We couldn’t send the link. Please try again.' }).waitFor()
  await page.evaluate(() => localStorage.removeItem('fixture:fail-reset'))
  assert.equal(await page.getByLabel('Confirm password').count(), 0, 'sign-in asks for the password once')
  await page.getByRole('button', { name: 'Sign up', exact: true }).click()
  // Sign-up asks for the password twice; a mismatch creates nothing.
  await page.getByLabel('Password', { exact: true }).fill('first-password')
  await page.getByLabel('Confirm password').fill('first-pasword')
  await page.getByRole('button', { name: 'Sign Up', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'The two passwords don’t match.' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Forgot password?' }).count(), 0, 'not on the sign-up view')
  await page.getByRole('heading', { name: 'Create an account' }).waitFor()
  assert.equal(await page.getByText('By creating an account you agree to our Privacy Policy.').innerText(), 'By creating an account you agree to our Privacy Policy.')
  assert.equal(await page.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href'), '/privacy.html')
  await page.screenshot({ path: `${shots}/home-scholar-sign-up.png`, fullPage: true })
  assert.deepEqual(errors, [])

  // Delete account: a wrong password deletes nothing; the right one ends on sign-in with nothing left on the device.
  await signIn('stranger')
  await openChild('Sam')
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.goto(`${base}/parent`)
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Account', exact: true }).click()
  await page.getByRole('heading', { name: 'Your account' }).waitFor()
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('home-scholar:')).sort()),
    ['home-scholar:child:stranger', 'home-scholar:profile:stranger'])
  const deleteButton = page.getByRole('button', { name: 'Delete account', exact: true })
  await deleteButton.click()
  await page.getByText('This deletes your account, every child and all progress. It cannot be undone.').waitFor()
  await page.getByLabel('Password', { exact: true }).waitFor({ timeout: 3000 })
  assert.equal(await page.getByLabel('Type your account email to confirm').count(), 0, 'a password account is asked for its password')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await page.getByLabel('Password', { exact: true }).count(), 0, 'cancel closes the confirm')
  await deleteButton.click()
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('alert').filter({ hasText: 'Check your password and try again.' }).waitFor()
  await page.getByRole('heading', { name: 'Your account' }).waitFor()
  await page.screenshot({ path: `${shots}/home-scholar-public-delete-account.png`, fullPage: true })
  assert.ok(!(await page.evaluate(() => localStorage.getItem('fixture:touched') || '')).includes('rpc:delete_my_account'), 'a wrong password calls nothing')
  await page.getByLabel('Password', { exact: true }).fill('test-parent-password')
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  assert.ok((await page.evaluate(() => localStorage.getItem('fixture:touched'))).includes('rpc:delete_my_account'))
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('home-scholar:'))), [], 'no local state left for the account')
  assert.deepEqual(errors, [])

  // A Google sign-up has no password: it types its account email instead.
  await signIn('newcomer')
  await page.evaluate(() => localStorage.setItem('fixture:google', '1'))
  await page.goto(`${base}/parent/account`)
  await deleteButton.click()
  assert.equal(await page.getByLabel('Password', { exact: true }).count(), 0, 'no password is asked for')
  const emailField = page.getByLabel('Type your account email to confirm')
  await emailField.fill('other@example.test')
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('alert').filter({ hasText: 'That is not the email for this account.' }).waitFor()
  assert.ok(!(await page.evaluate(() => localStorage.getItem('fixture:touched') || '')).includes('rpc:delete_my_account'), 'a wrong email calls nothing')
  await page.screenshot({ path: `${shots}/home-scholar-public-delete-google.png`, fullPage: true })
  await emailField.fill('Newcomer@example.test')
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  assert.ok((await page.evaluate(() => localStorage.getItem('fixture:touched'))).includes('rpc:delete_my_account'))
  assert.deepEqual(errors, [])

  // Family mirror: nothing changed.
  await signIn('family')
  await page.goto(`${base}/parent`)
  await page.getByTestId('needs-you').waitFor()
  const familyNav = page.getByRole('navigation', { name: 'Parent sections' })
  assert.deepEqual(await familyNav.getByRole('link').allTextContents(), ['Today', 'This week', 'Review', 'Progress', 'Plan', 'Reports', 'Check-ups', 'Money', 'Printables', 'Portfolio', 'Family', 'Guide'], "main's sections, nothing added")
  for (const path of ['/parent/account', '/parent/help']) {
    await page.evaluate(path => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')) }, path)
    await page.waitForURL(`${base}/parent`)
    await page.getByTestId('needs-you').waitFor()
  }
  await familyNav.getByRole('link', { name: 'Money', exact: true }).click()
  await page.getByRole('heading', { name: 'Money' }).waitFor()
  await familyNav.getByRole('link', { name: 'Family', exact: true }).click()
  await page.getByRole('heading', { name: 'Family profiles' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Delete account' }).count(), 0, 'a family account cannot be deleted here')
  assert.equal(await page.getByRole('form', { name: 'Who is learning?' }).count(), 0, 'no Who is learning? card for the family')
  assert.equal(await page.getByRole('heading', { name: 'Courses' }).count(), 0, 'no course tick list for the family')
  assert.equal(await page.locator('.family-courses input[type=checkbox]').count(), 0)
  await page.getByLabel('Nickname').waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Your account' }).count(), 0)
  await page.getByRole('link', { name: /^Printables/ }).waitFor()
  assert.deepEqual(await helpLinks(), [0, 0], 'the family Family section has no links')
  await familyNav.getByRole('link', { name: 'Guide', exact: true }).click()
  await page.getByRole('heading', { name: 'Parent guide' }).waitFor()
  await page.getByRole('link', { name: 'Privacy', exact: true }).waitFor()
  assert.deepEqual(await helpLinks(), [1, 1], 'the family Guide links Privacy and Help')
  assert.equal(await page.getByRole('link', { name: 'Privacy', exact: true }).getAttribute('href'), '/privacy.html')
  await openChild('Rush')
  await page.getByTestId('plan-progress').waitFor()
  assert.deepEqual(await helpLinks(), [0, 0], 'a family child screen has no Privacy or Help link')
  await page.getByRole('heading', { name: 'My money' }).waitFor()
  await page.goto(`${base}/`)
  await page.getByLabel('Switch profile').selectOption('zinc')
  await page.getByRole('heading', { name: 'Your courses' }).waitFor()
  await page.getByRole('heading', { name: 'My money' }).waitFor()
  assert.equal(await page.getByTestId('coin-count').count(), 0)
  await page.getByRole('link', { name: /My path/ }).waitFor()
  await page.goto(`${base}/course/math-facts/lesson/1`)
  await finishMathFactsSet()
  await page.getByTestId('earned').waitFor()
  assert.equal(await page.getByTestId('earned').innerText(), '+10¢ 💵')
  const familyTouched = await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:touched') || '[]'))
  assert.ok(familyTouched.includes('rpc:wallet_summary') && familyTouched.includes('rpc:daily_plan_with_review'), 'the family still loads its wallet and plan')

  for (const [path, heading] of [['/privacy.html', 'Privacy Policy'], ['/support.html', 'Help']]) {
    await page.goto(`${base}${path}`)
    await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor()
    assert.equal(await page.locator('#root').count(), 0, `${path} is the static page, not the React app`)
  }

  assert.deepEqual(errors, [])
  console.log('PASS: public account sees no money, wallet, plan, printables, reports, check-ups or review queue; child lands on free courses; Math Facts +10 then +5 coins; Spanish Quest only its own round coins; a public parent set saves unpaid; no wallet or plan loads; a new public family adds children by nickname with the five free courses ticked and can change them; sign-up shows the privacy line; Forgot password? sends one neutral reset link (empty email sends nothing, failure says so); delete account needs the password and ends on sign-in with no local state, and a Google sign-up types its email instead; public parent shell has Family, Account and Support only, every family section URL lands on Family; family unchanged (main sections, no delete, Rush plan, Zinc cents); Privacy and Help in Support (public) and the Guide (family), never the locked Parent access screen or a child screen; /privacy.html and /support.html are the static pages; no page errors')
} finally { await browser.close() }
