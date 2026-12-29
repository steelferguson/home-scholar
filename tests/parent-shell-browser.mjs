// Offline browser check for the parent dashboard (src/components/family/shell):
// the password gate on every section, each section's own URL, the nav at iPad
// landscape, iPad portrait and phone sizes, locking from a section, Today
// following the child's plan without building it, and the Needs you list.
// Usage: node tests/profiles-serve.mjs & node tests/parent-shell-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191; screenshots go to SCREENSHOT_DIR.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const SIZES = { landscape: { width: 1024, height: 768 }, portrait: { width: 768, height: 1024 }, phone: { width: 390, height: 844 } }
const SECTIONS = [
  ['today', '/parent', 'Today', 'Today'], ['week', '/parent/week', 'This week', 'This week'], ['review', '/parent/review', 'Review', 'Review work'],
  ['progress', '/parent/progress', 'Progress', 'Progress'], ['plan', '/parent/plan', 'Plan', 'Daily plans'], ['reports', '/parent/reports', 'Reports', 'Reports'],
  ['checkups', '/parent/checkups', 'Check-ups', 'Check-ups and fluency'], ['money', '/parent/money', 'Money', 'Money'], ['print', '/parent/print', 'Printables', 'Printables'],
  ['portfolio', '/parent/portfolio', 'Portfolio', 'Portfolio'],
  ['family', '/parent/family', 'Family', 'Family profiles'], ['guide', '/parent/guide', 'Guide', 'Parent guide'],
]
const MAIN = ['today', 'week', 'review', 'progress']
const browser = await chromium.launch()
const errors = []
let page
try {
  const context = await browser.newContext({ viewport: SIZES.landscape, hasTouch: true, reducedMotion: 'reduce' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const nav = page.getByRole('navigation', { name: 'Parent sections' })
  const title = name => page.getByRole('heading', { level: 1, name, exact: true })
  const unlock = async () => {
    await page.getByLabel('Parent password').fill('test-parent-password')
    await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  }
  const reset = (active, items = {}) => page.evaluate(({ active, items }) => {
    localStorage.clear()
    localStorage.setItem('home-scholar:profile:family', active)
    if (active !== 'parent') localStorage.setItem('home-scholar:child:family', active)
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  }, { active, items })
  const go = async item => { if (page.viewportSize().width < 700 && !MAIN.includes(item[0])) await page.getByRole('button', { name: 'More', exact: true }).click(); await nav.getByRole('link', { name: item[2], exact: true }).click() }

  // 1. The gate: with a child on the iPad every address asks for the password
  // and shows nothing else; unlocking opens the address that was asked for.
  await page.goto(`${base}/`)
  await reset('rush')
  for (const [, path, , heading] of SECTIONS) {
    await page.goto(base + path)
    await page.getByRole('heading', { name: 'Parent access' }).waitFor()
    assert.equal(await page.locator('.pd-shell').count(), 0, `${path} is locked`)
    assert.equal(await nav.count(), 0)
    await unlock()
    await title(heading).waitFor()
    assert.equal(new URL(page.url()).pathname, path)
  }
  // Sign out sits in the top bar of every section, and nowhere else.
  assert.equal(await page.getByRole('banner').getByRole('button', { name: 'Sign out', exact: true }).count(), 1)
  assert.equal(await page.getByRole('button', { name: /^Sign out/ }).count(), 1)
  // Locking from a section returns to the gate; leaving for the child locks too.
  await page.getByRole('button', { name: 'Lock parent controls' }).click()
  await page.getByRole('heading', { name: 'Parent access' }).waitFor()
  assert.equal(await page.locator('.pd-shell').count(), 0)
  await unlock(); await title('Parent guide').waitFor()
  await page.getByRole('link', { name: 'Back to Rush' }).click()
  await page.getByRole('heading', { name: 'Today’s learning plan' }).waitFor()
  await page.goBack()
  await page.getByLabel('Parent password').waitFor()

  // 2. Deep links, an unknown address, and the nav at three sizes with no sideways scroll.
  await reset('parent', { 'fixture:engagement': 'sample', 'fixture:skill-courses': '1', 'fixture:skills': 'sample' })
  for (const [size, viewport] of Object.entries(SIZES)) {
    await page.setViewportSize(viewport)
    await page.goto(`${base}/parent`); await page.getByTestId('needs-you').waitFor()
    for (const item of [...SECTIONS.slice(1), SECTIONS[0]]) {
      await go(item)
      await title(item[3]).waitFor()
      assert.equal(new URL(page.url()).pathname, item[1])
      assert.equal(await nav.locator('[aria-current=page]').innerText(), item[2])
      assert.equal(await page.getByRole('main').count(), 1)
      await page.waitForLoadState('networkidle')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${item[0]} fits at ${size}`)
      const small = await nav.locator('a:visible, button:visible').evaluateAll(els => els.filter(el => el.getBoundingClientRect().height < 44).length)
      assert.equal(small, 0, 'nav targets are at least 44px')
      await page.screenshot({ path: `${shots}/shell-${item[0]}-${size}.png` })
    }
    await page.goBack(); await title('Parent guide').waitFor()
  }
  const moreButton = page.getByRole('button', { name: 'More', exact: true })
  await moreButton.click(); assert.equal(await moreButton.getAttribute('aria-expanded'), 'true')
  await page.keyboard.press('Escape'); assert.equal(await moreButton.getAttribute('aria-expanded'), 'false')
  await page.setViewportSize(SIZES.landscape)
  await page.goto(`${base}/parent/nope`); await page.getByTestId('needs-you').waitFor()
  assert.equal(new URL(page.url()).pathname, '/parent')
  await page.goto(`${base}/parent/guide#the-reports`)
  await title('Parent guide').waitFor()
  await page.waitForFunction(() => Math.abs(document.getElementById('the-reports').getBoundingClientRect().top) < 200)

  // 3. Today follows the plan, and reading it never builds the child's day.
  await page.clock.install({ time: new Date('2026-12-16T18:00:00Z') }) // a Wednesday, noon in Chicago
  const day = '2026-12-16'
  const checks = [{ id: 'c1', school_day: '2026-12-14', wcpm: 80, accuracy: 97 }]
  await reset('parent', { 'fixture:report': 'live', 'fixture:fluency_checks:rush': checks })
  await page.goto(`${base}/parent`)
  const card = page.getByTestId('today-card-Rush')
  await card.getByText('Not opened yet').waitFor()
  assert.equal(await page.evaluate(d => localStorage.getItem(`fixture:plan:rush:${d}`), day), null, 'opening Today did not build the plan')
  assert.equal(await page.getByTestId('needs-calm').innerText(), 'Nothing is waiting on you right now.')
  assert.equal(await page.getByTestId('needs-you').locator('li').count(), 0)
  await page.getByTestId('today-card-Zinc').getByText('Nothing finished yet today.').waitFor()
  await page.screenshot({ path: `${shots}/shell-calm.png` })
  const step = (slot, more) => ({ school_day: day, slot, kind: 'course_lesson', label: 'Math Facts', title: `Set ${slot}`, slug: 'math-facts', paid: true, completed: false, skipped: false, cents: 0, ...more })
  const plan = [step(1, { completed: true, cents: 10, completed_at: '2026-12-16T17:00:00Z' }), step(2, { completed: true, cents: 10, completed_at: '2026-12-16T17:09:00Z' }), step(3, { skipped: true }), step(4)]
  await page.evaluate(({ plan, day }) => {
    localStorage.setItem(`fixture:plan:rush:${day}`, JSON.stringify(plan))
    localStorage.setItem('fixture:wallet_entries', JSON.stringify([1, 2].map(n => ({ id: `e${n}`, profile_id: 'rush', cents: 10, kind: 'practice', created_at: '2026-12-16T17:00:00Z' }))))
  }, { plan, day })
  await page.clock.runFor(61000)
  await card.getByText('2 of 3 steps done').waitFor()
  assert.deepEqual(await card.locator('.pd-steps li').evaluateAll(els => els.map(el => el.dataset.status)), ['done', 'done', 'skipped', 'todo'])
  assert.match(await card.getByTestId('stat-time').innerText(), /14 min\s+about, of 60 planned/)
  await card.getByTestId('stat-cents').getByText('20¢', { exact: true }).waitFor()
  assert.match(await card.getByTestId('stat-quest').innerText(), /0 of 4/)

  // 4. Needs you with work waiting, on a Friday; each item opens its section.
  await page.clock.setSystemTime(new Date('2026-12-18T18:00:00Z'))
  await reset('parent', {
    'fixture:report': 'live', 'fixture:fluency_checks:rush': [{ ...checks[0], school_day: '2026-11-20' }],
    [`fixture:plan:rush:${day}`]: plan,
    'fixture:checkpoint_runs:rush': [{ id: 'run-1', lesson_title: 'Getting Started Check-up', started_at: '2026-12-16T15:00:00Z', finished_at: '2026-12-16T15:20:00Z', applied: false, outcome: { findings: ['Adds within 10.'], skills: [] } }],
    'fixture:work_items': [{ id: 'w1', profile_id: 'rush', kind: 'writing', mode: 'typed', title: 'My Dog', body: 'He runs.', planner: [], checklist: [], created_at: '2026-12-17T16:00:00Z', reviewed_at: null }],
  })
  await page.reload()
  const need = id => page.getByTestId(`need-${id}`)
  await need('review').waitFor()
  assert.deepEqual(await page.getByTestId('needs-you').locator('li').evaluateAll(els => els.map(el => el.dataset.testid)), ['need-summary', 'need-checkup-rush', 'need-review', 'need-missed-rush', 'need-fluency-rush'])
  assert.equal(await page.getByTestId('needs-calm').count(), 0)
  assert.match(await need('review').innerText(), /1 piece of work to review/)
  assert.match(await need('missed-rush').innerText(), /Not opened: Thu Dec 17\. Left unfinished: Wed Dec 16\./)
  await page.screenshot({ path: `${shots}/shell-needs.png` })
  for (const [id, heading] of [['summary', 'This week'], ['missed-rush', 'Reports'], ['fluency-rush', 'Check-ups and fluency']]) {
    await need(id).getByRole('link').click(); await title(heading).waitFor()
    if (id === 'fluency-rush') assert.equal(await page.getByTestId('fluency-check').getByLabel('Child').inputValue(), 'rush')
    await page.goBack(); await need(id).waitFor()
  }
  // Doing the work clears the items.
  await need('review').getByRole('link').click()
  await page.getByRole('button', { name: 'Mark reviewed' }).click(); await page.getByText('Reviewed (1)').waitFor()
  await go(SECTIONS[0]); await need('checkup-rush').getByRole('link').click()
  await page.getByRole('button', { name: 'Apply these starting points' }).click(); await page.getByText(/^Starting points applied/).waitFor()
  await go(SECTIONS[0]); await need('summary').waitFor()
  assert.equal(await need('review').count(), 0); assert.equal(await need('checkup-rush').count(), 0)

  // 5. Fail soft: scripts not run yet, no crash and a note that says which.
  await page.evaluate(() => { localStorage.setItem('fixture:report', 'missing'); localStorage.setItem('fixture:engagement', 'missing') })
  await page.reload()
  await card.getByTestId('report-missing').waitFor()
  assert.match(await card.getByTestId('stat-streak').innerText(), /n\/a/)

  // 6. Two planned children: the picker narrows Today and follows the nav.
  await reset('parent', { 'fixture:profiles': [{ id: 'rush', user_id: 'family', name: 'Rush', role: 'child' }, { id: 'zinc', user_id: 'family', name: 'Zinc', role: 'child' }, { id: 'parent', user_id: 'family', name: 'Parent', role: 'parent' }] })
  await page.goto(`${base}/parent`); await card.waitFor()
  assert.equal(await page.locator('.pd-child').count(), 2)
  await page.getByLabel('Child').selectOption('zinc')
  await card.waitFor({ state: 'detached' })
  assert.equal(await page.locator('.pd-child').count(), 1)
  await go(SECTIONS[4])
  await page.getByRole('button', { name: 'Edit Zinc’s plan' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Edit Rush’s plan' }).count(), 0)

  // 7. No profile chosen: unlocking lands on Family, and Money still works.
  await reset('locked'); await page.evaluate(() => localStorage.removeItem('home-scholar:child:family'))
  await page.goto(`${base}/`); await unlock(); await title('Family profiles').waitFor()
  await go(SECTIONS[7]); await page.getByTestId('balance-Rush').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: every section is locked and deep links open after unlocking; nav, titles and touch targets at three sizes; Today follows the plan without building it; Needs you items, links and the calm line; child picker; fail soft; no page errors')
} catch (error) {
  if (page) console.log('AT FAILURE:', page.url(), '| headings:', (await page.locator('h1, h2').allInnerTexts().catch(() => [])).join(' | '), '| page errors:', errors.join(' || '))
  throw error
} finally { await browser.close() }
