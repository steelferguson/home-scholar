// One step of a move -> SVG markup: the mat, both figures, arrows and
// numbered marks. Pure, so the widget and the authoring renderer share it.
import { sceneShapes, shapesToSvg, project, resolvePoint, boundsFor, frameFor, solve, camera, BODY } from './rig.js'

const r1 = v => Math.round(v * 10) / 10

// The part of the view a step shows: every joint of every step, or, when the
// step carries `zoom: { at, r }`, a close-up of radius r meters around a
// point or body part (a grip, crossed wrists).
export function stepBox(step, steps, view, body = BODY) {
  const zoom = step.zoom
  if (zoom && Number.isFinite(zoom.r) && zoom.r > 0) {
    const solved = Object.fromEntries(Object.entries(step.figures || {}).filter(([, pose]) => pose?.pelvis && pose?.chest).map(([who, pose]) => [who, solve(pose, body)]))
    const p = resolvePoint(zoom.at, solved)
    if (p) { const q = project(p, camera(view)); return { x0: q.x - zoom.r, y0: q.y - zoom.r, x1: q.x + zoom.r, y1: q.y + zoom.r } }
  }
  return boundsFor(steps || [step], view, body)
}

// step: { figures: { blue, red }, marks: [{ at, label }], arrows: [{ from, to, via }], ghost: 'red' }
// steps: every step of the move (they set the zoom); view: { az, el }.
export function sceneSvg(step, { view, steps, frame = frameFor(steps || [step]), width = 600, height = 400, body = BODY, marks = true, ghost = step.ghost, box = stepBox(step, steps, view, body) }) {
  const { shapes, solved, cam } = sceneShapes(step.figures || {}, view, body)
  // A lone small figure is not blown up past 1.1 m across; a close-up may go closer.
  const scale = Math.min(width / (box.x1 - box.x0), height / (box.y1 - box.y0), Math.min(width, height) / (step.zoom ? 0.5 : 1.1))
  const cx = width / 2 - (box.x0 + box.x1) / 2 * scale, cy = height / 2 - (box.y0 + box.y1) / 2 * scale
  const at = p => { const q = project(p, cam); return { x: r1(cx + q.x * scale), y: r1(cy + q.y * scale) } }
  const outline = Math.max(1.5, scale * 0.012)

  const m = frame.radius * 4, [x0, y0] = frame.center
  const mat = [[-m, -m], [m, -m], [m, m], [-m, m]].map(([dx, dy]) => at([x0 + dx, y0 + dy, 0]))
  let svg = `<polygon points="${mat.map(p => `${p.x},${p.y}`).join(' ')}" fill="#E8F0F7" stroke="#CBD8E4" stroke-width="2" stroke-linejoin="round"/>`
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

  if (marks) (step.marks || []).forEach((mark, i) => {
    const p = resolvePoint(mark.at, solved)
    if (!p) return
    const c = at(p), r = Math.min(Math.max(11, scale * 0.055), 22)
    svg += `<circle cx="${c.x}" cy="${c.y}" r="${r1(r)}" fill="#FDE047" stroke="#1F2937" stroke-width="2.5"/>`
      + `<text x="${c.x}" y="${r1(c.y + r * 0.38)}" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="900" font-size="${r1(r * 1.15)}" fill="#1F2937">${i + 1}</text>`
  })
  return svg
}
