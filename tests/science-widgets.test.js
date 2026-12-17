import test from 'node:test'
import assert from 'node:assert/strict'
import * as sb from '../src/components/visual/widgets/kids/science/sortBins.js'
import * as fc from '../src/components/visual/widgets/kids/science/foodChain.js'
import * as lc from '../src/components/visual/widgets/kids/science/lifeCycle.js'
import * as wc from '../src/components/visual/widgets/kids/science/weatherChart.js'
import * as ld from '../src/components/visual/widgets/kids/science/labelDiagram.js'
import * as cm from '../src/components/visual/widgets/kids/science/changeMatter.js'
import { mixedOrder } from '../src/components/visual/widgets/kids/science/order.js'
import { DIAGRAMS, pillWidth } from '../src/components/visual/widgets/kids/science/diagrams.js'
import { SCIENCE_LOGIC } from '../src/components/visual/widgets/kids/science/logic.js'
import { isGated, checkGoal, goalSupported, validateWidget, KID_WIDGET_LOGIC } from '../src/components/visual/widgets/kids/goals.js'

const bins = [{ id: 'solid', label: 'Solid' }, { id: 'liquid', label: 'Liquid' }]
const cards = [{ label: 'rock', emoji: '🪨', bin: 'solid' }, { label: 'milk', emoji: '🥛', bin: 'liquid' }, { label: 'spoon', emoji: '🥄', bin: 'solid' }]

test('sort bins: a card goes only in its own bin', () => {
  let s = sb.initSort({ cards })
  assert.equal(sb.drop(s, 'solid', cards), s, 'nothing picked, nothing happens')
  s = sb.select(s, 1)
  assert.equal(s.selected, 1)
  s = sb.drop(s, 'solid', cards)
  assert.equal(s.placed[1], null)
  assert.equal(s.misses, 1)
  assert.equal(s.selected, 1, 'a wrong bin keeps the card picked')
  s = sb.drop(s, 'liquid', cards)
  assert.equal(s.placed[1], 'liquid')
  assert.equal(s.selected, null)
  assert.equal(sb.select(s, 1), s, 'a sorted card cannot be picked again')
  assert.equal(sb.goalMet({ type: 'sorted', value: 1 }, s), true)
  assert.equal(sb.goalMet({ type: 'all-sorted' }, s), false)
  s = sb.drop(sb.select(s, 0), 'solid', cards)
  s = sb.drop(sb.select(s, 2), 'solid', cards)
  assert.deepEqual(sb.inBin(s, 'solid'), [0, 2])
  assert.equal(sb.goalMet({ type: 'all-sorted' }, s), true)
})
test('sort bins: tapping the picked card again keeps it picked; another card switches', () => {
  const s = sb.select(sb.initSort({ cards }), 0)
  assert.equal(sb.select(s, 0), s)
  assert.equal(sb.select(s, 2).selected, 2)
})
test('sort bins: validation', () => {
  assert.deepEqual(sb.validate({ bins, cards }), [])
  assert.ok(sb.validate({ bins: [bins[0]], cards }).length)
  assert.ok(sb.validate({ bins, cards: [...cards, { label: 'x', bin: 'gas' }] }).some(e => e.includes('bin')))
  assert.ok(sb.validate({ bins, cards: [{ label: 'a', bin: 'solid', pic: 'nope' }, cards[1]] }).some(e => e.includes('pic')))
  assert.ok(sb.validate({ bins: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], cards }).length)
})

test('mixed order is fixed, never already in order, and keeps every card', () => {
  for (let n = 2; n <= 5; n++) {
    for (const given of [0, 1]) {
      const m = mixedOrder(n, given)
      assert.deepEqual([...m].sort(), Array.from({ length: n - given }, (_, i) => given + i))
      if (m.length > 1) assert.ok(m.some((v, i) => i > 0 && v < m[i - 1]), `n ${n} given ${given}: ${m}`)
      assert.deepEqual(mixedOrder(n, given), m)
    }
  }
})

