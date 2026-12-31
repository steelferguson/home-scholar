// Plays any kid lesson start to finish the way a 7 year old would: by touch,
// with some wrong answers on purpose, trying Next too early, opening the
// look-back, turning the iPad once in the middle, and looking at every screen.
// One player per lesson type (PLAYERS); used by walkthrough-lesson.mjs (one
// lesson in /preview.html) and walkthrough-weeks.mjs (ten school days in the
// real app on the offline fixture).
//
// The right answers come from the React props on the page, so a player works
// for generated problems and for content added later. Every distinct screen is
// audited (audit) and photographed; problems go to walker.issues.
import { mkdirSync } from 'node:fs'
import { newWords } from './walkthrough-time.mjs'

export const LANDSCAPE = { width: 1024, height: 768 }
export const PORTRAIT = { width: 768, height: 1024 }
export const PHONE = { width: 390, height: 844 }
const MIN_TARGET = 44

// Read one prop from the nearest React component around an element.
export const prop = (locator, name) => locator.first().evaluate((el, name) => {
  let fiber = el[Object.keys(el).find(k => k.startsWith('__reactFiber$'))]
  for (; fiber; fiber = fiber.return) if (typeof fiber.type !== 'string' && fiber.memoizedProps && name in fiber.memoizedProps) return JSON.parse(JSON.stringify(fiber.memoizedProps[name] ?? null))
  return undefined
}, name)

