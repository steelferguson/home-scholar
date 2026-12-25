// A small posable figure rig for grappling pictures. Pure (no React, no DOM),
// so the widget, the tests and the authoring renderer all share it.
//
// World: x and y lie on the mat, z is up, units are meters. A pose says where
// the pelvis, chest, hands and feet are; elbows and knees are solved so every
// bone keeps its length. The scene is then drawn far to near as flat shapes.

export const BODY = {
  torso: 0.42, waist: 0.15, neck: 0.17, head: 0.105, shoulder: 0.15, hip: 0.09,
  upperArm: 0.26, forearm: 0.25, thigh: 0.36, shin: 0.36, foot: 0.15,
  depth: 0.068, limb: 0.118, arm: 0.076, hand: 0.05,
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = a => Math.hypot(a[0], a[1], a[2])
const norm = (a, fallback = [0, 0, 1]) => { const l = len(a); return l < 1e-9 ? fallback : mul(a, 1 / l) }
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const isVec = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
// The part of v at right angles to the unit vector n.
const reject = (v, n) => sub(v, mul(n, dot(v, n)))

// Two bones from root to target; the middle joint bends toward the hint point.
// Returns the middle joint, the reachable end and how far the target was out of reach.
function twoBone(root, target, a, b, hint) {
  const to = sub(target, root)
  const raw = len(to)
  const d = Math.min(Math.max(raw, Math.abs(a - b) + 1e-4), a + b - 1e-4)
  const dir = norm(to)
  const end = add(root, mul(dir, d))
  const along = (a * a - b * b + d * d) / (2 * d)
  const out = Math.sqrt(Math.max(a * a - along * along, 0))
  let side = reject(sub(hint, root), dir)
  if (len(side) < 1e-6) side = reject([0, 0, 1], dir)
  if (len(side) < 1e-6) side = reject([1, 0, 0], dir)
  return { mid: add(add(root, mul(dir, along)), mul(norm(side), out)), end, over: Math.max(raw - (a + b), 0) }
}

export const POSE_POINTS = ['pelvis', 'chest', 'bend', 'head', 'lh', 'rh', 'le', 're', 'lf', 'rf', 'lk', 'rk']
export const POSE_DIRS = ['front', 'look', 'lt', 'rt']

// Pose -> joints. A pose:
//   pelvis  [x,y,z]  hip center
//   chest   [x,y,z]  the spine points from pelvis toward this point
//   front   [x,y,z]  the way the belly faces (direction)
//   head    [x,y,z]  optional: the neck points from the chest toward this point
//   look    [x,y,z]  optional: the way the face points (direction, default front)
//   lh, rh  hands; le, re  optional points the elbows bend toward
//   lf, rf  ankles; lk, rk  optional points the knees bend toward
//   lt, rt  optional toe directions
export function solve(pose, body = BODY) {
  const pelvis = pose.pelvis
  // The spine is straight unless the pose gives `bend`: then `chest` is the
  // point the shoulders sit at (pulled in if too far) and the waist bows
  // toward the bend point, for a rounded back.
  let chest, waist, upper
  const bent = isVec(pose.bend)
  if (bent) {
    const s = twoBone(pelvis, pose.chest, body.waist, body.torso - body.waist, pose.bend)
    waist = s.mid; chest = s.end; upper = norm(sub(chest, waist))
  }
  const spine = norm(sub(bent ? chest : pose.chest, pelvis))
  if (!bent) { chest = add(pelvis, mul(spine, body.torso)); waist = add(pelvis, mul(spine, body.waist)); upper = spine }
  let front = reject(isVec(pose.front) ? pose.front : [1, 0, 0], spine)
  if (len(front) < 1e-6) front = reject([0, 0, 1], spine)
  if (len(front) < 1e-6) front = reject([1, 0, 0], spine)
  front = norm(front)
  const left = cross(spine, front)
  const neck = isVec(pose.head) ? norm(sub(pose.head, chest), upper) : upper
  const head = add(chest, mul(neck, body.neck))
  const look = norm(isVec(pose.look) ? pose.look : front, front)
  const j = { pelvis, waist, chest, head }
  const over = {}
  for (const [s, sign] of [['l', 1], ['r', -1]]) {
    const side = mul(left, sign)
    const sh = add(chest, mul(side, body.shoulder))
    const hip = add(pelvis, mul(side, body.hip))
    const hand = isVec(pose[`${s}h`]) ? pose[`${s}h`] : add(add(sh, mul(spine, -0.4)), mul(front, 0.08))
    const elbowHint = isVec(pose[`${s}e`]) ? pose[`${s}e`] : add(add(sh, mul(side, 0.3)), add(mul(front, -0.3), mul(spine, -0.3)))
    const arm = twoBone(sh, hand, body.upperArm, body.forearm, elbowHint)
    const foot = isVec(pose[`${s}f`]) ? pose[`${s}f`] : add(add(hip, mul(spine, -0.7)), mul(front, 0.02))
    const kneeHint = isVec(pose[`${s}k`]) ? pose[`${s}k`] : add(add(hip, mul(front, 0.5)), mul(spine, -0.2))
    const leg = twoBone(hip, foot, body.thigh, body.shin, kneeHint)
    let toeDir = pose[`${s}t`]
    if (!isVec(toeDir)) {
      const shin = norm(sub(leg.end, leg.mid))
      toeDir = reject(front, shin)
      if (len(toeDir) < 1e-6) toeDir = reject(spine, shin)
    }
    Object.assign(j, {
      [`${s}Sh`]: sh, [`${s}El`]: arm.mid, [`${s}Ha`]: arm.end,
      [`${s}Hip`]: hip, [`${s}Kn`]: leg.mid, [`${s}Fo`]: leg.end,
      [`${s}To`]: add(leg.end, mul(norm(toeDir, front), body.foot)),
    })
    over[`${s}h`] = arm.over
    over[`${s}f`] = leg.over
  }
  return { joints: j, spine, upper, lower: norm(sub(waist, pelvis)), front, left, look, over }
}

// Blend two poses (t from 0 to 1). Points move in straight lines and the
// joints are solved again, so bones never stretch mid-move.
export function blendPose(a, b, t) {
  // A straight pose glides into a bent one through its own solved chest and waist.
  if (isVec(a.bend) !== isVec(b.bend)) {
    const fill = pose => { if (isVec(pose.bend) || !isVec(pose.pelvis) || !isVec(pose.chest)) return pose; const { joints } = solve(pose); return { ...pose, chest: joints.chest, bend: joints.waist } }
    a = fill(a); b = fill(b)
  }
  const out = {}
  for (const key of POSE_POINTS) {
    if (isVec(a[key]) && isVec(b[key])) out[key] = lerp(a[key], b[key], t)
    else if (isVec(a[key]) || isVec(b[key])) out[key] = t < 0.5 ? a[key] : b[key]
  }
  for (const key of POSE_DIRS) {
    if (isVec(a[key]) && isVec(b[key])) out[key] = norm(lerp(norm(a[key]), norm(b[key]), t), norm(b[key]))
    else if (isVec(a[key]) || isVec(b[key])) out[key] = t < 0.5 ? a[key] : b[key]
  }
  return out
}

// Named joints a mark or an arrow can point at.
export const MARK_JOINTS = {
  head: 'head', chest: 'chest', hips: 'pelvis', pelvis: 'pelvis',
  lh: 'lHa', rh: 'rHa', le: 'lEl', re: 'rEl', lk: 'lKn', rk: 'rKn', lf: 'lFo', rf: 'rFo',
  lsh: 'lSh', rsh: 'rSh', lhip: 'lHip', rhip: 'rHip',
}

// "blue.rh" or [x,y,z] -> a world point (null when it cannot be resolved).
export function resolvePoint(ref, solved) {
  if (isVec(ref)) return ref
  if (typeof ref !== 'string') return null
  const [who, part] = ref.split('.')
  const joint = MARK_JOINTS[part]
  return (joint && Object.hasOwn(solved, who) && solved[who].joints[joint]) || null
}

export function camera(view = {}) {
  const az = (view.az ?? -90) * Math.PI / 180
  const el = (view.el ?? 18) * Math.PI / 180
  const toward = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)]
  const right = [-Math.sin(az), Math.cos(az), 0]
  const up = cross(toward, right)
  return { toward, right, up }
}