const chain = [
  { label: 'Sun', emoji: '☀️', role: 'sun' },
  { label: 'grass', emoji: '🌱', role: 'producer' },
  { label: 'grasshopper', emoji: '🦗', role: 'consumer' },
  { label: 'frog', emoji: '🐸', role: 'consumer' },
  { label: 'hawk', emoji: '🦅', role: 'consumer' },
]
test('food chain: links go in only in order, then roles are labeled', () => {
  let s = fc.initChain({})
  s = fc.placeLink(s, 2, chain)
  assert.deepEqual(s.placed, [])
  assert.equal(s.wrong, 2)
  for (const i of [0, 1, 2, 3, 4]) s = fc.placeLink(s, i, chain)
  assert.deepEqual(s.placed, [0, 1, 2, 3, 4])
  const report = { ...s, n: 5, toLabel: fc.needsLabel(chain) }
  assert.equal(fc.goalMet({ type: 'ordered' }, report), true)
  assert.equal(fc.goalMet({ type: 'labeled' }, report), false)
  assert.equal(fc.nextToLabel(s, chain), 1, 'the sun is not labeled')
  s = fc.labelRole(s, 1, 'consumer', chain)
  assert.equal(s.labels[1], undefined)
  assert.equal(s.wrong, 'role-1')
  s = fc.labelRole(s, 1, 'producer', chain)
  for (const i of [2, 3, 4]) s = fc.labelRole(s, i, 'consumer', chain)
  assert.equal(fc.nextToLabel(s, chain), null)
  assert.equal(fc.goalMet({ type: 'labeled' }, { ...s, n: 5, toLabel: fc.needsLabel(chain) }), true)
})
test('food chain: given 1 starts with the first link placed; validation', () => {
  assert.deepEqual(fc.initChain({ given: 1 }).placed, [0])
  assert.deepEqual(fc.validate({ chain }), [])
  assert.ok(fc.validate({ chain: chain.slice(0, 2) }).length)
  assert.ok(fc.validate({ chain: [chain[1], chain[0], chain[2]] }).some(e => e.includes('sun')))
  assert.ok(fc.validate({ chain: [{ label: 'x', role: 'boss' }, chain[1], chain[2]] }).length)
})

const butterfly = [{ label: 'egg', pic: 'butterfly-egg' }, { label: 'caterpillar', emoji: '🐛' }, { label: 'chrysalis', pic: 'chrysalis' }, { label: 'butterfly', emoji: '🦋' }]
test('life cycle: first stage given, the rest in order', () => {
  let s = lc.initCycle({})
  assert.deepEqual(s.placed, [0])
  s = lc.placeStage(s, 3, butterfly)
  assert.equal(s.tries, 1)
  s = lc.placeStage(lc.placeStage(lc.placeStage(s, 1, butterfly), 2, butterfly), 3, butterfly)
  assert.equal(lc.goalMet({ type: 'ordered' }, { ...s, n: 4 }), true)
  assert.equal(lc.goalMet({ type: 'ordered' }, { ...lc.initCycle({}), n: 4 }), false)
  const p = lc.slotPosition(0, 4, 100, 100, 50)
  assert.deepEqual([Math.round(p.x), Math.round(p.y)], [100, 50])
  assert.deepEqual(lc.validate({ stages: butterfly }), [])
  assert.ok(lc.validate({ stages: butterfly.slice(0, 2) }).length)
})