// What a child would trip over on this screen. Returns a list of strings.
async function audit(page) {
  return page.evaluate(MIN => {
    const out = []
    const W = document.documentElement.clientWidth
    const seen = el => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && !el.closest('.sr-only')
    }
    const name = el => (el.getAttribute('aria-label') || el.innerText || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50)
    if (document.documentElement.scrollWidth > W + 1) out.push(`page is wider than the screen (${document.documentElement.scrollWidth} > ${W})`)
    for (const el of document.querySelectorAll('button, a[href], [role=button], input, textarea, summary')) {
      if (!seen(el) || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[aria-hidden=true]')) continue
      const r = el.getBoundingClientRect()
      const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (over && !el.contains(over) && !over.contains(el)) continue // behind a full-screen lesson
      const label = el.closest('label')
      const size = label ? label.getBoundingClientRect() : r
      const inline = getComputedStyle(el).display === 'inline'
      const letterKey = el.closest('[data-testid=keyboard]') && size.width >= 30 && size.height >= MIN // a phone's own keyboard is no wider
      if (/All lessons|Preview arcade/.test(name(el))) continue // the preview page's own buttons
      if (!inline && !letterKey && (size.width < MIN - 0.5 || size.height < MIN - 0.5) && !(el instanceof SVGElement && el.closest('[data-testid=base-ten]'))) out.push(`small target ${Math.round(size.width)}x${Math.round(size.height)}: ${name(el)}`)
      if ((r.right > W + 1 || r.left < -1) && !el.closest('.overflow-x-auto')) out.push(`off the side: ${name(el)}`)
      if (el instanceof HTMLButtonElement && el.scrollWidth > el.clientWidth + 2) out.push(`text wider than its button: ${name(el)}`)
    }
    for (const el of document.querySelectorAll('img')) if (el.complete && !el.naturalWidth) out.push(`missing image ${el.src}`)
    // Solid color behind solid text only; gradients are for the eye.
    const rgb = c => { const m = c.match(/[\d.]+/g)?.map(Number); return m && !/okl|color\(/.test(c) ? m : null }
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const parse = c => { const plain = rgb(c); if (plain) return plain.length > 3 ? plain : [...plain, 1]; probe.clearRect(0, 0, 1, 1); probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
    const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
    for (const el of document.querySelectorAll('p, span, h1, h2, h3, li, button, label, td, text')) {
      if (!seen(el) || ![...el.childNodes].some(n => n.nodeType === 3 && /[a-z0-9]/i.test(n.textContent)) || el.closest('button:disabled') || el instanceof SVGElement) continue
      const fg = parse(getComputedStyle(el).color)
      if (fg[3] < 0.5) continue
      const at = el.getBoundingClientRect(), top = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
      if (top && !el.contains(top) && !top.contains(el)) continue
      let node = el, bg = null
      while (node && !bg) { const s = getComputedStyle(node); if (s.backgroundImage !== 'none') break; const c = parse(s.backgroundColor); if (c[3] > 0.95) bg = c; else if (c[3] > 0.05) break; node = node.parentElement }
      if (!bg) continue
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x)
      const ratio = (a + 0.05) / (b + 0.05)
      const big = parseFloat(getComputedStyle(el).fontSize) >= 24 || (parseFloat(getComputedStyle(el).fontSize) >= 18.6 && Number(getComputedStyle(el).fontWeight) >= 700)
      if (ratio < (big ? 3 : 4.5)) out.push(`low contrast ${ratio.toFixed(1)}: ${name(el)}`)
    }
    if (document.body.innerText.includes('\u2014')) out.push('em dash on the screen')
    return [...new Set(out)]
  }, MIN_TARGET)
}

export function createWalker(page, { dir, viewport = LANDSCAPE, sizes = [viewport], wrongEvery = 3 }) {
  mkdirSync(dir, { recursive: true })
  const w = {
    page, dir, viewport, issues: [], shots: 0, seconds: 0, label: 'lesson', turned: false, asked: 0, wrong: 0,
    note: text => { const line = `${w.label}: ${text}`; if (!w.issues.includes(line)) w.issues.push(line) },
    // A made-up child: reads new words at about 80 a minute, thinks before an answer.
    read: async () => { w.seconds += await newWords(page) / 80 * 60 },
    think: s => { w.seconds += s },
    missThis: () => { w.asked++; const miss = wrongEvery > 0 && w.asked % wrongEvery === 2; if (miss) w.wrong++; return miss },
    snap: async name => {
      await page.waitForTimeout(350)
      await w.read()
      w.shots++
      const file = `${dir}/${w.label.replace(/\W+/g, '-')}-${String(w.shots).padStart(2, '0')}-${name.replace(/\W+/g, '-')}`
      for (const [i, size] of sizes.entries()) {
        if (sizes.length > 1) { await page.setViewportSize(size); await page.waitForTimeout(120) }
        for (const issue of await audit(page)) w.note(`[${name}${sizes.length > 1 ? ` ${size.width}` : ''}] ${issue}`)
        await page.screenshot({ path: `${file}${i ? `-${size.width}` : ''}.png` })
      }
      if (sizes.length > 1) await page.setViewportSize(sizes[0])
    },
    tap: async (locator, seconds = 1.2, force = false) => { w.seconds += seconds; await locator.first().tap({ timeout: 6000, force }) },
    // Turn the iPad once in the middle of a lesson and make sure nothing is lost.
    turn: async () => {
      if (w.turned) return
      w.turned = true
      const before = await page.evaluate(() => document.body.innerText.length)
      await page.setViewportSize({ width: viewport.height, height: viewport.width })
      await w.snap('turned')
      await page.setViewportSize(viewport); await page.waitForTimeout(200)
      const after = await page.evaluate(() => document.body.innerText.length)
      if (Math.abs(before - after) > 40) w.note(`turning the iPad changed the screen text (${before} to ${after} letters)`)
    },
    // The button that moves on must be on the screen without hunting for it.
    onScreen: async (locator, what) => {
      const box = await locator.first().boundingBox()
      const { height } = page.viewportSize()
      if (!box || box.y < -1 || box.y + box.height > height + 1) w.note(`${what} is off the screen until he scrolls`)
    },
  }
  return w
}

// Start, or the button that goes on with a lesson he left (WelcomeBack.jsx).
const begin = page => page.getByRole('button', { name: /^(Start|Keep going|Let.s go.*)$/ })
// The players of practice lessons take { upTo }: stop after that many answers,
// with the lesson still open (tests/resume-browser.mjs leaves there).
const button = (page, name, exact = true) => page.getByRole('button', { name, exact })
const keys = async (w, value) => {
  for (const ch of String(value)) await w.tap(button(w.page, ch), 0.7)
  await w.tap(button(w.page, 'Check answer'), 0.7)
}

/* ---------- Math Facts ---------- */
async function readFact(page) {
  const texts = await page.getByTestId('answer').locator('xpath=..').locator('> span').allInnerTexts()
  const [a, op, b, , d] = texts.map(t => t.trim())
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return op === '+' ? a - -b : a - b
  throw new Error(`cannot read the fact ${texts.join(' ')} ${d}`)
}
async function playMathFacts(w, content, { upTo = 80 } = {}) {
  const { page } = w
  await w.snap('intro')
  await w.tap(begin(page))
  await w.snap('first question')
  for (let i = 0; i < 80; i++) {
    if (i >= upTo) return
    if (await page.getByRole('heading', { name: 'Set complete!' }).count()) break
    const right = await readFact(page)
    w.think(4)
    if (i < 20 && w.missThis()) {
      await keys(w, right === 9 ? 8 : right + 1)
      if (w.wrong === 1) await w.snap('wrong answer')
      if (!(await page.getByText(`It’s ${right}.`, { exact: false }).count())) w.note(`the miss did not show ${right}`)
      await w.tap(button(page, 'Got it'))
    } else { await keys(w, right); if (i === 2) await w.turn() }
    await page.waitForTimeout(40)
  }
  await page.getByRole('heading', { name: 'Set complete!' }).waitFor({ timeout: 5000 })
  await w.snap('results')
}

/* ---------- Skill practice (also check-up ladders) ---------- */
export async function answerProblem(w, item, miss) {
  const { page } = w
  const type = item.answerType
  if (type === 'number' || type === 'money') return keys(w, miss ? (item.answer === 1 ? 2 : item.answer + 1) : item.answer)
  if (type === 'time') {
    const { hour, minute } = item.answer
    const say = miss ? hour % 12 + 1 : hour
    await keys(w, `${say}${String(minute).padStart(2, '0')}`)
    // "1 0 5" reads as 10:5_ at first; the first check turns it into 1:05.
    if (say === 1 && minute < 30) await w.tap(button(page, 'Check answer'), 0.7)
    return undefined
  }
  if (type === 'choice') return w.tap(page.getByTestId('choice').nth(miss ? (item.answer + 1) % item.choices.length : item.answer), 2)
  if (type === 'compare') return w.tap(button(page, { '<': 'less than', '=': 'equal to', '>': 'greater than' }[miss ? { '<': '>', '=': '<', '>': '<' }[item.answer] : item.answer]), 2)
  if (type === 'order') {
    const pool = page.getByTestId('order-pool')
    const texts = item.answer.map(v => item.choices.find(c => c.value === v).text)
    if (miss) texts.reverse()
    for (const t of texts) await w.tap(pool.getByRole('button', { name: t, exact: true }), 2)
    return w.tap(button(page, 'Check'))
  }
  throw new Error(`no way to answer ${type}`)
}
async function playSkill(w, content, { upTo = 60 } = {}) {
  const { page } = w
  await w.snap('intro')
  await w.tap(begin(page))
  for (let i = 0; i < 60; i++) {
    if (i >= upTo) return
    if (await page.getByRole('heading', { name: 'Set complete!' }).count()) break
    const item = await prop(page.getByTestId('prompt'), 'item')
    const returning = await page.getByTestId('again').count()
    const miss = !returning && w.missThis()
    if (i < 4) await w.snap(`problem ${i + 1}`); else await w.read()
    w.think(8)
    await answerProblem(w, item, miss)
    if (i === 3) await page.waitForTimeout(100)
    if (miss) {
      await page.getByTestId('feedback').waitFor()
      await w.snap(`miss ${w.wrong}`)
      const next = button(page, 'Got it')
      await w.onScreen(next, 'Got it')
      await w.tap(next)
    } else { await page.waitForTimeout(1100); if (i === 4 && !(await page.getByRole('heading', { name: 'Set complete!' }).count())) await w.turn() }
  }
  await page.getByRole('heading', { name: 'Set complete!' }).waitFor({ timeout: 5000 })
  await w.snap('results')
}

/* ---------- Kid visual lessons ---------- */
const next = page => page.getByTestId('kid-next')
const unlocked = async page => (await next(page).getAttribute('data-locked')) === 'no'

export const WIDGET_PLAYERS = {
  'ten-frame': async (w, step) => {
    const { page } = w, g = step.goal
    const filled = () => page.locator('[data-cell]:not([data-filled=""])').count()
    if (!g) return
    const want = g.type === 'total' ? g.value : (g.a || 0) + (g.b || 0)
    for (let i = 0; i < 25 && (await filled()) !== want; i++) {
      const now = await filled()
      await w.tap(now < want ? page.locator('[data-cell][data-filled=""][tabindex="0"]') : page.locator('[data-cell]:not([data-filled=""])[tabindex="0"]').last(), 1.2)
    }
  },
  'number-bond': async (w, step) => {
    const { page } = w, p = step.props
    const answer = p.missing === 'whole' || p.missing === undefined ? p.whole ?? p.parts[0] + p.parts[1] : p.parts[p.missing]
    const options = page.getByRole('group', { name: 'Pick the missing number' }).getByRole('button')
    const texts = await options.allInnerTexts()
    await w.tap(options.nth(texts.findIndex(t => Number(t) !== answer)), 3)
    await w.snap('bond wrong')
    await w.tap(page.getByRole('group', { name: 'Pick the missing number' }).getByRole('button', { name: String(answer), exact: true }), 3)
  },
  'number-line': async (w, step) => {
    const { page } = w, p = step.props
    if (!step.goal) return
    let left = step.goal.value - p.start
    for (const jump of [...p.jumps].sort((a, b) => b - a)) for (; left >= jump; left -= jump) await w.tap(button(page, `hop forward ${jump}`), 1.5)
    for (const jump of [...p.jumps].sort((a, b) => b - a)) for (; -left >= jump; left += jump) await w.tap(button(page, `hop back ${jump}`), 1.5)
  },
  'place-value-chart': async (w, step) => {
    const { page } = w, g = step.goal
    if (!g) return
    const want = g.type === 'expanded' ? g.parts.reduce((sum, n) => sum + n, 0) : g.value
    for (const [place, size] of [['hundred', 100], ['ten', 10], ['one', 1]]) {
      const digit = Math.floor(want / size) % 10
      const now = async () => Number(await page.locator(`[data-place=${place}s]`).innerText())
      for (let i = 0; i < 10 && (await now()) !== digit; i++) await w.tap(button(page, `one ${(await now()) < digit ? 'more' : 'less'} ${place}`), 1)
    }
  },
  'compare-numbers': async (w, step) => {
    const { page } = w, { a, b } = step.props
    const right = a > b ? '>' : a < b ? '<' : '='
    await w.tap(page.locator(`button[data-symbol="${right === '>' ? '<' : '>'}"]`), 3); await w.snap('compare miss')
    await w.tap(page.locator(`button[data-symbol="${right}"]`), 2)
  },
  'fact-family': async w => {
    const cards = w.page.getByRole('group', { name: 'Facts' }).getByRole('button')
    for (let i = 0; i < 6 && await cards.count(); i++) await w.tap(cards.first(), 2)
  },
  'base-ten-blocks': async (w, step) => {
    const { page } = w, g = step.goal
    if (!g) return
    if (g.type === 'value') {
      for (let i = 0; i < Math.floor(g.value / 10); i++) await w.tap(button(page, '+ ten'), 1)
      for (let i = 0; i < g.value % 10; i++) await w.tap(button(page, '+ one'), 1)
    } else {
      await w.tap(button(page, 'Put them together'), 3)
      await page.waitForTimeout(600)
      if (g.type === 'regrouped') { await w.snap('put together'); await w.tap(button(page, 'Trade 10 ones for 1 ten'), 3); await page.waitForTimeout(1400) }
    }
  },
  counters: async (w, step) => {
    for (let i = 0; i < (step.goal?.value || 0); i++) await w.tap(w.page.locator('[data-counter][data-crossed=no]'), 1.2)
  },
  'proof-finder': async (w, step) => {
    const { page } = w, p = step.props
    if (p.mode === 'sort') {
      for (const [i, s] of p.statements.entries()) {
        await w.read(); w.think(4)
        const right = s.inText ? 'in' : 'out'
        if (i === 1) {
          const wrong = right === 'in' ? 'out' : 'in'
          await w.tap(page.locator(`button[data-bin=${wrong}]`)); await w.snap('sort miss')
          await w.tap(page.locator(`button[data-bin=${wrong}]`)); await w.snap('sort second miss')
        }
        await w.tap(page.locator(`button[data-bin=${right}]`))
        if (i === 0) await w.snap('sort right')
      }
      return
    }
    for (const [i, q] of p.questions.entries()) {
      await w.read(); w.think(6)
      const proof = [].concat(q.proof)
      if (i === 1) {
        const wrong = p.sentences.findIndex((_, k) => !proof.includes(k))
        await w.tap(page.locator(`[data-sentence="${wrong}"]`)); await w.snap('proof miss')
        await w.tap(page.locator(`[data-sentence="${wrong}"]`)); await w.snap('proof second miss')
      }
      await w.tap(page.locator(`[data-sentence="${proof[0]}"]`))
      if (i === 0) await w.snap('proof right')
    }
  },
  'sort-bins': async (w, step) => {
    const { page } = w, p = step.props
    for (const [i, c] of p.cards.entries()) {
      w.think(3)
      await w.tap(page.locator(`button[data-card="${i}"]`))
      if (i === 1) { await w.tap(page.locator(`button[data-bin="${p.bins.find(b => b.id !== c.bin).id}"]`)); await w.snap('box miss') }
      await w.tap(page.locator(`button[data-bin="${c.bin}"]`))
    }
  },
  'social-sort': async (w, step) => {
    const { page } = w, p = step.props
    for (const [i, c] of p.items.entries()) {
      w.think(3)
      if (i === 1) { await w.tap(page.locator(`button[data-bin="${p.bins.find(b => b.id !== c.bin).id}"]`)); await w.snap('bin miss') }
      await w.tap(page.locator(`button[data-bin="${c.bin}"]`))
    }
  },
  'change-matter': async w => {
    const { page } = w
    const actions = page.locator('button[data-action]')
    for (let a = 0; a < await actions.count(); a++) {
      await w.tap(actions.nth(a), 2)
      for (let q = 0; q < 2 && await page.getByTestId('matter-question').count(); q++) {
        w.think(4)
        await w.read()
        const asked = await page.getByTestId('matter-question').innerText()
        const miss = a === 0 && q === 0
        if (miss) { await w.tap(page.locator('button[data-answer=no]')); await w.snap('matter miss') }
        await w.tap(page.locator('button[data-answer=yes]'))
        // "Can it go back?" is sometimes no: then yes only wiggles.
        if (await page.getByText('Hmm, think again', { exact: false }).count()) await w.tap(page.locator('button[data-answer=no]'))
        await page.waitForTimeout(80)
        if (await page.getByTestId('matter-question').count() && (await page.getByTestId('matter-question').innerText()) === asked) w.note(`stuck on ${asked}`)
      }
    }
  },
  'map-explorer': async (w, step) => {
    const { page } = w, p = step.props
    const hit = t => (t.startsWith('compass:') ? `[data-hit="${t}"]` : t === 'title' ? '[data-hit=title]' : t === 'compass' ? '[data-hit="compass"], [data-hit^="compass"]' : t.startsWith('kind:') ? `svg [data-hit="place:${t.slice(5)}"]` : `svg [data-hit="place:${t}"]`)
    for (const [i, t] of p.tasks.entries()) {
      w.think(4)
      if (i === 1) { await w.tap(page.locator(t.target === 'title' ? '[data-hit="place:school"]' : '[data-hit=title]')); await w.snap('map miss') }
      const target = t.target === 'legend' ? page.getByTestId('map-legend').getByRole('button', { name: 'Legend' }) : page.locator(hit(t.target))
      await w.tap(target)
      await page.waitForTimeout(120)
    }
  },
  'world-map': async (w, step) => {
    const { page } = w, p = step.props
    const ids = p.mode === 'find' ? p.targets : step.goal.ids
    for (const [i, id] of ids.entries()) {
      w.think(2)
      if (p.mode === 'find' && i === 1) { await tapRegion(w, ids[0]); await w.snap('world miss') }
      await tapRegion(w, id)
      await page.waitForTimeout(80)
    }
  },
}
// A map region is a wide odd shape: tap a point that really belongs to it.
async function tapRegion(w, id) {
  const point = await w.page.evaluate(id => {
    const els = [...document.querySelectorAll(`[data-region="${id}"], [data-hit-circle="${id}"]`)]
    for (const el of els) el.scrollIntoView({ block: 'nearest' })
    for (const el of els) {
      const r = el.getBoundingClientRect()
      for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
        const x = r.left + r.width * i / 12, y = r.top + r.height * j / 12
        const top = document.elementFromPoint(x, y)
        if (top && els.includes(top) && top === document.elementFromPoint(x + 8, y) && top === document.elementFromPoint(x - 8, y)) return { x, y }
      }
    }
    return null
  }, id)
  if (!point) { w.note(`no place to tap ${id}`); return }
  w.seconds += 1.5
  await w.page.touchscreen.tap(point.x, point.y)
}