export function project(p, cam) {
  return { x: dot(p, cam.right), y: -dot(p, cam.up), d: dot(p, cam.toward) }
}

// Jacket and trousers are two shades of one color, so an arm and a leg of
// the same figure can be told apart when they cross.
export const COLORS = {
  blue: { gi: '#4A90F7', giFar: '#3478E6', pants: '#1E46B8', pantsFar: '#193A9A', line: '#152C6E', cuff: '#1E46B8', hair: '#7C4A21', skin: '#F6C9A0' },
  red: { gi: '#F25C5C', giFar: '#E04444', pants: '#B01E1E', pantsFar: '#941818', line: '#6B1414', cuff: '#B01E1E', hair: '#3A2A22', skin: '#E2A878' },
}
const SKIN_LINE = '#8A5A3C'

function hull(points) {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const turn = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = list => {
    const out = []
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(pts), ...half([...pts].reverse())]
}

// One solved figure -> shapes in view space (meters), each with a depth.
// kinds: cap {a,b,w}, dot {c,r}, poly {pts,grow}; line is the outline color,
// absent for a fill-only shape.
export function figureShapes(solved, colors, cam, body = BODY) {
  const { joints: j, spine, front, look } = solved
  const P = p => project(p, cam)
  const shapes = []
  const mid = (a, b) => (a.d + b.d) / 2
  const torsoDepth = mid(P(j.chest), P(j.pelvis))

  // Torso: rounded rings (shoulders, waist, hips) joined into hulls, in three
  // parts (chest, belt, hips) so each sorts by its own depth. With a bent
  // back each half turns with its own piece of spine.
  const { upper, lower } = solved
  const frame = axis => { const f = norm(reject(front, axis), front); return { f, l: cross(axis, f) } }
  const up = frame(upper), down = frame(lower), mean = frame(norm(add(upper, lower), spine))
  const ring = (center, { f, l }, halfWide, halfDeep) => Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5
    return P(add(center, add(mul(l, halfWide * Math.cos(a)), mul(f, halfDeep * Math.sin(a)))))
  })
  const top = add(j.chest, mul(upper, -0.015))
  const waist = j.waist
  const low = add(j.pelvis, mul(lower, -0.03))
  const chestD = mid(P(top), P(waist)), hipsD = mid(P(waist), P(low))
  shapes.push({ kind: 'poly', pts: hull([...ring(top, up, body.shoulder + 0.005, body.depth + 0.022), ...ring(waist, mean, body.hip + 0.062, body.depth + 0.012)]),
    grow: 0.022, fill: colors.gi, line: colors.line, d: chestD })
  shapes.push({ kind: 'poly', pts: hull([...ring(waist, mean, body.hip + 0.062, body.depth + 0.012), ...ring(low, down, body.hip + 0.055, body.depth + 0.014)]),
    grow: 0.022, fill: colors.pants, line: colors.line, d: hipsD })
  // The belt wraps the waist, so it shows over both parts unless the view runs down the spine.
  const along = norm(add(upper, lower), spine)
  const endOn = Math.abs(dot(along, cam.toward)) > 0.6
  // Seen down the spine a belt is only a pale patch that reads as a hole, so it is left out there.
  if (!endOn) shapes.push({ kind: 'poly', pts: hull([...ring(add(waist, mul(along, 0.013)), mean, body.hip + 0.074, body.depth + 0.022), ...ring(add(waist, mul(along, -0.013)), mean, body.hip + 0.074, body.depth + 0.022)]),
    grow: 0.012, fill: '#F7F3E6', line: colors.line, d: Math.max(chestD, hipsD) + 0.001 })
  // Jacket lapels: a V on the front of the chest, so a figure seen from the
  // front does not look the same as one seen from the back.
  if (dot(up.f, cam.toward) > 0.15) {
    const meet = P(add(lerp(waist, top, 0.12), mul(mean.f, body.depth + 0.03)))
    for (const s of [1, -1]) {
      const collar = P(add(top, add(mul(up.l, s * 0.06), mul(up.f, body.depth + 0.035))))
      shapes.push({ kind: 'cap', a: collar, b: meet, w: 0.016, fill: colors.line, d: chestD + 0.002 })
    }
  }
  // Neck: a short skin bar from the collar to the head.
  const collar = P(add(j.chest, mul(upper, 0.03))), chin = P(add(j.chest, mul(sub(j.head, j.chest), 0.6)))
  shapes.push({ kind: 'cap', a: collar, b: chin, w: 0.062, fill: colors.skin, line: SKIN_LINE, d: mid(collar, chin) + 0.004 })

  // Limbs: two bones each. The fill-only stubs at the middle joint hide the
  // seam where the nearer bone's outline would cut across the other bone.
  const limb = (a, b, c, w, near, farther, end) => {
    const [pa, pb, pc] = [P(a), P(b), P(c)]
    const far = mid(pa, pc) < torsoDepth - 0.02
    const fill = far ? farther : near
    const d1 = mid(pa, pb), d2 = mid(pb, pc)
    shapes.push({ kind: 'cap', a: pa, b: pb, w, fill, line: colors.line, d: d1 })
    shapes.push({ kind: 'cap', a: pb, b: pc, w: w * 0.92, fill, line: colors.line, d: d2 })
    const toward = (from, to, r) => { const l = Math.hypot(to.x - from.x, to.y - from.y) || 1; const k = Math.min(r / l, 1); return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k } }
    const seam = Math.max(d1, d2) + 0.0005
    shapes.push({ kind: 'cap', a: pb, b: toward(pb, pa, w * 0.95), w: w * 0.92, fill, d: seam })
    shapes.push({ kind: 'cap', a: pb, b: toward(pb, pc, w * 0.95), w: w * 0.92, fill, d: seam })
    end(pc, d2, pb)
  }
  for (const s of ['l', 'r']) {
    limb(j[`${s}Sh`], j[`${s}El`], j[`${s}Ha`], body.arm, colors.gi, colors.giFar, (hand, d, elbow) => {
      // A hand is a short mitten that carries on past the wrist, so it reads as a hand and shows which way it reaches.
      const l = Math.hypot(hand.x - elbow.x, hand.y - elbow.y) || 1, k = Math.min(0.06 / l, 1)
      shapes.push({ kind: 'cap', a: hand, b: { x: hand.x + (hand.x - elbow.x) * k, y: hand.y + (hand.y - elbow.y) * k }, w: 0.088, fill: colors.skin, line: colors.cuff, thick: 1.7, d: d + 0.001 })
    })
    limb(j[`${s}Hip`], j[`${s}Kn`], j[`${s}Fo`], body.limb, colors.pants, colors.pantsFar, (foot, d) => {
      const toe = P(j[`${s}To`])
      shapes.push({ kind: 'cap', a: foot, b: toe, w: 0.07, fill: colors.skin, line: colors.cuff, thick: 1.5, d: mid(foot, toe) + (toe.d > foot.d ? 0.001 : -0.001) + (d - mid(foot, toe)) * 0.5 })
    })
  }

  // Head: a hair ball, a face disc pushed the way the face points, and eyes
  // when the face is turned toward the viewer.
  const head = P(j.head)
  const faceUp = norm(reject(sub(j.head, j.chest), look), spine)
  const face = P(add(j.head, mul(look, 0.03)))
  const hair = P(add(j.head, add(mul(look, -0.03), mul(faceUp, 0.03))))
  shapes.push({ kind: 'dot', c: { x: hair.x, y: hair.y }, r: body.head, fill: colors.hair, line: colors.line, d: hair.d + 0.02 })
  shapes.push({ kind: 'dot', c: { x: face.x, y: face.y }, r: body.head * 0.9, fill: colors.skin, line: SKIN_LINE, d: face.d + 0.02 })
  // Ears and a nose show which way a head faces even from behind or the side.
  const earToEar = cross(faceUp, look)
  const above = Math.max(face.d, hair.d) + 0.02
  for (const s of [1, -1]) {
    const ear = add(j.head, add(mul(earToEar, s * body.head * 0.98), mul(look, 0.005)))
    const e = P(ear)
    shapes.push({ kind: 'dot', c: { x: e.x, y: e.y }, r: 0.026, fill: colors.skin, line: SKIN_LINE, d: e.d > head.d ? above + 0.004 : Math.min(face.d, hair.d) - 0.01 })
  }
  const nose = P(add(j.head, add(mul(look, body.head * 1.0), mul(faceUp, -0.012))))
  if (nose.d < head.d + 0.08) shapes.push({ kind: 'dot', c: { x: nose.x, y: nose.y }, r: 0.02, fill: colors.skin, line: SKIN_LINE, d: nose.d > head.d ? above + 0.004 : Math.min(face.d, hair.d) - 0.012 })
  if (dot(look, cam.toward) > -0.25) {
    for (const s of [1, -1]) {
      const eye = add(j.head, add(mul(look, 0.09), add(mul(earToEar, s * 0.038), mul(faceUp, 0.012))))
      if (dot(norm(sub(eye, j.head)), cam.toward) > 0.05) {
        const e = P(eye)
        shapes.push({ kind: 'dot', c: { x: e.x, y: e.y }, r: 0.013, fill: '#1F2937', d: above + 0.01 })
      }
    }
  }
  shapes.forEach(shape => { shape.d = Number.isFinite(shape.d) ? shape.d : head.d })
  return shapes
}

