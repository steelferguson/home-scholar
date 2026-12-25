// One step of a move -> SVG markup: the mat, both figures, arrows and
// numbered marks. Pure, so the widget and the authoring renderer share it.
import { sceneShapes, shapesToSvg, project, resolvePoint, boundsFor, frameFor, solve, camera, BODY } from './rig.js'

const r1 = v => Math.round(v * 10) / 10

// The part of the view a step shows: the step's own figures and arrows, as
// large as they fit (blind tests: figures drawn small in a frame sized for the
// whole move were the biggest loss), or, when the step carries
// `zoom: { at, r }`, a close-up of radius r meters around a point or body
// part (a grip, crossed wrists).
export function stepBox(step, view, body = BODY) {
  const solved = Object.fromEntries(Object.entries(step.figures || {}).filter(([, pose]) => pose?.pelvis && pose?.chest).map(([who, pose]) => [who, solve(pose, body)]))
  const cam = camera(view)
  const zoom = step.zoom
  if (zoom && Number.isFinite(zoom.r) && zoom.r > 0) {
    const p = resolvePoint(zoom.at, solved)
    if (p) { const q = project(p, cam); return { x0: q.x - zoom.r, y0: q.y - zoom.r, x1: q.x + zoom.r, y1: q.y + zoom.r } }
  }
  const box = boundsFor([step], view, body)
  const pad = 0.08
  for (const arrow of step.arrows || []) for (const ref of [arrow.from, arrow.to, arrow.via]) {
    const p = resolvePoint(ref, solved)
    if (!p) continue
    const q = project(p, cam)
    box.x0 = Math.min(box.x0, q.x - pad); box.x1 = Math.max(box.x1, q.x + pad); box.y0 = Math.min(box.y0, q.y - pad); box.y1 = Math.max(box.y1, q.y + pad)
  }
  return box
}

// How far a picture may close in: the meters its short side shows at least.
const closest = step => step.zoom ? 0.5 : 1.1

// The box while the figures glide from one step to the next (t from 0 to 1):
// it starts as the old step's box and ends as the new one's, in whatever view
// is drawn, and is widened to hold the moving figures. wideBefore and wideNow
// say that step's close-up is zoomed out. `cap` carries the blended limit on
// closing in, so leaving a close-up does not jump.
export function glideBox(before, now, figures, t, view, wideBefore = false, wideNow = false, body = BODY) {
  const from = wideBefore ? { ...before, zoom: null } : before, to = wideNow ? { ...now, zoom: null } : now
  const a = stepBox(from, view, body), b = stepBox(to, view, body), mix = k => a[k] + (b[k] - a[k]) * t
  const box = { x0: mix('x0'), y0: mix('y0'), x1: mix('x1'), y1: mix('y1'), cap: closest(before) + (closest(now) - closest(before)) * t }
  if (from.zoom || to.zoom) return box
  const f = stepBox({ figures }, view, body)
  return { ...box, x0: Math.min(box.x0, f.x0), y0: Math.min(box.y0, f.y0), x1: Math.max(box.x1, f.x1), y1: Math.max(box.y1, f.y1) }
}