async function playVisual(w, content, { log = true, upTo = Infinity } = {}) {
  const { page } = w
  await page.getByTestId('kid-lesson').waitFor()
  await page.evaluate(() => { window.__spoken = [] }) // only what this lesson says counts
  const spoken = () => page.evaluate(() => (window.__spoken || []).splice(0))
  for (let i = 0; i < 40; i++) {
    const at = Number(await page.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow'))
    const last = at === Number(await page.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuemax'))
    if (at > upTo) return
    const step = await prop(page.locator('[data-testid=kid-lesson] main .flex-1 > :last-child'), 'step')
    await w.snap(`step ${at} ${step.widget || step.type}`)
    await w.onScreen(next(page), 'Next')
    if (!(await unlocked(page))) {
      await w.tap(next(page), 1, true); await page.waitForTimeout(100) // too early on purpose
      if (!(await page.locator('footer p').innerText()).trim()) w.note(`step ${at}: a locked Next says nothing`)
    }
    if (step.type === 'quiz') {
      w.think(5)
      if (w.missThis()) {
        await w.tap(page.locator(`button[data-choice="${(step.answer + 1) % step.choices.length}"]`), 2); await w.snap(`step ${at} miss`)
        if (/^Not quite\. Try again!$/.test((await page.locator('[data-testid=kid-lesson] main [aria-live=polite]').last().innerText()).trim())) w.note(`step ${at}: a wrong answer gives no help`)
      }
      await w.tap(page.locator(`button[data-choice="${step.answer}"]`), 2)
      await w.snap(`step ${at} right`)
    } else if (step.type === 'number') {
      w.think(8)
      await w.onScreen(button(page, 'Check answer'), 'the keypad')
      if (w.missThis()) { await keys(w, step.answer + 1); await w.snap(`step ${at} miss`); await keys(w, step.answer + 1); await w.snap(`step ${at} second miss`) }
      await keys(w, step.answer)
      await w.snap(`step ${at} right`)
    } else if (step.type === 'widget') {
      const play = WIDGET_PLAYERS[step.widget]
      if (!play) throw new Error(`no player for the widget ${step.widget}`)
      w.think(3)
      await play(w, step)
      await w.snap(`step ${at} done`)
    } else if (step.type === 'activity' && log && await page.getByTestId('investigation-open').count()) {
      await w.tap(page.getByTestId('investigation-open'))
      await w.tap(button(page, 'Save my log')) // empty on purpose
      await w.snap('science log')
      await page.getByLabel('What happened?').fill('It got wet.')
      await w.tap(button(page, 'Save my log'))
      await page.getByTestId('investigation-saved').waitFor()
      await w.snap('science log saved')
    }
    if (String(step.skill || '').startsWith('gram.') && await page.locator('main').getByRole('button', { name: 'Hear it', exact: true }).count()) w.note(`step ${at}: a grammar question can be read out loud`)
    if (content?.unit === 'Reading Detective' && (await spoken()).length) w.note(`step ${at}: a reading lesson spoke out loud`)
    if (!(await unlocked(page))) throw new Error(`step ${at} (${step.widget || step.type}) never unlocked Next`)
    if (at === 3) await w.turn()
    if (at === 4) { // back and forward again must not lock him out
      await w.tap(button(page, 'Back')); await page.waitForTimeout(80); await w.tap(next(page)); await page.waitForTimeout(80)
      if (!(await unlocked(page))) w.note('going back and forward locked a finished step')
    }
    await w.tap(next(page))
    if (last) break
    await page.waitForTimeout(100)
  }
  await page.getByTestId('kid-celebration').waitFor()
  await w.snap('celebration')
}

/* ---------- Reading passages ---------- */
export async function answerReading(w, question, miss) {
  const { page } = w
  const pick = async i => { await w.tap(page.locator('main button:not([data-hear-word])').nth(i), 2); await w.tap(button(page, 'Check')) }
  if (question.type === 'choice' || question.type === 'vocab_context') return pick(miss ? (question.answer + 1) % question.choices.length : question.answer)
  if (question.type === 'in_text') { const order = ['yes', 'no', 'not_said'], i = order.indexOf(question.answer); return pick(miss ? (i + 1) % 3 : i) }
  if (question.type === 'find_evidence') {
    const ids = [].concat(question.answer)
    const all = await page.locator('main [data-sentence]').evaluateAll(els => els.map(e => e.getAttribute('data-sentence')))
    await w.tap(page.locator(`main [data-sentence="${miss ? all.find(id => !ids.includes(id)) : ids[0]}"]`), 3)
    return w.tap(button(page, 'Check'))
  }
  if (question.type === 'sequence') {
    const items = miss ? question.items.slice().reverse() : question.items
    for (const t of items) await w.tap(page.locator('main').getByRole('button', { name: t, exact: true }), 2.5)
    return w.tap(button(page, 'Check'))
  }
  throw new Error(`no way to answer ${question.type}`)
}
async function readPassage(w) {
  const { page } = w
  await w.snap('passage')
  const finished = button(page, 'I finished reading')
  if (await finished.isEnabled()) w.note('I finished reading is not locked')
  await page.mouse.wheel(0, 600); await w.snap('passage lower')
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.innerText.includes('I finished reading') && !b.disabled), null, { timeout: 25000 })
  await w.tap(finished)
}
// The proof coach after a first miss (Coach.jsx): he taps the right sentence
// for the first question, and wrong ones until it is shown for the others.
async function coach(w, q, i, m) {
  const { page } = w
  const hunt = page.getByTestId('coach-hunt')
  if (!(await hunt.count())) return
  if (await page.getByTestId('reveal').count()) w.note(`question ${i + 1}: the answer is shown on a first miss`)
  w.think(15)
  const proof = [].concat(q.evidence)
  const all = await hunt.locator('[data-sentence]').evaluateAll(els => els.map(e => e.getAttribute('data-sentence')))
  const taps = i === 0 ? [proof[0]] : [...all.filter(id => !proof.includes(id)).slice(0, 3)]
  for (const id of taps) { await w.tap(hunt.locator(`[data-sentence="${id}"]`), 4); await page.waitForTimeout(100) }
  await w.snap(`question ${i + 1} miss ${m + 1} coach`)
}
// A chapter after the first: questions about earlier (one of them missed), then the story so far.
async function beforeYouRead(w) {
  const { page } = w
  await page.getByTestId('before-you-read').or(button(page, 'I finished reading')).first().waitFor()
  for (let i = 0; await page.getByTestId('before-you-read').count(); i++) {
    await w.snap(`before you read ${i + 1}`)
    const q = await prop(page.locator('main').getByRole('button', { name: 'Check' }), 'question') ?? await prop(page.locator('main h1 ~ * button'), 'question')
    w.think(6)
    if (i === 1) { await answerReading(w, q, true); await w.snap('the story so far, to check'); await w.tap(button(page, 'Back to the question')) }
    await answerReading(w, q, false)
    await w.tap(button(page, 'Next')); await page.waitForTimeout(150)
  }
  if (await page.getByTestId('story-so-far').count()) { await w.snap('story so far'); await w.tap(button(page, /^Read Chapter/)) }
}
async function playReading(w) {
  const { page } = w
  await beforeYouRead(w)
  await readPassage(w)
  for (let i = 0; i < 12; i++) {
    if (await page.getByTestId('stars').count()) break
    await w.snap(`question ${i + 1}`)
    if (await page.locator('#short-response').count()) {
      await page.locator('#short-response').fill('Happy because Mom smiled.'); w.think(40)
      await w.snap(`question ${i + 1} typed`)
      await w.tap(button(page, 'Save')); await page.waitForTimeout(150); continue
    }
    const question = await prop(page.locator('main h1 ~ * button:not([data-hear-word]), main [data-sentence]'), 'question') ?? await prop(page.locator('main').getByRole('button', { name: 'Check' }), 'question')
    const q = question ?? await findEvidenceQuestion(w)
    w.think(6)
    if (i === 1 && await button(page, 'Look back', false).count()) { await w.tap(button(page, 'Look back', false)); await w.snap('look back'); await w.tap(button(page, 'Back to the question')) }
    const style = i === 0 ? 1 : i === 3 ? 2 : 0 // first question: one miss; fourth: two misses
    for (let m = 0; m < style; m++) {
      if (await button(page, 'Next').count()) break // "It does not say" explains after one miss
      if (m === 1 && q.type !== 'sequence') { // a second, different wrong pick
        const wrong2 = { ...q }
        if (q.choices) { await w.tap(page.locator('main button:not([data-hear-word])').nth((q.answer + 2) % q.choices.length)); await w.tap(button(page, 'Check')) }
        else if (q.type === 'in_text') { await w.tap(page.locator('main button:not([data-hear-word])').nth((['yes', 'no', 'not_said'].indexOf(wrong2.answer) + 2) % 3)); await w.tap(button(page, 'Check')) }
        else break
      } else await answerReading(w, q, true)
      await page.waitForTimeout(200)
      await w.snap(`question ${i + 1} miss ${m + 1}`)
      await coach(w, q, i, m)
      const back = button(page, 'Back to the question')
      if (await back.count()) { await w.tap(back); await page.waitForTimeout(100); await w.snap(`question ${i + 1} try again`) }
    }
    if (!(await button(page, 'Next').count())) await answerReading(w, q, false)
    await button(page, 'Next').waitFor()
    await w.snap(`question ${i + 1} answered`)
    await w.onScreen(button(page, 'Next'), 'Next')
    if (i === 1) await w.turn()
    await w.tap(button(page, 'Next')); await page.waitForTimeout(150)
  }
  await page.getByTestId('stars').waitFor()
  await w.snap('results')
}
let passageContent = null
async function findEvidenceQuestion(w) {
  const prompt = (await w.page.locator('main h1').innerText()).trim()
  return passageContent?.questions.find(q => q.prompt === prompt) ?? null
}