// A scene (one pose per figure) -> shapes sorted far to near, plus the solved
// figures so marks and arrows can find their joints.
export function sceneShapes(figures, view, body = BODY) {
  const cam = camera(view)
  const solved = {}
  const shapes = []
  for (const who of Object.keys(figures)) {
    if (!figures[who] || !isVec(figures[who].pelvis) || !isVec(figures[who].chest)) continue
    solved[who] = solve(figures[who], body)
    shapes.push(...figureShapes(solved[who], COLORS[who] || COLORS.blue, cam, body).map(shape => ({ ...shape, who })))
  }
  shapes.sort((a, b) => a.d - b.d)
  return { shapes: [...shadowShapes(solved, cam, body), ...shapes], solved, cam }
}

// Soft shadows on the mat: every bone dropped straight down. They show which
// parts are off the ground (a bridge, a lifted knee).
const SHADOW_BONES = [['chest', 'pelvis', 0.3], ['lSh', 'lEl', 0.09], ['lEl', 'lHa', 0.09], ['rSh', 'rEl', 0.09], ['rEl', 'rHa', 0.09],
  ['lHip', 'lKn', 0.11], ['lKn', 'lFo', 0.1], ['rHip', 'rKn', 0.11], ['rKn', 'rFo', 0.1], ['head', 'head', 0.2]]