// step: { figures: { blue, red }, marks: [{ at, label }], arrows: [{ from, to, via }], ghost: 'red', verdict: 'wrong' }
// steps: every step of the move (they place the mat); view: { az, el }.
export function sceneSvg(step, { view, steps, frame = frameFor(steps || [step]), width = 600, height = 400, body = BODY, marks = true, ghost = step.ghost, box = stepBox(step, view, body) }) {
  const { shapes, solved, cam } = sceneShapes(step.figures || {}, view, body)
  // A lone small figure is not blown up past 1.1 m across; a close-up may go closer.
  const scale = Math.min(width / (box.x1 - box.x0), height / (box.y1 - box.y0), Math.min(width, height) / (box.cap ?? closest(step)))
  const cx = width / 2 - (box.x0 + box.x1) / 2 * scale, cy = height / 2 - (box.y0 + box.y1) / 2 * scale
  const at = p => { const q = project(p, cam); return { x: r1(cx + q.x * scale), y: r1(cy + q.y * scale) } }
  const outline = Math.max(1.5, scale * 0.012)

  const m = frame.radius * 4, [x0, y0] = frame.center
  const mat = [[-m, -m], [m, -m], [m, m], [-m, m]].map(([dx, dy]) => at([x0 + dx, y0 + dy, 0]))
  let svg = `<polygon points="${mat.map(p => `${p.x},${p.y}`).join(' ')}" fill="#E8F0F7" stroke="#CBD8E4" stroke-width="2" stroke-linejoin="round"/>`
  // Faint mat lines every half meter: they show which way is "along the mat",
  // so a body lying down does not read as one standing up.
  const span = Math.min(Math.ceil(frame.radius * 2) / 2 + 0.5, 3)
  const gx = Math.round(x0 * 2) / 2, gy = Math.round(y0 * 2) / 2
  for (let k = -span; k <= span + 1e-9; k += 0.5) {
    const a = at([gx + k, gy - span, 0]), b = at([gx + k, gy + span, 0]), c = at([gx - span, gy + k, 0]), d = at([gx + span, gy + k, 0])
    svg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#D9E5F0" stroke-width="1.5"/><line x1="${c.x}" y1="${c.y}" x2="${d.x}" y2="${d.y}" stroke="#D9E5F0" stroke-width="1.5"/>`
  }
  // A see-through figure is drawn last, as one faded layer, so the body
  // behind it shows through.
  const faded = ghost && Object.hasOwn(solved, ghost) && Object.keys(solved).length > 1 ? ghost : null
  svg += shapesToSvg(shapes.filter(s => s.who !== faded), { scale, cx, cy, outline })
  if (faded) svg += `<g opacity="0.3">${shapesToSvg(shapes.filter(s => s.who === faded), { scale, cx, cy, outline })}</g>`

  for (const arrow of step.arrows || []) {
    const from = resolvePoint(arrow.from, solved), to = resolvePoint(arrow.to, solved)
    if (!from || !to) continue
    const a = at(from), b = at(to)
    const via = resolvePoint(arrow.via, solved)
    const c = via ? at(via) : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const ang = Math.atan2(b.y - c.y, b.x - c.x), h = Math.min(Math.max(10, scale * 0.07), 26)
    const tip = [-0.45, 0.45].map(k => `${r1(b.x - h * Math.cos(ang + k))},${r1(b.y - h * Math.sin(ang + k))}`)
    const back = { x: r1(b.x - h * 0.7 * Math.cos(ang)), y: r1(b.y - h * 0.7 * Math.sin(ang)) }
    const path = `M${a.x},${a.y} Q${c.x},${c.y} ${back.x},${back.y}`
    svg += `<path d="${path}" fill="none" stroke="#FFFFFF" stroke-width="${r1(h * 0.75)}" stroke-linecap="round"/>`
      + `<path d="${path}" fill="none" stroke="#F97316" stroke-width="${r1(h * 0.42)}" stroke-linecap="round"/>`
      + `<polygon points="${b.x},${b.y} ${tip.join(' ')}" fill="#F97316" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>`
  }

  // Marks: a small dot on the body part and the number on a short leader
  // beside it, so the number never covers the hand or knee it names. Labels
  // lean away from the middle of the picture and are nudged apart.
  if (marks) {
    const r = 15, reach = 44
    const all = Object.values(solved).flatMap(f => Object.values(f.joints)).map(at)
    const mx = all.reduce((t, p) => t + p.x, 0) / (all.length || 1), my = all.reduce((t, p) => t + p.y, 0) / (all.length || 1)
    const labels = (step.marks || []).map((mark, i) => {
      const p = resolvePoint(mark.at, solved)
      if (!p) return null
      const dot = at(p)
      const dx = dot.x - mx, dy = dot.y - my, l = Math.hypot(dx, dy)
      const ux = l > 1 ? dx / l : 0, uy = l > 1 ? dy / l : -1
      return { n: i + 1, dot, x: dot.x + ux * reach, y: dot.y + uy * reach }
    }).filter(Boolean)
    for (let pass = 0; pass < 12; pass++) {
      for (const a of labels) for (const b of labels) {
        if (a === b) continue
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
        // Two labels on the very same spot get pushed apart along a fixed direction.
        if (d < 1e-6) { dx = Math.cos(a.n); dy = Math.sin(a.n); d = 1 }
        const gap = r * 2 + 6
        if (d < gap) { const k = (gap - Math.min(d, gap)) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k }
      }
      // A label keeps clear of the other marks' dots and stays inside the picture.
      for (const a of labels) {
        for (const b of labels) {
          if (a === b) continue
          const dx = a.x - b.dot.x, dy = a.y - b.dot.y, d = Math.hypot(dx, dy) || 0.01
          if (d < r + 16) { a.x += dx / d * (r + 16 - d); a.y += dy / d * (r + 16 - d) }
        }
        a.x = Math.min(Math.max(a.x, r + 3), width - r - 3); a.y = Math.min(Math.max(a.y, r + 3), height - r - 3)
      }
    }
    // The body part gets a hollow yellow ring (it stays visible inside) and
    // a solid line out to its number, so nobody reads the number's own spot
    // as the thing being pointed at.
    for (const { dot, x, y } of labels) {
      svg += `<line x1="${dot.x}" y1="${dot.y}" x2="${r1(x)}" y2="${r1(y)}" stroke="#1F2937" stroke-width="7" stroke-linecap="round"/>`
        + `<line x1="${dot.x}" y1="${dot.y}" x2="${r1(x)}" y2="${r1(y)}" stroke="#FDE047" stroke-width="3.5" stroke-linecap="round"/>`
        + `<circle cx="${dot.x}" cy="${dot.y}" r="12" fill="none" stroke="#1F2937" stroke-width="7"/>`
        + `<circle cx="${dot.x}" cy="${dot.y}" r="12" fill="none" stroke="#FDE047" stroke-width="3.5"/>`
    }
    for (const { n, x, y } of labels) {
      svg += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="#FDE047" stroke="#1F2937" stroke-width="2.5"/>`
        + `<text x="${r1(x)}" y="${r1(y + r * 0.38)}" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="900" font-size="${r1(r * 1.15)}" fill="#1F2937">${n}</text>`
    }
  }
  // A mistake picture carries a red cross, its fix a green tick, so the pair
  // reads as "not like this, like this" without any words.
  if (step.verdict === 'wrong' || step.verdict === 'right') {
    const good = step.verdict === 'right', x = width - 46, y = 46
    svg += `<circle cx="${x}" cy="${y}" r="30" fill="${good ? '#16A34A' : '#DC2626'}" stroke="#FFFFFF" stroke-width="5"/>`
      + (good ? `<path d="M${x - 14},${y + 1} l9,10 l18,-21" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="M${x - 12},${y - 12} l24,24 M${x + 12},${y - 12} l-24,24" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/>`)
  }
  return svg
}