/* ---------- Word work ---------- */
async function playWords(w, content, { upTo = 90 } = {}) {
  const { page } = w
  await w.snap('intro')
  await w.tap(begin(page))
  let seen = ''
  for (let i = 0; i < 90; i++) {
    if (i >= upTo) return
    if (await page.getByTestId('stars').count()) break
    const main = page.locator('main')
    const activity = await prop(main, 'activity')
    const step = await prop(main, 'step')
    const kind = activity?.kind ?? (step?.tiles ? 'build' : step?.choices ? 'context' : step?.base ? 'word_parts' : step?.words ? 'abc_order' : 'spell')
    const first = kind !== seen; seen = kind
    if (first) await w.snap(kind); else await w.read()
    const isNext = async () => { await page.waitForTimeout(120); await w.tap(page.getByTestId('next')); await page.waitForTimeout(120) }
    if (kind === 'sort') {
      for (const [k, card] of activity.items.entries()) {
        w.think(1.5)
        const el = main.locator(`button[data-card="${card.word}"]`)
        if (k === 0) { await w.tap(main.locator('button[data-bin]').first()) } // the box first, by mistake
        await w.tap(el)
        if (k === 1) for (const _ of [1, 2]) { await w.tap(main.locator(`button[data-bin="${activity.bins.find(b => b.id !== card.bin).id}"]`)); await w.snap(`sort miss ${_}`) }
        else await w.tap(main.locator(`button[data-bin="${card.bin}"]`))
      }
      await w.snap('sort done'); await isNext()
    } else if (kind === 'match') {
      for (const [k, [a, b]] of activity.pairs.entries()) {
        w.think(2)
        if (k === 0) { await w.tap(main.locator(`button[data-left="${a}"]`)); await w.tap(main.locator(`button[data-right="${activity.pairs[1][1]}"]`)); await w.snap('match miss') }
        await w.tap(main.locator(`button[data-left="${a}"]`)); await w.tap(main.locator(`button[data-right="${b}"]`))
      }
      await w.snap('match done'); await isNext()
    } else if (kind === 'spell') {
      w.think(5)
      if (!(await page.getByTestId('keyboard').count())) { w.note('no voice: the word is shown instead'); await w.tap(button(page, 'Hide it')) }
      const miss = w.missThis()
      const word = miss ? `${step.word.slice(0, -1)}${step.word.endsWith('x') ? 'y' : 'x'}` : step.word
      for (const ch of word) await w.tap(page.getByTestId('keyboard').getByRole('button', { name: ch === "'" ? 'apostrophe' : ch, exact: true }), 0.9)
      if (first) { await w.snap('spelled'); await w.onScreen(page.getByTestId('check'), 'Check'); await w.turn() }
      await w.tap(page.getByTestId('check'))
      if (miss) { await page.getByTestId('feedback-oops').waitFor(); if (w.wrong < 3) await w.snap('spell miss'); await w.tap(page.getByTestId('next')); await page.waitForTimeout(120) }
      else await page.waitForTimeout(1050)
    } else if (kind === 'build') {
      w.think(4)
      const miss = w.missThis()
      const tiles = miss ? step.tiles.slice(0, -1) : step.tiles
      for (const t of tiles) await w.tap(page.getByTestId('tile-bank').locator(`button[data-tile="${t}"]:not([disabled])`))
      await w.tap(page.getByTestId('check'))
      if (first || miss) await w.snap(miss ? 'build miss' : 'build right')
      await isNext()
    } else if (kind === 'word_parts') {
      w.think(4)
      const miss = w.missThis()
      const texts = await main.locator('button[data-choice]').allInnerTexts()
      const right = texts.indexOf(step.result)
      await w.tap(main.locator(`button[data-choice="${miss ? (right + 1) % texts.length : right}"]`)); await w.snap(miss ? 'parts miss' : 'parts built'); await isNext()
      w.think(4)
      await w.tap(main.locator(`button[data-choice="${step.meaning_answer}"]`)); await w.snap('parts meaning'); await isNext()
    } else if (kind === 'context') {
      w.think(5)
      const miss = w.missThis()
      await w.tap(main.locator(`button[data-choice="${miss ? (step.answer + 1) % step.choices.length : step.answer}"]`)); await w.snap(miss ? 'context miss' : 'context right'); await isNext()
    } else if (kind === 'abc_order') {
      for (const [k, word] of step.answer.entries()) {
        w.think(3)
        if (first && k === 0) { await w.tap(main.locator(`button[data-word="${step.answer[1]}"]`)); await w.snap('abc miss') }
        await w.tap(main.locator(`button[data-word="${word}"]`))
      }
      await w.snap('abc done'); await isNext()
    } else throw new Error(`no way to play ${kind}`)
  }
  await page.getByTestId('stars').waitFor()
  await w.snap('results')
}