function shadowShapes(solved, cam, body) {
  const flat = p => project([p[0], p[1], 0], cam)
  return Object.values(solved).flatMap(({ joints: j }) => SHADOW_BONES.map(([a, b, w]) =>
    ({ kind: 'cap', a: flat(j[a]), b: flat(j[b]), w: w * body.torso / 0.42, fill: '#D3DFEA', d: -Infinity })))
}

// Where every joint of every step lands in a view: the box the picture must
// hold, so it never zooms while a move plays.
export function boundsFor(steps, view, body = BODY) {
  const cam = camera(view)
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const step of steps) for (const pose of Object.values(step?.figures || {})) {
    if (!pose || !isVec(pose.pelvis) || !isVec(pose.chest)) continue
    for (const p of Object.values(solve(pose, body).joints)) for (const q of [project(p, cam), project([p[0], p[1], 0], cam)]) {
      box.x0 = Math.min(box.x0, q.x); box.x1 = Math.max(box.x1, q.x); box.y0 = Math.min(box.y0, q.y); box.y1 = Math.max(box.y1, q.y)
    }
  }
  if (!Number.isFinite(box.x0)) return { x0: -1, y0: -1, x1: 1, y1: 1 }
  const pad = body.head + 0.1
  return { x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad }
}

// A fixed frame for a whole move: the center and radius (meters) that hold
// every joint of every step, so the picture never zooms while it plays.
export function frameFor(steps, body = BODY) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const step of steps) for (const pose of Object.values(step?.figures || {})) {
    if (!pose || !isVec(pose.pelvis) || !isVec(pose.chest)) continue
    for (const p of Object.values(solve(pose, body).joints)) {
      lo = lo.map((v, i) => Math.min(v, p[i])); hi = hi.map((v, i) => Math.max(v, p[i]))
    }
  }
  if (!Number.isFinite(lo[0])) return { center: [0, 0, 0.5], radius: 1 }
  const center = lerp(lo, hi, 0.5)
  return { center, radius: Math.max(len(sub(hi, lo)) / 2 + body.head + 0.06, 0.6) }
}

