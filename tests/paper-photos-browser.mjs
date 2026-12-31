// Offline browser check for photos of paper work: the handwriting card with a
// picture, a story on paper with two, a science drawing, a failed upload that
// is sent when the app opens again, the review queue (zoom, turn, add, delete,
// sticker), the weekly summary's thumbnails, the portfolio and its printout,
// and a database without scripts/setup_paper_photos.sql (mirrored by
// tests/fixtures/paper-photos.js). The camera is stood in for by a drawn 12
// megapixel JPEG, stored sideways with an EXIF note, as an iPad does.
// Usage: PORT=5191 node tests/profiles-serve.mjs & node tests/paper-photos-browser.mjs [/abs/path/package.json with playwright]
// PORT or BASE_URL picks the server; screenshots go to SCREENSHOT_DIR.
import { reviewReport } from './fixtures/plan-review.mjs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const base = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 5191}`
const shots = process.env.SCREENSHOT_DIR || tmpdir()
const browser = await chromium.launch()
const errors = []
const SIZES = [['ipad', 1024, 768], ['ipad-tall', 768, 1024], ['phone', 390, 844]]
let page
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, reducedMotion: 'reduce' })
  await context.route('**/*', route => (['127.0.0.1', ''].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()))
  await context.addInitScript(() => { window.print = () => { window.printed = [...document.querySelectorAll('.pf-print img')].map(img => [img.naturalWidth, img.naturalHeight]) } })
  page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  const look = async name => {
    for (const [size, width, height] of SIZES) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(120)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} ${size}: nothing runs off the side`)
      await page.screenshot({ path: `${shots}/paper-${name}-${size}.png` })
    }
    await page.setViewportSize({ width: 1024, height: 768 })
  }
  const items = () => page.evaluate(() => JSON.parse(localStorage.getItem('fixture:work_items') || '[]'))
  const files = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fixture:paper-files') || '{}')))
  const setMode = mode => page.evaluate(m => (m ? localStorage.setItem('fixture:paper-photos', m) : localStorage.removeItem('fixture:paper-photos')), mode)

  // ---- A camera picture: 4032 by 3024, lying on its side, EXIF "turn right". ----
  await page.goto(`${base}/parent/family`)
  const raw = Buffer.from(await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 4032, height: 3024 })
    const g = canvas.getContext('2d')
    // Drawn upright on a 3024 by 4032 page, then laid on its left side.
    g.translate(0, 3024); g.rotate(-Math.PI / 2)
    g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, 3024, 4032)
    g.strokeStyle = '#9db8d9'; g.lineWidth = 6
    for (let y = 500; y < 4000; y += 300) { g.beginPath(); g.moveTo(100, y); g.lineTo(2924, y); g.stroke() }
    g.fillStyle = '#33363b'; g.font = '190px cursive'
    ;['The quick brown fox', 'jumps over the lazy', 'dog. My dog is lazy', 'too, but he can jump', 'over a very big log.'].forEach((line, i) => g.fillText(line, 150, 480 + i * 300))
    g.fillStyle = '#ff0000'; g.fillRect(0, 0, 300, 300) // red at the top left of the page
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    return new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result.split(',')[1]); r.readAsDataURL(blob) })
  }), 'base64')
  const exif = Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000' + '00000000', 'hex')
  const photo = { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([raw.subarray(0, 2), exif, raw.subarray(2)]) }
  const take = async (where, input = 'paper-camera') => {
    await where.getByTestId(input).setInputFiles(photo)
    await where.getByTestId('paper-confirm').getByRole('img').waitFor()
  }

  // ---- The handwriting card ----
  await page.evaluate(async () => {
    localStorage.clear()
    const { chicagoDate } = await import('/src/lib/wallet.js')
    localStorage.setItem('fixture:plan:rush:' + chicagoDate(), JSON.stringify([10, 10, 10, 10, 0, 0]))
  })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByTestId('plan-progress').waitFor()
  const card = page.locator('.plan-step', { hasText: 'Handwriting on paper' })
  await card.getByRole('button', { name: 'Add a picture' }).waitFor()
  assert.equal(await card.getByRole('button', { name: 'I did it' }).count(), 1, 'a picture is never needed')
  await card.scrollIntoViewIfNeeded()
  await look('1-card')
  await card.getByRole('button', { name: 'Add a picture' }).click()
  const sheet = page.getByTestId('paper-step-sheet')
  await look('2-sheet')
  // Not a picture: a kind message, and the buttons stay.
  await sheet.getByTestId('paper-library').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') })
  await sheet.getByText('That is not a picture we can open.').waitFor()
  await sheet.getByTestId('paper-library').setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a jpeg') })
  await sheet.getByText('That is not a picture we can open.').waitFor()
  await take(sheet)
  await look('3-confirm')
  // Take it again opens the camera again and drops the first one.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), sheet.getByRole('button', { name: 'Take it again' }).click()])
  assert.equal(await sheet.getByRole('button', { name: /I’m done/ }).count(), 0)
  await chooser.setFiles(photo)
  await sheet.getByRole('button', { name: 'Use this picture' }).click()
  await sheet.getByRole('button', { name: 'Send it, I’m done!' }).click()
  await card.getByText('Waiting for a parent').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '6 of 7 done')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items') || '[]')[0]?.photos?.length === 1)
  await reviewReport(page, 'correction')
  await card.getByRole('button', { name: 'Add a picture' }).waitFor()
  await card.getByRole('button', { name: 'Send again' }).click()
  await card.getByText('Waiting for a parent').waitFor()
  await reviewReport(page)
  await page.getByText('7 of 7 done').waitFor()
  await card.getByText('Picture added').waitFor()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items') || '[]')[0]?.photos?.length === 1)
  let [hand] = await items()
  assert.deepEqual([hand.kind, hand.mode, hand.title, hand.profile_id], ['paper', 'paper', 'Handwriting on paper', 'rush'])
  assert.match(hand.photos[0].path, new RegExp(`^rush/${hand.id}/\\d+\\.jpg$`))
  assert.equal((await files()).length, 2, 'the picture and its thumbnail')
  const stored = await page.evaluate(async path => {
    const all = JSON.parse(localStorage.getItem('fixture:paper-files')), out = {}
    for (const [name, key] of [['full', path], ['thumb', path.replace('.jpg', '_thumb.jpg')]]) {
      const blob = await (await fetch(all[key])).blob(), bitmap = await createImageBitmap(blob)
      const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
      g.drawImage(bitmap, 0, 0)
      const [r, green] = g.getImageData(10, 10, 1, 1).data
      out[name] = { size: [bitmap.width, bitmap.height], bytes: blob.size, red: r > 200 && green < 80, exif: (await blob.text()).includes('Exif') }
    }
    return out
  }, hand.photos[0].path)
  assert.deepEqual(stored.full.size, [1200, 1600]); assert.deepEqual(stored.thumb.size, [240, 320])
  assert.ok(stored.full.red && stored.thumb.red, 'stands upright')
  assert.ok(stored.full.bytes < 400 * 1024 && !stored.full.exif, `small (${stored.full.bytes}) and without the camera's notes`)
  await look('4-card-done')

  // ---- A story on paper, two pages, with no connection ----
  await page.evaluate(() => localStorage.setItem('fixture:grade2', '1'))
  await setMode('offline')
  const story = `${base}/course/writing-2/lesson/2?from=path`
  const toCheck = async () => {
    await page.goto(story)
    await page.getByRole('button', { name: 'Skip planning' }).click()
    await page.getByRole('button', { name: /I wrote it on paper/ }).click()
    await page.getByRole('heading', { name: 'Check your work' }).waitFor()
  }
  await toCheck()
  const main = page.locator('main')
  await main.getByTestId('paper-photo').waitFor()
  for (const input of ['paper-camera', 'paper-library']) { await take(main, input); await main.getByRole('button', { name: 'Use this picture' }).click() }
  assert.equal(await main.getByRole('list', { name: 'Your pictures' }).getByRole('img').count(), 2)
  await main.getByTestId('paper-photo').scrollIntoViewIfNeeded()
  await look('5-writing')
  await page.getByRole('button', { name: /All done/ }).click()
  await page.getByRole('heading', { name: 'You did it, writer!' }).waitFor()
  await page.getByTestId('photo-outbox').getByText('2 pictures waiting to send. They are safe on this device.').waitFor()
  await look('6-writing-waiting')
  let writing = (await items()).find(i => i.kind === 'writing')
  assert.equal(writing.mode, 'paper'); assert.deepEqual(writing.photos, [], 'saved for the parent already, pictures to follow')
  // Still no luck on a retry; then the app is closed and opened with a connection.
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByRole('button', { name: 'Try again' }).waitFor()
  await page.goto(base)
  await page.getByTestId('photo-outbox').getByRole('button', { name: 'Try again' }).waitFor()
  await page.getByTestId('photo-outbox').scrollIntoViewIfNeeded()
  await look('7-plan-waiting')
  await setMode(null)
  await page.reload()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items')).find(i => i.kind === 'writing').photos.length === 2)
  await page.getByTestId('photo-outbox').waitFor({ state: 'detached' })
  writing = (await items()).find(i => i.kind === 'writing')
  assert.equal((await files()).length, 6)

  // Typed instead: no camera. Without a picture: finishes as before.
  await page.goto(story)
  await page.getByRole('button', { name: 'Skip planning' }).click()
  await page.getByRole('button', { name: /Type it instead/ }).click()
  await page.getByLabel(/Type it here/).fill('My dog runs.')
  await page.getByRole('button', { name: /done typing/ }).click()
  assert.equal(await page.getByTestId('paper-photo').count(), 0)
  await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('writing-draft')).forEach(k => localStorage.removeItem(k)))

  // ---- A science drawing ----
  await page.evaluate(() => localStorage.setItem('fixture:user_progress', JSON.stringify([{ profile_id: 'rush', user_id: 'family', lesson_id: 'science-2-1', status: 'in_progress', last_position_seconds: 11 }])))
  await page.goto(`${base}/course/science-2/lesson/1?from=path`)
  await page.getByTestId('investigation-open').click()
  const log = page.getByTestId('investigation-log')
  assert.equal(await log.getByTestId('paper-photo').count(), 0, 'the camera comes with the tick')
  await log.getByLabel(/I drew it on paper/).check()
  await take(log)
  await log.getByRole('button', { name: 'Use this picture' }).click()
  await log.getByRole('list', { name: 'Your pictures' }).scrollIntoViewIfNeeded()
  await look('8-science')
  await log.getByRole('button', { name: 'Save my log' }).click()
  await page.getByTestId('investigation-saved').waitFor()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items')).find(i => i.kind === 'investigation')?.photos.length === 1)

  // ---- The parent's review queue ----
  await page.goto(`${base}/parent/review`)
  const unlock = async () => {
    await page.getByLabel('Parent password').or(page.getByTestId('review-queue')).first().waitFor()
    if (!await page.getByLabel('Parent password').count()) return
    await page.getByLabel('Parent password').fill('test-parent-password')
    await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  }
  await unlock()
  const piece = title => page.getByTestId('review-item').filter({ hasText: title })
  const handCard = piece('Handwriting on paper')
  const picture = handCard.getByRole('button', { name: 'Zoom picture 1 of Handwriting on paper' })
  const inView = async (locator, wide) => page.waitForFunction(([el, wide]) => { const i = el.querySelector('img'); return i?.complete && i.naturalWidth > 0 && el.getBoundingClientRect().height > wide }, [await locator.elementHandle(), wide])
  await inView(picture, 450)
  await picture.scrollIntoViewIfNeeded()
  await look('9-review')
  // Zoom: over the whole screen, twice as big on a tap, back again, Escape.
  await picture.click()
  const light = page.getByTestId('photo-lightbox')
  const frame = light.locator('.ph-frame')
  await light.getByRole('img').waitFor()
  const width = async () => (await frame.boundingBox()).width
  await page.waitForTimeout(100)
  const fit = await width()
  await look('10-zoom')
  await frame.click()
  { const w = await width(); assert.ok(Math.abs(w / fit - 2) < 0.05, `a tap doubles it: ${fit} to ${w}`) }
  assert.ok(await light.locator('.ph-stage').evaluate(el => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(el.scrollTop > 100))))), 'around the place tapped')
  await light.getByRole('button', { name: 'Zoom in' }).click()
  assert.ok(Math.abs(await width() / fit - 3) < 0.05)
  assert.equal(await light.getByRole('button', { name: 'Zoom in' }).isDisabled(), true)
  await page.screenshot({ path: `${shots}/paper-10-zoomed.png` })
  await frame.click()
  assert.ok(Math.abs(await width() / fit - 1) < 0.05)
  await page.keyboard.press('Escape')
  await light.waitFor({ state: 'detached' })
  // Turn: kept with the picture, which now lies wide.
  await handCard.getByRole('button', { name: 'Turn' }).click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items')).find(i => i.kind === 'paper').photos[0].turn === 90)
  let box = await picture.locator('.ph-frame').boundingBox()
  assert.ok(Math.abs(box.width / box.height - 4 / 3) < 0.03, `wide after a turn: ${box.width} by ${box.height}`)
  await picture.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shots}/paper-11-turned.png` })
  for (let i = 0; i < 3; i++) await handCard.getByRole('button', { name: 'Turn' }).click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture:work_items')).find(i => i.kind === 'paper').photos[0].turn === 0)
  // Add a second picture, then delete it.
  await handCard.getByRole('button', { name: 'Add another picture' }).click()
  await take(handCard, 'paper-library')
  await handCard.getByRole('button', { name: 'Use this picture' }).click()
  await handCard.getByRole('button', { name: 'Zoom picture 2 of Handwriting on paper' }).waitFor()
  const before = (await files()).length
  await handCard.getByRole('button', { name: 'Delete' }).nth(1).click()
  await handCard.getByRole('button', { name: 'Yes, delete' }).click()
  await handCard.getByRole('button', { name: 'Zoom picture 2 of Handwriting on paper' }).waitFor({ state: 'detached' })
  assert.equal((await files()).length, before - 2, 'both files are gone')
  // The story has its two pages and a rating; the drawing shows on the log.
  const title = writing.title
  await piece(title).getByRole('button', { name: `Zoom picture 2 of ${title}` }).waitFor()
  assert.equal(await piece(title).getByTestId('rating-picker').count(), 1, 'rated like typed work')
  assert.equal(await handCard.getByTestId('rating-picker').count(), 0)
  assert.match(await piece('Science log').innerText(), /Drew it on paper\.\s/)
  // A sticker and a note, and it is reviewed, with a small picture kept.
  await handCard.getByRole('button', { name: '🌟' }).click()
  await handCard.getByLabel('Note (optional)').fill('Such neat letters!')
  await handCard.getByRole('button', { name: 'Mark reviewed' }).click()
  await page.getByText('Reviewed (1)').click()
  const reviewed = page.locator('details li', { hasText: 'Handwriting on paper' })
  await inView(reviewed.getByRole('button', { name: /^Zoom picture 1/ }), 60)
  await reviewed.scrollIntoViewIfNeeded()
  await look('12-reviewed')
  ;[hand] = (await items()).filter(i => i.kind === 'paper')
  assert.deepEqual([hand.sticker, hand.parent_note, hand.photos.length], ['🌟', 'Such neat letters!', 1])

  // ---- This week: thumbnails, still one printed page ----
  await page.goto(`${base}/tests/summary.html?panel=wide`)
  const work = page.getByTestId('summary-work')
  await work.waitFor()
  assert.equal(await work.locator('.ws-thumb').count(), 3)
  await work.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => [...document.querySelectorAll('.ws-thumb img')].filter(i => i.naturalWidth).length === 3)
  await look('13-summary')
  const pages = pdf => (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length
  assert.equal(pages(await page.pdf({ path: `${shots}/paper-summary.pdf`, preferCSSPageSize: true, format: 'Letter' })), 1, 'one page')

  // ---- The portfolio ----
  await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('fixture:work_items'))
    rows.push({ id: 'old', profile_id: 'rush', lesson_id: null, kind: 'writing', mode: 'typed', title: 'The Day My Shoes Could Talk', prompt: 'Your shoes start talking!', body: 'My left shoe said hello.', planner: [], checklist: [], photos: [], created_at: '2026-09-08T18:00:00Z', reviewed_at: '2026-09-09T18:00:00Z', sticker: '🚀', parent_note: 'Ha!' },
      { id: 'z', profile_id: 'zinc', lesson_id: null, kind: 'writing', mode: 'typed', title: 'Zinc wrote this', body: 'Hi.', planner: [], checklist: [], photos: [], created_at: '2026-09-08T18:00:00Z', reviewed_at: null })
    localStorage.setItem('fixture:work_items', JSON.stringify(rows))
  })
  await page.goto(`${base}/tests/portfolio.html?children=2`)
  const pieces = page.getByTestId('portfolio-piece')
  await pieces.first().waitFor()
  assert.equal(await pieces.count(), 4, 'his own work only')
  assert.match(await pieces.last().innerText(), /The Day My Shoes Could Talk/, 'newest first')
  await page.waitForFunction(() => [...document.querySelectorAll('.pf-list img')].filter(i => i.naturalWidth).length === 4)
  await look('14-portfolio')
  await page.getByLabel('Kind').selectOption('paper')
  assert.equal(await pieces.count(), 1)
  assert.match(await pieces.first().innerText(), /🌟 Such neat letters!/)
  await page.getByLabel('Kind').selectOption('all')
  await page.getByLabel('Month').selectOption('2026-09')
  assert.equal(await pieces.count(), 1)
  await page.getByLabel('Month').selectOption('all')
  // Zoom works here too, and a picture can be deleted from there.
  const bug = pieces.filter({ hasText: title })
  await bug.getByRole('button', { name: /^Zoom picture 2/ }).click()
  await light.getByText('2 of 2').waitFor()
  await light.getByRole('button', { name: 'Delete' }).click()
  await page.screenshot({ path: `${shots}/paper-14-delete.png` })
  await light.getByRole('button', { name: 'Yes, delete' }).click()
  await light.getByText('2 of 2').waitFor({ state: 'detached' })
  assert.equal((await items()).find(i => i.kind === 'writing' && i.photos.length)?.photos.length, 1)
  await light.getByRole('button', { name: 'Close' }).click()
  // Paper work with no step in the app.
  await page.getByRole('button', { name: 'Add paper work' }).click()
  const add = page.getByTestId('portfolio-add')
  await add.getByLabel('What is it?').fill('Spelling test')
  assert.equal(await add.getByRole('button', { name: 'Add it' }).isDisabled(), true)
  await take(add, 'paper-library')
  await add.getByRole('button', { name: 'Use this picture' }).click()
  await look('15-add')
  await add.getByRole('button', { name: 'Add it' }).click()
  await pieces.filter({ hasText: 'Spelling test' }).waitFor()
  // Print: every piece with its full pictures, alone on the paper.
  await page.getByRole('button', { name: 'Print or save' }).click()
  await page.waitForFunction(() => window.printed)
  assert.deepEqual(await page.evaluate(() => window.printed), Array(4).fill([1200, 1600]), 'the full pictures had loaded')
  const print = page.getByTestId('portfolio-print')
  assert.match(await print.innerText(), /^Rush’s work\n[\s\S]*September 2026 to [\s\S]* · 5 pieces/)
  await page.emulateMedia({ media: 'print' })
  assert.equal(await page.locator('#root').isVisible(), false)
  assert.equal(await print.getByRole('button').count(), 0)
  await page.pdf({ path: `${shots}/paper-portfolio.pdf`, preferCSSPageSize: true, format: 'Letter' })
  await page.emulateMedia({ media: null })
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await print.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Zinc' }).click()
  await pieces.filter({ hasText: 'Zinc wrote this' }).waitFor()
  assert.equal(await pieces.count(), 1)

  // ---- The script has not run ----
  await setMode('missing')
  await page.reload()
  await page.getByTestId('photos-missing').first().waitFor()
  assert.match(await page.getByTestId('photos-missing').first().innerText(), /Photos need the database update \(scripts\/setup_paper_photos\.sql\)/)
  assert.equal(await page.getByRole('button', { name: 'Add paper work' }).count(), 0)
  await page.evaluate(async () => {
    localStorage.removeItem('fixture:user_progress'); localStorage.removeItem('fixture:grade2')
    const { chicagoDate } = await import('/src/lib/wallet.js')
    localStorage.setItem('fixture:plan:rush:' + chicagoDate(), JSON.stringify([10, 10, 10, 10, 0, 0]))
    Object.keys(localStorage).filter(k => k.startsWith('paper-photo:')).forEach(k => localStorage.removeItem(k))
    localStorage.setItem('fixture:work_items', JSON.stringify([{ id: 'p', profile_id: 'rush', lesson_id: null, kind: 'writing', mode: 'paper', title: 'On paper', prompt: null, body: null, planner: [], checklist: [], created_at: new Date().toISOString(), reviewed_at: null }]))
  })
  await page.goto(`${base}/parent/review`); await unlock()
  await piece('On paper').getByTestId('photos-missing').waitFor()
  await page.goto(base)
  await card.getByRole('button', { name: 'I did it' }).waitFor()
  await page.waitForTimeout(200)
  assert.equal(await page.getByRole('button', { name: 'Add a picture' }).count(), 0)
  await card.getByRole('button', { name: 'I did it' }).click()
  await card.getByText('Waiting for a parent').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), '6 of 7 done')
  await reviewReport(page)
  await page.getByText('7 of 7 done').waitFor()
  await page.evaluate(() => localStorage.setItem('fixture:grade2', '1'))
  await toCheck()
  assert.equal(await page.getByTestId('paper-photo').count(), 0)
  await page.getByRole('button', { name: /All done/ }).click()
  await page.getByText('Show your paper to Mom or Dad.').waitFor()
  assert.deepEqual(errors, [])
  console.log(`PASS: handwriting, story and science pictures, upright and small, kept and sent after a lost connection; review with zoom, turn, add, delete and sticker; summary thumbnails; portfolio filters, adding and printing; missing script; screenshots in ${shots}`)
} catch (error) {
  await page?.screenshot({ path: `${shots}/paper-failure.png` }).catch(() => {})
  console.log('AT FAILURE:', page?.url(), '| alerts:', (await page?.getByRole('alert').allInnerTexts().catch(() => []))?.join(' | '), '| page errors:', errors.join(' || '))
  throw error
} finally { await browser.close() }