/* ---------- Quiz games (grammar, science and social practice, Spanish) ---------- */
// from: the question he comes back to.  gentle: only the misses missThis() asks for.
async function playQuiz(w, content, { from = 0, upTo = Infinity, gentle = false } = {}) {
  const { page } = w
  await begin(page).or(page.locator('.max-w-xl, .max-w-md')).first().waitFor()
  const inApp = await begin(page).count()
  if (inApp) { await w.snap('intro'); await w.tap(begin(page)) }
  const kinds = new Set()
  for (const [i, q] of content.questions.entries()) {
    if (i < from) continue
    if (i - from >= upTo) return
    await page.waitForTimeout(500)
    const first = !kinds.has(q.type); kinds.add(q.type)
    await w.snap(`question ${i + 1} ${q.type}`)
    w.think(5)
    const miss = gentle ? w.missThis() : first || w.missThis()
    const go = () => page.getByRole('button', { name: 'Next', exact: true })
    const box = page.locator('.max-w-xl, .max-w-md').last()
    if (q.type === 'sentence-or-not' || q.type === 'true-or-not') {
      const labels = q.type === 'true-or-not' ? ['True', 'Not true'] : ['Yes, it is', 'No, not yet']
      const say = miss ? !q.answer : q.answer
      await w.tap(page.getByRole('button', { name: labels[say ? 0 : 1], exact: true }), 2)
    } else if (q.type === 'choose-word') {
      if (miss) { await w.tap(box.getByRole('button', { name: q.choices[(q.answer + 1) % q.choices.length], exact: true }), 2); await w.snap(`question ${i + 1} miss`) }
      await w.tap(box.getByRole('button', { name: q.choices[q.answer], exact: true }), 2)
    } else if (q.type === 'pick-one') {
      if (miss) { await w.tap(box.getByRole('button').nth((q.answer + 1) % q.choices.length), 2); await w.snap(`question ${i + 1} miss`) }
      if (!(await go().count())) await w.tap(box.getByRole('button').nth(q.answer), 2)
    } else if (q.type === 'fix-sentence') {
      const tokens = q.sentence.trim().split(/ +/)
      const sentence = page.locator('[aria-label="The sentence"]').getByRole('button')
      for (const [f, fix] of q.fixes.entries()) {
        const at = Number.isInteger(fix.at) ? fix.at : tokens.indexOf(fix.word)
        if (miss && !f) { const fine = tokens.findIndex((_, k) => !q.fixes.some(x => (Number.isInteger(x.at) ? x.at : tokens.indexOf(x.word)) === k)); await w.tap(sentence.nth(fine), 2); await w.snap(`question ${i + 1} miss`) }
        await w.tap(sentence.nth(at), 2)
        if (first && !f) await w.snap(`question ${i + 1} fixes`)
        await w.tap(page.locator('.mt-6').getByRole('button', { name: fix.fix, exact: true }), 2)
      }
    } else if (q.type === 'sort-words') {
      for (let k = 0; k < q.items.length; k++) {
        w.think(1)
        const word = (await box.locator('[aria-live=polite]').first().innerText()).trim()
        const item = q.items.find(x => x.word === word)
        const bin = name => box.locator('button').filter({ has: page.locator('span', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) })
        if (miss && !k) { await w.tap(bin(q.bins.find(b => b !== item.bin))); await w.snap(`question ${i + 1} miss`) }
        await w.tap(bin(item.bin)); await page.waitForTimeout(60)
      }
    } else if (q.type === 'word-order') {
      const tiles = page.locator('.min-h-12').getByRole('button')
      const order = miss ? [...q.words.slice(1), q.words[0]] : q.words
      const place = async list => { for (const word of list) await w.tap(tiles.filter({ hasText: new RegExp(`^${word.replace(/[.?!]/g, '\\$&')}$`) }), 1.5) }
      await place(order); await w.tap(page.getByRole('button', { name: /^Check/ }))
      if (miss) {
        await w.snap(`question ${i + 1} miss`)
        const placed = page.locator('.min-h-16.rounded-2xl').first().getByRole('button')
        while (await placed.count()) await w.tap(placed)
        await place(q.words); await w.tap(page.getByRole('button', { name: /^Check/ }))
      }
      await page.waitForTimeout(1000); continue
    } else if (q.type === 'match-up') {
      const cols = page.locator('.grid-cols-2 > .grid')
      const text = c => [c.emoji, c.label].filter(Boolean).join('\n')
      const right = async pair => { const all = await cols.nth(1).getByRole('button').allInnerTexts(); return cols.nth(1).getByRole('button').nth(all.findIndex(t => t.replace(/\s+/g, ' ') === text(pair.right).replace(/\s+/g, ' '))) }
      await w.tap(cols.nth(1).getByRole('button')) // the right side first, by mistake
      for (const [k, pair] of q.pairs.entries()) {
        w.think(2)
        await w.tap(cols.nth(0).getByRole('button').nth(k))
        if (miss && !k) { await w.tap(await right(q.pairs[1])); await w.snap(`question ${i + 1} miss`) }
        await w.tap(await right(pair))
      }
    } else if (q.type === 'put-in-order') {
      const cards = page.locator('.grid-cols-2').getByRole('button')
      for (const [k, item] of q.items.entries()) {
        w.think(2)
        if (miss && !k) { await w.tap(cards.filter({ hasText: q.items[1].label })); await w.snap(`question ${i + 1} miss`) }
        await w.tap(cards.filter({ hasText: item.label }))
      }
    } else { // Spanish rounds (tap-picture, listen-choose, match-pairs)
      throw new Error(`no way to play ${q.type}`)
    }
    await go().waitFor({ timeout: 4000 })
    await page.waitForTimeout(250)
    await w.snap(`question ${i + 1} answered`)
    await w.onScreen(go(), 'Next')
    if (i === 2) await w.turn()
    await w.tap(go())
  }
  await page.getByText('first try').or(page.getByText('Round done!')).first().waitFor({ timeout: 6000 })
  await w.snap('results')
}

