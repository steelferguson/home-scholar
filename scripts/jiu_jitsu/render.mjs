// Authoring check: draw every step of one or more move files as a contact
// sheet (the step's own view, the other side and a top view) and list pose
// problems. usage: node scripts/jiu_jitsu/render.mjs out.png moves/a.json [...]
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { frameFor, poseProblems } from '../../src/lib/grapple/rig.js'
import { sceneSvg } from '../../src/lib/grapple/scene.js'

// --blind draws only the lesson view of each step, large and with no words,
// for testing whether a picture explains itself.
const args = process.argv.slice(2)
const blind = args.includes('--blind')
const [out, ...files] = args.filter(a => a !== '--blind')
const W = blind ? 760 : 520, H = blind ? 500 : 380
let rows = '', count = 0, problems = 0
for (const file of files) {
  const move = JSON.parse(readFileSync(file, 'utf8'))
  const frame = frameFor(move.steps)
  move.steps.forEach((step, i) => {
    const view = step.view || move.view || { az: -90, el: 18 }
    const issues = Object.entries(step.figures || {}).flatMap(([who, pose]) => poseProblems(pose).map(p => `${who}: ${p}`))
    problems += issues.length
    if (issues.length) console.log(`${move.id} step ${i + 1}: ${issues.join('; ')}`)
    const views = blind ? [view] : [view, { az: view.az + 180, el: view.el }, { az: view.az, el: 80 }]
    const cells = views.map((v, n) => `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${sceneSvg(step, { view: v, steps: move.steps, frame, width: W, height: H, ghost: n === 0 ? step.ghost : null })}</svg>`).join('')
    const marks = (step.marks || []).map((m, n) => `${n + 1}. ${m.label}`).join(' | ')
    rows += blind ? `<div class="row"><p><b>Picture ${count + 1}</b></p>${cells}</div>`
      : `<div class="row"><p><b>${move.id} ${i + 1}: ${step.title || ''}</b> ${step.cue || ''} <i>${marks}</i> <span>${issues.join('; ')}</span></p>${cells}</div>`
    count++
  })
}
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:8px;font:14px system-ui;background:#fff}p{margin:2px 0}svg{border:1px solid #ddd;margin-right:4px}span{color:#b91c1c;font-weight:700}.row{margin-bottom:6px}</style>${rows}`
const htmlPath = resolve(out.replace(/\.png$/, '.html'))
writeFileSync(htmlPath, html)
// Chrome gets its own throwaway profile, removed when the shot is done.
const profile = mkdtempSync(join(tmpdir(), 'grapple-render-'))
try {
  execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`,
    `--screenshot=${resolve(out)}`, `--window-size=${blind ? W + 40 : W * 3 + 40},${count * (H + 34) + 20}`, `file://${htmlPath}`], { stdio: 'ignore', timeout: 120000 })
} finally { rmSync(profile, { recursive: true, force: true }) }
console.log(`${count} steps, ${problems} problems -> ${out}`)
