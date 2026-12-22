// Offline browser check for the weekly summary (src/components/family/summary)
// on tests/summary.html: every section with sample data, week and child
// pickers, copy as text, the share sheet, printing on one page (alone, and
// with the Reports section on the page), and the fail-soft notes.
// Screenshots at iPad and phone sizes and a PDF go to SCREENSHOT_DIR.
// Usage: node tests/profiles-serve.mjs & node tests/summary-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191 (or set PORT).
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || tmpdir()
const base = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 5191}`
const browser = await chromium.launch()
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  await context.addInitScript(() => {
    window.copied = null; window.shared = null; window.printed = null
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (window.blockCopy) throw new Error('blocked'); window.copied = text } } })
    Object.defineProperty(navigator, 'share', { configurable: true, value: async data => { window.shared = data } })
    window.print = () => { window.printed = document.querySelectorAll('body > .ws-print').length }
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const at = id => page.getByTestId(`summary-${id}`)
  const open = async (query = '') => { await page.goto(`${base}/tests/summary.html?panel=wide${query}`); await at('headline').waitFor() }
  const previous = async () => {
    const before = await page.locator('.ws-weektitle').innerText()
    await page.getByRole('button', { name: 'Previous week' }).click()
    await page.waitForFunction(t => document.querySelector('.ws-weektitle').innerText !== t, before)
    await at('headline').waitFor()
  }
  await page.goto(`${base}/tests/summary.html`)
  await page.evaluate(() => {
    localStorage.clear()
    for (const [key, value] of [['grade2', '1'], ['skills', 'sample'], ['engagement', 'sample']]) localStorage.setItem(`fixture:${key}`, value)
    // Work dated Tuesday noon of last week, whatever day the test runs.
    const now = new Date(), back = ((now.getUTCDay() + 6) % 7) + 6
    const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back, 18)).toISOString()
    const row = (id, extra) => ({ id, profile_id: 'rush', lesson_id: null, kind: 'writing', mode: 'typed', title: id, prompt: null, body: null, planner: [], checklist: [], created_at: at, reviewed_at: null, sticker: null, parent_note: null, source_id: null, ...extra })
    localStorage.setItem('fixture:work_items', JSON.stringify([
      row('w1', { title: 'The Day My Shoes Could Talk', body: 'My shoes said hello to me at breakfast. '.repeat(10), reviewed_at: at, sticker: '🚀', parent_note: 'The shoes made me laugh' }),
      row('w2', { title: 'A Letter to Grandma', mode: 'paper' }),
      row('w3', { kind: 'investigation', title: 'Science log: Ice Cube Race', body: 'I predicted: the sunny one\nWhat happened: the sunny one melted first' }),
      row('b1', { kind: 'reading_log', title: 'Frog and Toad Are Friends', planner: { minutes: 20, stars: 5 }, reviewed_at: at }),
    ]))
    localStorage.setItem('fixture:checkpoint_runs', JSON.stringify([{ id: 'r1', profile_id: 'rush', lesson_title: 'Getting Started Check-up', started_at: at, finished_at: at, outcome: { skills: [] }, applied: false }]))
  })

  // This week: a headline, no going past it, and one child so no picker.
  await open()
  assert.match(await at('headline').innerText(), /^Rush/)
  assert.equal(await page.getByRole('button', { name: 'Next week' }).isDisabled(), true)
  assert.equal(await page.getByRole('group', { name: 'Whose summary' }).count(), 0)
  assert.match(await at('next').innerText(), /^Next week\s+A preview, if every step gets done\. It can change\./)
  assert.equal(await at('next').locator('.ws-next > div').count(), 5)
  assert.match(await at('next').innerText(), /Every day: Math Facts \(4 sets\), Read a real book for 20 minutes, Handwriting on paper/)

  // Last week: the full page.
  await previous()
  assert.match(await at('headline').innerText(), /^Rush finished the plan on all 5 school days and mastered 2 new skills\. Reading proof is the thing to watch/)
  assert.match(await at('glance').innerText(), /5 of 5/)
  assert.match(await at('subjects').innerText(), /Math Facts \(20 sets\)/)
  assert.match(await at('reading').innerText(), /5 passages read[\s\S]*the week before[\s\S]*Frog and Toad Are Friends[\s\S]*words correct per minute/)
  assert.match(await at('mastered').innerText(), /Taking away from 10[\s\S]*Slipped back: Adding to 10/)
  assert.match(await at('help').innerText(), /Figure it out \(reading between the lines\)[\s\S]*Five minutes, no screen: Look at a picture/)
  assert.match(await at('work').innerText(), /My shoes said hello[\s\S]*🚀 Your note: The shoes made me laugh[\s\S]*A Letter to Grandma Writing, on paper[\s\S]*Ice Cube Race Science log/)
  assert.equal(await at('work').getByRole('link', { name: 'Look at it and leave a sticker' }).count(), 2)
  assert.match(await at('waiting').innerText(), /2 pieces of work to look at[\s\S]*Check-up results to apply: Getting Started Check-up/)
  assert.deepEqual(await at('waiting').getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href'))), ['#review-heading', '#checkups-heading'])
  assert.match(await at('ask').innerText(), /Ask Rush about “.+”: (Why|How) .+\?/)
  for (const [name, width, height] of [['ipad-landscape', 1024, 768], ['ipad-portrait', 768, 1024], ['phone', 390, 844]]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: nothing runs off the side`)
    await page.screenshot({ path: `${shots}/summary-${name}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1024, height: 768 })

  // Copy, share, and copying by hand when the clipboard is blocked.
  await page.getByRole('button', { name: 'Copy as text' }).click()
  await page.getByText('Copied. Paste it into a message.').waitFor()
  const text = await page.evaluate(() => window.copied)
  assert.match(text, /^Rush’s week, [\s\S]*WHERE TO HELP\n- Figure it out/)
  await page.getByRole('button', { name: 'Share' }).click()
  await page.waitForFunction(() => window.shared)
  assert.equal(await page.evaluate(() => window.shared.text), text)
  await page.evaluate(() => { window.blockCopy = true })
  await page.getByRole('button', { name: 'Copy as text' }).click()
  assert.equal(await page.getByLabel('Summary as text').inputValue(), text)

  // Print: the button builds the page; it stands alone on one sheet.
  const pages = pdf => (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length
  const printsAlone = async () => {
    await page.getByRole('button', { name: 'Print' }).first().click()
    assert.equal(await page.evaluate(() => window.printed), 1)
    await page.emulateMedia({ media: 'print' })
    assert.equal(await page.locator('#root').isVisible(), false, 'the rest of the page is hidden in print')
    const sheet = await page.getByTestId('summary-print').innerText()
    assert.match(sheet, /^Rush’s week, /)
    const zoom = await page.getByTestId('summary-print').evaluate(el => parseFloat(el.firstChild.style.zoom || '100'))
    assert.ok(zoom >= 85, `readable size (${zoom}%)`)
    assert.ok(!/Print$|Copy as text|Look at it/m.test(sheet), 'no controls on paper')
    await page.emulateMedia({ media: null })
  }
  await printsAlone()
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.getByTestId('summary-print').waitFor({ state: 'detached' })
  // Cmd+P (page.pdf fires beforeprint) gives the same single page.
  assert.equal(pages(await page.pdf({ path: `${shots}/summary-print.pdf`, preferCSSPageSize: true, format: 'Letter' })), 1, 'one page')

  // With Reports on the same page the Print button still prints the summary only.
  await open('&report=1')
  await printsAlone()

  // An empty week, and a second child with nothing yet.
  await open('&children=2')
  for (let i = 0; i < 6; i++) await previous()
  assert.match(await at('headline').innerText(), /^No lessons were finished in the app this week/)
  for (const id of ['glance', 'subjects', 'help', 'next']) assert.equal(await at(id).count(), 0, `${id} is left out of an empty week`)
  await page.getByRole('button', { name: 'Zinc' }).click()
  await page.getByRole('heading', { name: 'Zinc’s week' }).waitFor()
  await at('headline').waitFor()

  // Optional scripts missing: their parts drop out. Reports missing: the note.
  await page.evaluate(() => { localStorage.setItem('fixture:engagement', 'missing'); localStorage.setItem('fixture:skills', 'missing'); localStorage.removeItem('fixture:checkpoint_runs') })
  await open()
  assert.ok(!/fluency|Check-up results/i.test(await at('waiting').innerText().catch(() => '')))
  await page.evaluate(() => localStorage.setItem('fixture:report', 'missing'))
  await page.reload()
  assert.match(await page.getByTestId('report-missing').innerText(), /database update \(scripts\/setup_reports\.sql\)/)
  assert.deepEqual(errors, [])
  console.log(`PASS: weekly summary sections, pickers, copy, share, one-page print, empty week and missing scripts; screenshots in ${shots}`)
} finally { await browser.close() }