/* ---------- Writing ---------- */
async function playWriting(w, content, { mode = 'typed' } = {}) {
  const { page } = w
  await w.snap('prompt')
  await w.tap(button(page, 'Plan it', false))
  await w.snap('plan')
  await page.locator('textarea').first().fill('my dog Biscuit'); w.think(30)
  await w.tap(button(page, 'Now write it', false))
  await w.snap('write on paper')
  if (mode === 'typed') {
    await w.tap(button(page, 'Type it instead', false))
    if (!(await button(page, 'done typing', false).isDisabled())) w.note('done typing is open with nothing typed')
    await page.locator('#writing-body').fill('My dog runs. My dog eats. My dog naps. My dog licks me!'); w.think(300)
    await w.snap('typed')
    await w.turn()
    if (!(await page.locator('#writing-body').inputValue())) w.note('turning the iPad lost his writing')
    await w.tap(button(page, 'done typing', false))
  } else { w.think(420); await w.turn(); await w.tap(button(page, 'I wrote it on paper', false)) }
  const boxes = page.locator('button[aria-pressed]')
  for (let i = 0; i < await boxes.count(); i++) await w.tap(boxes.nth(i), 3)
  await w.snap('check')
  await w.tap(button(page, 'All done', false))
  await page.getByRole('heading', { name: 'You did it, writer!' }).waitFor()
  await w.snap('done')
}