const week = [
  { day: 'Mon', weather: 'sunny', temp: 70 }, { day: 'Tue', weather: 'rainy', temp: 55 },
  { day: 'Wed', weather: 'sunny', temp: 80 }, { day: 'Thu', weather: 'cloudy', temp: 65 },
  { day: 'Fri', weather: 'rainy', temp: 60 },
]
test('weather chart: tallying counts each day once', () => {
  let s = wc.initWeather({ days: week })
  assert.deepEqual(wc.tally(week, s.counted).map(t => t.count), [0, 0, 0])
  s = wc.tapDay(s, 0); s = wc.tapDay(s, 2); s = wc.tapDay(s, 2)
  assert.deepEqual(wc.tally(week, s.counted), [{ kind: 'sunny', count: 2, total: 2 }, { kind: 'cloudy', count: 0, total: 1 }, { kind: 'rainy', count: 0, total: 2 }])
  assert.equal(wc.goalMet({ type: 'tallied' }, { ...s, days: week }), false)
  for (const i of [1, 3, 4]) s = wc.tapDay(s, i)
  assert.equal(wc.goalMet({ type: 'tallied' }, { ...s, days: week }), true)
})
test('weather chart: read mode, warmest, coldest, picked, scale', () => {
  let s = wc.initWeather({ days: week, mode: 'read' })
  assert.ok(s.counted.every(Boolean))
  s = wc.tapDay(s, 2, 'read')
  assert.equal(wc.goalMet({ type: 'warmest' }, { ...s, days: week }), true)
  assert.equal(wc.goalMet({ type: 'coldest' }, { ...s, days: week }), false)
  assert.equal(wc.goalMet({ type: 'picked', day: 'Wed' }, { ...s, days: week }), true)
  assert.equal(wc.warmest(week), 2)
  assert.equal(wc.coldest(week), 1)
  assert.deepEqual(wc.scale(week), { lo: 50, hi: 90, tick: 5, label: 10 })
  assert.deepEqual(wc.validate({ days: week }), [])
  assert.ok(wc.validate({ days: [{ day: 'Mon', weather: 'foggy', temp: 70 }, ...week] }).length)
  assert.ok(wc.validate({ days: [{ day: 'Mon', weather: 'sunny', temp: 72 }, ...week.slice(1)] }).some(e => e.includes('multiple of 5')))
})

test('diagrams: every spot and label pill sits inside the drawing, ids unique', () => {
  assert.ok(Object.keys(DIAGRAMS).length >= 6)
  for (const [id, d] of Object.entries(DIAGRAMS)) {
    assert.ok(d.title && d.width && d.height, id)
    assert.equal(new Set(d.spots.map(s => s.id)).size, d.spots.length, id)
    assert.equal(new Set(d.spots.map(s => s.label)).size, d.spots.length, id)
    for (const s of d.spots) {
      assert.ok(s.x >= 20 && s.x <= d.width - 20 && s.y >= 20 && s.y <= d.height - 20, `${id} ${s.id} spot`)
      const w = pillWidth(s.label)
      assert.ok(s.lx - w / 2 >= 0 && s.lx + w / 2 <= d.width && s.ly >= 14 && s.ly <= d.height - 14, `${id} ${s.id} label pill`)
      assert.ok(s.info && s.info.length < 90, `${id} ${s.id} info`)
    }
    for (const shape of d.shapes) assert.ok(['circle', 'ellipse', 'rect', 'path', 'polygon', 'line', 'text'].includes(shape.el), `${id} ${shape.el}`)
  }
})
test('label diagram: label mode picks a spot, then its name', () => {
  const props = { diagram: 'plant' }
  let s = ld.initLabels()
  assert.equal(ld.chooseLabel(s, 'roots', props), s, 'no spot picked yet')
  s = ld.tapSpot(s, 'roots', props)
  assert.equal(s.active, 'roots')
  s = ld.chooseLabel(s, 'stem', props)
  assert.equal(s.misses, 1)
  assert.equal(s.active, 'roots')
  s = ld.chooseLabel(s, 'roots', props)
  assert.deepEqual(s.done, ['roots'])
  assert.equal(ld.goalMet({ type: 'count', value: 1 }, { ...s, n: 4 }), true)
  assert.equal(ld.goalMet({ type: 'done' }, { ...s, n: 4 }), false)
  assert.deepEqual(ld.labelChoices(props), ['flower', 'leaf', 'roots', 'stem'])
  assert.deepEqual(ld.labelChoices({ diagram: 'plant', parts: ['leaf', 'roots'], distractors: ['bark'] }), ['bark', 'leaf', 'roots'])
})
test('label diagram: find mode asks for parts in order', () => {
  const props = { diagram: 'fish', mode: 'find', parts: ['tail', 'gills'] }
  let s = ld.initLabels()
  assert.equal(ld.target(s, props), 'tail')
  s = ld.tapSpot(s, 'gills', props)
  assert.equal(s.wrong, 'gills')
  s = ld.tapSpot(ld.tapSpot(s, 'tail', props), 'gills', props)
  assert.deepEqual(s.done, ['tail', 'gills'])
  assert.equal(ld.target(s, props), null)
  assert.equal(ld.goalMet({ type: 'done' }, { ...s, n: 2 }), true)
  assert.deepEqual(ld.validate(props), [])
  assert.ok(ld.validate({ diagram: 'dragon' }).length)
  assert.ok(ld.validate({ diagram: 'fish', parts: ['tail', 'wings'] }).length)
  assert.ok(ld.validate({ diagram: 'fish', distractors: ['tail'] }).length)
})

