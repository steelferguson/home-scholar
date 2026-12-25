import test from 'node:test'
import assert from 'node:assert/strict'
import { solve, blendPose, poseProblems, sceneShapes, boundsFor, resolvePoint, BODY } from '../src/lib/grapple/rig.js'
import { readFileSync, readdirSync } from 'node:fs'
import { sceneSvg, stepBox, glideBox } from '../src/lib/grapple/scene.js'
import { GRAPPLE_LOGIC, initCards, showAnswer, gradeCard, sceneErrors } from '../src/components/visual/widgets/kids/grapple/logic.js'
import { isGated, checkGoal, validateWidget } from '../src/components/visual/widgets/kids/goals.js'

// The figure rig behind the Jiu Jitsu course (docs/GRAPPLE.md).
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`)
const standing = { pelvis: [0, 0, 0.77], chest: [0, 0, 1.2], front: [1, 0, 0], lf: [0, 0.1, 0.05], rf: [0, -0.1, 0.05], lh: [0.3, 0.15, 1.0], rh: [0.3, -0.15, 1.0] }
const lying = { pelvis: [0, 0, 0.11], chest: [0.42, 0, 0.12], front: [0, 0, 1], lf: [-0.42, -0.14, 0.05], lk: [-0.3, -0.14, 1], rf: [-0.42, 0.14, 0.05], rk: [-0.3, 0.14, 1] }

test('bones keep their length whatever the pose asks for', () => {
  for (const pose of [standing, lying, { ...standing, lh: [5, 5, 5], rf: [0, -3, 0] }]) {
    const { joints: j } = solve(pose)
    near(dist(j.pelvis, j.chest), BODY.torso)
    for (const s of ['l', 'r']) {
      near(dist(j[`${s}Sh`], j[`${s}El`]), BODY.upperArm)
      near(dist(j[`${s}El`], j[`${s}Ha`]), BODY.forearm)
      near(dist(j[`${s}Hip`], j[`${s}Kn`]), BODY.thigh)
      near(dist(j[`${s}Kn`], j[`${s}Fo`]), BODY.shin)
    }
  }
})

test('left and right are the figure\'s own, and hints choose the bend', () => {
  const { joints: up } = solve(standing)
  assert.ok(up.lSh[1] > 0 && up.rSh[1] < 0, 'standing and facing +x, the left shoulder is on +y')
  const { joints: down } = solve(lying)
  assert.ok(down.lSh[1] < 0, 'on the back with the head toward +x, the left shoulder is on -y')
  assert.ok(down.lKn[2] > 0.3, 'the knee hint lifts the knee')
  assert.ok(solve({ ...lying, lk: [-0.3, -1, 0.05] }).joints.lKn[2] < 0.2, 'a sideways hint lays the knee out')
})

test('a reachable hand lands on its target; an unreachable one is reported', () => {
  near(dist(solve(standing).joints.lHa, standing.lh), 0, 1e-6)
  assert.deepEqual(poseProblems(standing), [])
  assert.match(poseProblems({ ...standing, lh: [2, 0, 1] }).join(), /lh is \d+ cm out of reach/)
  assert.match(poseProblems({ ...lying, lf: [-0.42, -0.14, -0.1] }).join(), /under the mat/)
  assert.deepEqual(poseProblems({ chest: [0, 0, 1] }), ['needs pelvis and chest points'])
  assert.match(poseProblems({ ...standing, lh: [1, 2] }).join(), /lh is not/)
})

test('blending two poses never stretches a bone', () => {
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const { joints: j } = solve(blendPose(standing, lying, t))
    near(dist(j.lHip, j.lKn), BODY.thigh)
    near(dist(j.rEl, j.rHa), BODY.forearm)
  }
  near(dist(blendPose(standing, lying, 0).pelvis, standing.pelvis), 0)
  near(dist(blendPose(standing, lying, 1).pelvis, lying.pelvis), 0)
})

test('a bend rounds the back without stretching it', () => {
  const curled = { ...lying, pelvis: [0, 0, 0.4], chest: [0.3, 0, 0.35], bend: [0.1, 0, 1.5], front: [0, 0, -1] }
  const { joints: j } = solve(curled)
  near(dist(j.pelvis, j.waist) + dist(j.waist, j.chest), BODY.torso)
  near(dist(j.chest, curled.chest), 0)
  assert.ok(j.waist[2] > 0.45, 'the waist bows toward the bend point')
  near(dist(solve(lying).joints.pelvis, solve(lying).joints.waist), BODY.waist)
  assert.match(poseProblems({ ...curled, chest: [0.8, 0, 0.35] }).join(), /chest is \d+ cm too far/)
  const { joints: mid } = solve(blendPose(lying, curled, 0.5))
  near(dist(mid.pelvis, mid.waist) + dist(mid.waist, mid.chest), BODY.torso)
})

test('a scene draws far shapes first and marks resolve to joints', () => {
  const { shapes, solved } = sceneShapes({ blue: lying, red: { ...standing, pelvis: [0, 1, 0.77], chest: [0, 1, 1.2] } }, { az: -90, el: 10 })
  const depths = shapes.filter(s => Number.isFinite(s.d)).map(s => s.d)
  assert.deepEqual(depths, [...depths].sort((a, b) => a - b))
  assert.deepEqual(resolvePoint('blue.lh', solved), solved.blue.joints.lHa)
  assert.deepEqual(resolvePoint([1, 2, 3], solved), [1, 2, 3])
  assert.equal(resolvePoint('green.lh', solved), null)
  assert.equal(resolvePoint('blue.nose', solved), null)
})

test('a box can hold every step of a move, and a scene draws marks and arrows', () => {
  const steps = [{ figures: { blue: lying } }, { figures: { blue: standing } }]
  const box = boundsFor(steps, { az: -90, el: 0 })
  assert.ok(box.y0 < -1.3 && box.y1 > 0, 'tall enough for the standing step')
  const svg = sceneSvg({ ...steps[0], marks: [{ at: 'blue.lh', label: 'Hand' }], arrows: [{ from: 'blue.hips', to: [0, 0, 0.5] }] }, { view: { az: -65, el: 22 }, steps })
  assert.match(svg, /<polygon/)
  assert.match(svg, />1<\/text>/)
  assert.doesNotMatch(svg, /NaN|undefined/)
  assert.doesNotMatch(sceneSvg(steps[0], { view: { az: 0, el: 90 }, steps }), /NaN/)
})

test('each step is framed on its own figures and arrows', () => {
  const view = { az: -90, el: 0 }
  const low = stepBox({ figures: { blue: lying } }, view), tall = stepBox({ figures: { blue: standing } }, view)
  assert.ok(low.y1 - low.y0 < (tall.y1 - tall.y0) * 0.6, 'a lying step is not framed for a standing one')
  const arrow = stepBox({ figures: { blue: lying }, arrows: [{ from: 'blue.hips', to: [3, 0, 0.1] }] }, view)
  assert.ok(arrow.x1 > low.x1 + 1 || arrow.x0 < low.x0 - 1, 'an arrow that leaves the body stays in the picture')
  // The picture itself uses that box: a lying step in a move that also stands is drawn large.
  const steps = [{ figures: { blue: lying } }, { figures: { blue: standing } }]
  assert.equal(sceneSvg(steps[0], { view, steps }), sceneSvg(steps[0], { view, steps, box: low }))
  assert.notEqual(sceneSvg(steps[0], { view, steps }), sceneSvg(steps[0], { view, steps, box: boundsFor(steps, view) }))
  // In every lesson picture that is not a close-up, every head, ear, mark and arrow tip is inside the 600 by 400 picture.
  for (const file of readdirSync('scripts/jiu_jitsu/moves')) {
    const move = JSON.parse(readFileSync(`scripts/jiu_jitsu/moves/${file}`, 'utf8'))
    move.steps.forEach((step, i) => {
      if (step.zoom) return
      const svg = sceneSvg(step, { view: step.view || move.view || { az: -65, el: 22 }, steps: move.steps })
      const spots = [...svg.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)"/g), ...svg.matchAll(/<polygon points="([-\d.]+),([-\d.]+) [^"]*" fill="#F97316"/g)]
      // Arms, legs, hands and feet are lines; the mat grid and the shadows are not part of a body.
      for (const [, x1, y1, x2, y2, color] of svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"[^>]* stroke="(#\w+)"/g)) if (color !== '#D9E5F0' && color !== '#D3DFEA') spots.push([0, x1, y1], [0, x2, y2])
      assert.ok(spots.length > 20, `${file} step ${i + 1}: nothing to check`)
      for (const [, x, y] of spots) assert.ok(x >= 0 && x <= 600 && y >= 0 && y <= 400, `${file} step ${i + 1}: something is drawn outside the picture at ${x}, ${y}`)
    })
  }
})

test('the frame glides from one step to the next without a jump at either end', () => {
  const close = { figures: { blue: lying }, zoom: { at: 'blue.lh', r: 0.3 } }, wide = { figures: { blue: standing }, arrows: [{ from: 'blue.hips', to: [1, 0, 0.5] }] }
  const same = (a, b) => { for (const k of ['x0', 'y0', 'x1', 'y1']) near(a[k], b[k]) }
  for (const view of [{ az: -65, el: 22 }, { az: 5, el: 22 }, { az: -65, el: 82 }]) {
    for (const [before, now] of [[close, wide], [wide, close], [wide, { figures: { blue: lying } }]]) {
      const start = glideBox(before, now, before.figures, 0, view), end = glideBox(before, now, now.figures, 1, view)
      same(start, stepBox(before, view)); same(end, stepBox(now, view))
      // Mid-glide the player draws the figures with the new step's zoom; the first
      // frame must still be as close in as the old step's still picture.
      assert.equal(sceneSvg({ figures: before.figures, zoom: now.zoom }, { view, box: start }), sceneSvg({ figures: before.figures, zoom: before.zoom }, { view, box: stepBox(before, view) }))
      assert.equal(sceneSvg({ figures: now.figures, zoom: now.zoom }, { view, box: end }), sceneSvg({ figures: now.figures, zoom: now.zoom }, { view, box: stepBox(now, view) }))
    }
    // A zoomed-out close-up starts the glide zoomed out.
    same(glideBox(close, wide, close.figures, 0, view, true), stepBox({ ...close, zoom: null }, view))
  }
  // Mid-glide the box holds the moving figure even where it leaves both end boxes.
  const up = { figures: { blue: { ...standing, lh: [0.3, 0.15, 1.9] } } }, mid = glideBox({ figures: { blue: lying } }, { figures: { blue: lying } }, up.figures, 0.5, { az: -90, el: 0 })
  assert.ok(mid.y0 < stepBox({ figures: { blue: lying } }, { az: -90, el: 0 }).y0 - 1)
})

test('lapels show on the front of a jacket only, and hands are mittens', () => {
  const lines = view => sceneShapes({ blue: standing }, view).shapes.filter(s => s.kind === 'cap' && s.w === 0.016).length
  assert.equal(lines({ az: 0, el: 10 }), 2, 'seen from the front: a V')
  assert.equal(lines({ az: 180, el: 10 }), 0, 'seen from the back: none')
  const hands = sceneShapes({ blue: standing }, { az: -90, el: 10 }).shapes.filter(s => s.kind === 'cap' && s.w === 0.088)
  assert.equal(hands.length, 2)
  for (const h of hands) near(Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y), 0.06, 0.03)
})

test('real photos and videos are checked before they are shown', () => {
  const photo = { src: '/content/jiu-jitsu/photos/mount.jpg', caption: 'Mount.', credit: 'Someone, CC BY 2.0' }
  const video = { id: 'YNhX_TOZUT8', title: 'Back control', by: 'A coach' }
  assert.deepEqual(validateWidget('real-look', { photos: [photo], video }), [])
  assert.deepEqual(validateWidget('real-look', { video }), [])
  assert.match(validateWidget('real-look', {}).join(), /needs a photo or a video/)
  // Only the app's own photo folder and a bare YouTube id get through.
  assert.match(validateWidget('real-look', { photos: [{ ...photo, src: 'https://example.com/x.jpg' }] }).join(), /photo 1/)
  assert.match(validateWidget('real-look', { photos: [{ ...photo, src: '/content/jiu-jitsu/photos/../../x.jpg' }] }).join(), /photo 1/)
  assert.match(validateWidget('real-look', { photos: [{ ...photo, credit: '' }] }).join(), /photo 1/)
  assert.match(validateWidget('real-look', { video: { ...video, id: 'x" onload="alert(1)' } }).join(), /video/)
  assert.match(validateWidget('real-look', { video: { ...video, id: 'https://youtu.be/YNhX_TOZUT8' } }).join(), /video/)
  assert.match(validateWidget('real-look', { video: { ...video, start: -5 } }).join(), /video/)
  assert.equal(isGated({ type: 'widget', widget: 'real-look', props: { video }, goal: { type: 'seen-all' } }), false)
})

test('marks, badges and the belt', () => {
  const step = { figures: { blue: lying } }
  const view = { az: -65, el: 22 }
  assert.match(sceneErrors({ ...step, verdict: 'maybe' }).join(), /verdict/)
  assert.match(sceneSvg({ ...step, verdict: 'right' }, { view }), /#16A34A/)
  assert.match(sceneSvg({ ...step, verdict: 'wrong' }, { view }), /#DC2626/)
  assert.doesNotMatch(sceneSvg({ ...step, verdict: '<x>' }, { view }), /<x>|#16A34A|#DC2626/)
  // Two marks on one body part still get two separate numbers, inside the picture.
  const svg = sceneSvg({ ...step, marks: [{ at: 'blue.lh', label: 'a' }, { at: 'blue.lh', label: 'b' }] }, { view })
  const labels = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="15" fill="#FDE047"/g)].map(m => [Number(m[1]), Number(m[2])])
  assert.equal(labels.length, 2)
  assert.ok(Math.hypot(labels[0][0] - labels[1][0], labels[0][1] - labels[1][1]) > 30)
  for (const [x, y] of labels) assert.ok(x >= 15 && x <= 585 && y >= 15 && y <= 385)
  assert.doesNotMatch(svg, /NaN/)
  // Looking down the spine, the belt is left out.
  const belt = v => sceneShapes({ blue: standing }, v).shapes.some(shape => shape.fill === '#F7F3E6')
  assert.equal(belt({ az: -90, el: 10 }), true)
  assert.equal(belt({ az: -90, el: 88 }), false)
})

test('widget logic: goals, cards and validation', () => {
  const step = { title: 'One', figures: { blue: lying } }
  const move = { type: 'widget', widget: 'grapple-move', props: { steps: [step, { ...step, title: 'Two' }] }, goal: { type: 'seen-all' } }
  assert.ok(isGated(move))
  assert.equal(checkGoal('grapple-move', move.goal, { seen: 1, total: 2 }), false)
  assert.equal(checkGoal('grapple-move', move.goal, { seen: 2, total: 2 }), true)
  assert.deepEqual(validateWidget('grapple-move', move.props), [])
  assert.match(validateWidget('grapple-move', { steps: [{ figures: { red: lying } }] }).join(), /needs a blue figure/)
  assert.match(sceneErrors({ figures: { blue: lying }, marks: [{ at: 'blue.nose', label: 'x' }] }).join(), /points at nothing/)

  let cards = initCards(2)
  assert.equal(gradeCard(cards, true), cards, 'cannot grade before the answer shows')
  cards = gradeCard(showAnswer(cards), false)
  assert.deepEqual(cards.pile, [1, 0], 'an Again card goes to the back')
  cards = gradeCard(showAnswer(cards), true)
  cards = gradeCard(showAnswer(cards), true)
  assert.equal(GRAPPLE_LOGIC['grapple-cards'].goalMet({ type: 'all-known' }, cards), true)
  assert.match(validateWidget('grapple-cards', { cards: [{ ...step, q: 'Q', a: [] }, { ...step, q: 'Q', a: ['A'] }] }).join(), /card 1 needs 1 to 5 answer lines/)

  // Content the renderer must never choke on is refused by the validator...
  assert.match(sceneErrors({ figures: { blue: lying }, marks: [{ at: 'constructor.head', label: 'x' }] }).join(), /points at nothing/)
  assert.match(sceneErrors({ figures: { blue: lying }, ghost: 'constructor' }).join(), /ghost/)
  assert.match(sceneErrors({ figures: { blue: lying }, view: { az: 'left' } }).join(), /view.az must be a number/)
  assert.match(validateWidget('grapple-move', { steps: [null] }).join(), /every step must be an object/)
  // ...and the renderer survives it anyway.
  assert.equal(resolvePoint('constructor.head', {}), null)
  assert.doesNotMatch(sceneSvg({ figures: { blue: { ...lying, front: 'up', lh: [1] } }, ghost: 'constructor' }, { view: { az: -65, el: 22 } }), /NaN/)
  assert.doesNotThrow(() => blendPose({ ...lying, bend: [0, 0, 1] }, { front: [1, 0, 0] }, 0.5))
  assert.doesNotThrow(() => boundsFor([null, { figures: { blue: lying } }], { az: 0, el: 0 }))

  const quiz = { ...step, question: 'Q?', choices: ['a', 'b'], answer: 1 }
  assert.deepEqual(validateWidget('grapple-quiz', quiz), [])
  assert.match(validateWidget('grapple-quiz', { ...quiz, answer: 2 }).join(), /answer must be/)
  assert.equal(checkGoal('grapple-quiz', { type: 'solved' }, { solved: true }), true)
})