/* ---------- Mind Quest ---------- */
async function playCog(w, content, { upTo = 40 } = {}) {
  const { page } = w
  await w.snap('intro')
  await w.tap(begin(page))
  for (let i = 0; i < 40; i++) {
    if (i >= upTo) return
    if (await page.getByTestId('cog-score').count()) break
    if (i < 3) await w.snap(`puzzle ${i + 1}`); else await w.read()
    w.think(15)
    const answer = await page.getByTestId('cog-kind').evaluate(el => {
      let fiber = el[Object.keys(el).find(k => k.startsWith('__reactFiber$'))]
      for (; fiber; fiber = fiber.return) for (let hook = fiber.memoizedState; hook && typeof hook === 'object' && 'next' in hook; hook = hook.next) { const v = Array.isArray(hook.memoizedState) ? hook.memoizedState[0] : null; if (v?.current?.choices) return v.current.answer }
      return null
    })
    const miss = w.missThis()
    await w.tap(page.getByTestId('cog-choice').nth(miss ? (answer + 1) % 4 : answer), 2)
    await page.waitForTimeout(450)
    if (i < 3 || miss) await w.snap(`puzzle ${i + 1} ${miss ? 'miss' : 'right'}`)
    await w.onScreen(button(page, 'Next'), 'Next')
    if (i === 2) await w.turn()
    await w.tap(button(page, 'Next')); await page.waitForTimeout(80)
  }
  await page.getByTestId('cog-score').waitFor()
  await w.snap('results')
}