test('change matter: do an action, then answer same and back', () => {
  const props = { object: 'paper', ask: ['same', 'back'] }
  assert.deepEqual(cm.actionsFor(props), ['cut', 'fold'])
  assert.deepEqual(cm.questionsFor(props, 'cut'), ['same', 'back'])
  assert.deepEqual(cm.questionsFor(props, 'fold'), ['same'], 'no back question when the answer is not clear')
  let s = cm.initChange()
  assert.equal(cm.answer(s, true, props), s)
  s = cm.doAction(s, 'cut', props)
  assert.equal(cm.nextQuestion(s, props), 'same')
  s = cm.answer(s, false, props)
  assert.equal(s.misses, 1)
  s = cm.answer(s, true, props)
  assert.equal(cm.nextQuestion(s, props), 'back')
  s = cm.answer(s, false, props)
  assert.equal(cm.actionDone(s, props, 'cut'), true)
  assert.equal(cm.allDone(s, props), false)
  s = cm.answer(cm.doAction(s, 'fold', props), true, props)
  assert.equal(cm.allDone(s, props), true)
  assert.equal(cm.goalMet({ type: 'done' }, { ...s, allDone: true }), true)
  assert.equal(cm.goalMet({ type: 'tried', value: 1 }, { ...s, doneCount: 2 }), true)
})
test('change matter: every change keeps the same stuff, art and actions are known', () => {
  for (const [id, obj] of Object.entries(cm.OBJECTS)) {
    assert.ok(obj.label && obj.art, id)
    for (const [a, change] of Object.entries(obj.actions)) {
      assert.ok(cm.ACTIONS[a], `${id} ${a}`)
      assert.equal(change.same, true, `${id} ${a}`)
      assert.ok(change.art && change.after && change.why, `${id} ${a}`)
    }
  }
  assert.deepEqual(cm.validate({ object: 'ice' }), [])
  assert.ok(cm.validate({ object: 'ice', actions: ['cut'] }).length)
  assert.ok(cm.validate({ object: 'lava' }).length)
  assert.ok(cm.validate({ object: 'ice', ask: ['why'] }).length)
})

test('goals: science widgets plug into the kid goal contract', () => {
  for (const id of Object.keys(SCIENCE_LOGIC)) {
    assert.equal(KID_WIDGET_LOGIC[id], SCIENCE_LOGIC[id], id)
    assert.ok(Array.isArray(SCIENCE_LOGIC[id].goalTypes) && SCIENCE_LOGIC[id].goalTypes.length, id)
  }
  const step = { type: 'widget', widget: 'sort-bins', props: { bins, cards }, goal: { type: 'all-sorted', hint: 'Sort them all.' } }
  assert.equal(isGated(step), true)
  assert.equal(goalSupported('sort-bins', { type: 'nope' }), false)
  assert.equal(checkGoal('sort-bins', step.goal, { placed: ['solid', 'liquid', 'solid'] }), true)
  assert.deepEqual(validateWidget('sort-bins', step.props), [])
})