// Problems worth fixing in an authored pose (used by the tests and the
// authoring renderer): hands or feet out of reach, or joints under the mat.
export function poseProblems(pose, body = BODY) {
  const out = []
  if (!pose || !isVec(pose.pelvis) || !isVec(pose.chest)) return ['needs pelvis and chest points']
  for (const key of [...POSE_POINTS, ...POSE_DIRS]) if (pose[key] !== undefined && !isVec(pose[key])) out.push(`${key} is not [x, y, z]`)
  if (out.length) return out
  const solved = solve(pose, body)
  if (isVec(pose.bend)) { const far = len(sub(pose.chest, pose.pelvis)) - body.torso; if (far > 0.03) out.push(`chest is ${(far * 100).toFixed(0)} cm too far from the pelvis`) }
  for (const [key, over] of Object.entries(solved.over)) if (over > 0.03) out.push(`${key} is ${(over * 100).toFixed(0)} cm out of reach`)
  for (const [name, p] of Object.entries(solved.joints)) if (p[2] < -0.03) out.push(`${name} is ${(-p[2] * 100).toFixed(0)} cm under the mat`)
  return out
}

const r1 = v => Math.round(v * 10) / 10

// Shapes -> SVG markup. `scale` is pixels per meter; x and y are already in
// view space, so the caller only shifts them into its box.
// Every outlined shape also gets a pale halo outside its outline, so a limb
// lying across another body stays a separate thing instead of a tangle.
const HALO = '#F4F8FB'
export function shapesToSvg(shapes, { scale, cx, cy, outline = 2.5, halo = outline * 0.9 }) {
  const X = p => r1(cx + p.x * scale), Y = p => r1(cy + p.y * scale)
  return shapes.map(s => {
    const o = outline * (s.thick || 1)
    if (s.kind === 'cap') {
      const at = `x1="${X(s.a)}" y1="${Y(s.a)}" x2="${X(s.b)}" y2="${Y(s.b)}" stroke-linecap="round"`
      return (s.line ? `<line ${at} stroke="${HALO}" stroke-width="${r1(s.w * scale + (o + halo) * 2)}"/><line ${at} stroke="${s.line}" stroke-width="${r1(s.w * scale + o * 2)}"/>` : '')
        + `<line ${at} stroke="${s.fill}" stroke-width="${r1(s.w * scale)}"/>`
    }
    if (s.kind === 'dot') {
      return (s.line ? `<circle cx="${X(s.c)}" cy="${Y(s.c)}" r="${r1(s.r * scale + o / 2 + halo)}" fill="${HALO}"/>` : '')
        + `<circle cx="${X(s.c)}" cy="${Y(s.c)}" r="${r1(s.r * scale)}" fill="${s.fill}"${s.line ? ` stroke="${s.line}" stroke-width="${o}"` : ''}/>`
    }
    const pts = s.pts.map(p => `${X(p)},${Y(p)}`).join(' ')
    const grow = r1(s.grow * scale * 2)
    return `<polygon points="${pts}" fill="${HALO}" stroke="${HALO}" stroke-width="${r1(grow + (o + halo) * 2)}" stroke-linejoin="round"/>`
      + `<polygon points="${pts}" fill="${s.line}" stroke="${s.line}" stroke-width="${r1(grow + o * 2)}" stroke-linejoin="round"/>`
      + `<polygon points="${pts}" fill="${s.fill}" stroke="${s.fill}" stroke-width="${grow}" stroke-linejoin="round"/>`
  }).join('')
}