/* ---------- Typing ---------- */
async function playTyping(w, content, { from = 0, upTo = Infinity } = {}) {
  const { page } = w
  await w.snap('intro')
  await w.tap(begin(page))
  await page.waitForTimeout(80)
  if (!(await page.evaluate(() => document.activeElement?.tagName === 'INPUT'))) w.note('Start does not open the keyboard (the text box is not focused)')
  await w.snap('first line')
  let n = 0
  for (const line of content.lines) for (const ch of line) {
    if (++n <= from) continue
    if (n - from > upTo) return
    if (n % 9 === 0) { await page.keyboard.press('q'); if (n === 9) await w.snap('wrong key') }
    await page.keyboard.press(ch === ' ' ? 'Space' : ch); w.think(1.5)
    if (n === 20) await w.turn()
  }
  await page.getByTestId('typing-accuracy').waitFor()
  await w.snap('results')
}

/* ---------- Check-ups ---------- */
// stopAfterPart: leave at the first break (the caller comes back later).
async function playCheckup(w, content, { stopAfterPart = false, right = () => true } = {}) {
  const { page } = w
  await page.getByTestId('checkpoint-intro').waitFor()
  await w.snap('intro')
  await w.tap(page.getByRole('button', { name: /^(Start|Keep going)$/ }))
  const seen = new Set()
  for (let i = 0; i < 220; i++) {
    await page.waitForTimeout(80)
    if (await page.getByTestId('checkpoint-end').count()) break
    if (await page.getByTestId('checkpoint-break').count()) {
      await w.snap('break')
      if (stopAfterPart) { await w.tap(button(page, 'Stop for now', false).last()); return 'stopped' }
      await w.tap(button(page, 'Keep going')); continue
    }
    if (await page.getByTestId('got-it').count()) { await page.getByTestId('got-it').waitFor({ state: 'detached' }); continue }
    if (await button(page, 'I finished reading').count()) { await readPassage(w); continue }
    const title = await page.getByTestId('section-title').innerText().catch(() => '')
    const fresh = !seen.has(title); seen.add(title)
    if (await page.getByTestId('survey').count()) {
      await w.snap(`survey ${i}`)
      if (i % 2) await w.tap(page.getByTestId('survey-choice').nth(1)) // change his mind
      await w.tap(page.getByTestId('survey-choice').first(), 3)
      await w.tap(button(page, 'Next')); continue
    }
    if (fresh) await w.snap(title); else await w.read()
    if (await page.getByTestId('fact').count()) {
      w.think(4)
      const f = await readFact(page)
      await keys(w, right(title, i) ? f : f === 9 ? 8 : f + 1)
    } else if (await page.getByTestId('ladder').count()) {
      const item = await prop(page.getByTestId('prompt'), 'item')
      w.think(9)
      await answerProblem(w, item, !right(title, i))
    } else if (await page.getByTestId('reading-question').count()) {
      const main = page.getByTestId('reading-question')
      const type = await main.getAttribute('data-type')
      await w.snap(`reading ${i} ${type}`)
      w.think(6)
      const q = type === 'find_evidence' ? await evidenceFromFiber(page) : await prop(main.locator('button:not([data-hear-word])').last(), 'question')
      await answerReading(w, q, !right(title, i))
    }
  }
  await page.getByTestId('checkpoint-end').waitFor()
  await w.snap('end')
  return 'finished'
}
// The question a find_evidence screen asks is a local in ReadingSection: look it up by its prompt.
async function evidenceFromFiber(page) {
  const prompt = (await page.locator('main h1').innerText()).trim()
  return page.evaluate(async prompt => {
    for (const n of ['03', '18', '40']) {
      const c = await (await fetch(`/content/reading-2/lesson_${n}.json`)).json()
      const q = c.questions.find(x => x.prompt === prompt)
      if (q) return q
    }
    return null
  }, prompt)
}

export const PLAYERS = {
  math_practice: playMathFacts,
  skill_practice: playSkill,
  visual: playVisual,
  reading_passage: async (w, content) => { passageContent = content; await playReading(w) },
  word_work: playWords,
  quiz_game: playQuiz,
  writing_prompt: playWriting,
  cog_practice: playCog,
  typing_practice: playTyping,
  checkpoint: playCheckup,
}

// A tab like the iPad's: touch, nothing from the internet, a voice that only
// writes down what it would say (window.__spoken), and every error kept.
export async function kidPage(browser, viewport = LANDSCAPE, isMobile = false) {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile, deviceScaleFactor: 1 })
  await context.route('**/*', route => (['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || /^(blob|data):/.test(route.request().url()) ? route.continue() : route.abort()))
  await context.addInitScript(() => {
    window.__spoken = []
    const synth = { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices: () => [{ lang: 'en-US', name: 'Test' }], addEventListener() {}, removeEventListener() {} }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
    window.SpeechSynthesisUtterance = function (text) { this.text = text }
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(`page error: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`) })
  return { context, page, errors }
}
