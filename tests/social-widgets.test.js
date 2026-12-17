import test from 'node:test'
import assert from 'node:assert/strict'
import { seededShuffle, pointInPolygon } from '../src/components/visual/widgets/kids/social/shared.js'
import * as mx from '../src/components/visual/widgets/kids/social/mapExplorer.js'
import { MAPS } from '../src/components/visual/widgets/kids/social/maps.js'
import * as wm from '../src/components/visual/widgets/kids/social/worldMap.js'
import { WORLD, NORTH_AMERICA, TEXAS } from '../src/components/visual/widgets/kids/social/geo.js'
import * as tl from '../src/components/visual/widgets/kids/social/timeline.js'
import * as who from '../src/components/visual/widgets/kids/social/whoDoesIt.js'
import * as srt from '../src/components/visual/widgets/kids/social/sort.js'
import * as gs from '../src/components/visual/widgets/kids/social/goodsServices.js'
import * as sym from '../src/components/visual/widgets/kids/social/symbols.js'
import { SOCIAL_LOGIC } from '../src/components/visual/widgets/kids/social/logic.js'
import { KID_WIDGET_LOGIC, isGated, checkGoal, validateWidget } from '../src/components/visual/widgets/kids/goals.js'

test('seeded shuffle: same seed, same order, never the original order', () => {
  const list = [0, 1, 2, 3]
  assert.deepEqual(seededShuffle(list, 5), seededShuffle(list, 5))
  for (let seed = 0; seed < 40; seed++) {
    const out = seededShuffle(list, seed)
    assert.notDeepEqual(out, list)
    assert.deepEqual(out.slice().sort(), list)
  }
  assert.ok(pointInPolygon([1, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]))
  assert.equal(pointInPolygon([3, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]), false)
})

test('map explorer: three maps, directions, legend', () => {
  assert.deepEqual(Object.keys(MAPS), ['town', 'park', 'ranch'])
  assert.equal(mx.placeInDirection('town', 'pond', 'N'), 'school')
  assert.equal(mx.placeInDirection('town', 'school', 'E'), 'fire-station')
  assert.equal(mx.placeInDirection('town', 'fire-station', 'S'), 'library')
  assert.equal(mx.placeInDirection('town', 'library', 'W'), 'pond')
  assert.equal(mx.placeInDirection('park', 'pond', 'N'), 'playground')
  assert.equal(mx.placeInDirection('park', 'pond', 'S'), 'bridge')
  assert.equal(mx.placeInDirection('ranch', 'pond', 'N'), 'barn')
  assert.equal(mx.placeInDirection('ranch', 'house', 'W'), null, 'nothing is west of the ranch house')
  const kinds = mx.legend('town').map(l => l.kind)
  assert.ok(kinds.includes('bridge') && kinds.includes('river') && kinds.includes('road'))
  assert.equal(new Set(kinds).size, kinds.length)
})

test('map explorer: targets and the task flow', () => {
  assert.ok(mx.matches('town', 'school', 'place:school'))
  assert.ok(mx.matches('town', 'kind:bridge', 'place:bridge'))
  assert.equal(mx.matches('town', 'kind:bridge', 'legend:bridge'), false, 'find it on the map, not in the legend')
  assert.ok(mx.matches('town', 'legend:bridge', 'legend:bridge'))
  assert.ok(mx.matches('town', 'legend', 'legend:park'))
  assert.ok(mx.matches('town', 'compass', 'compass:W'))
  assert.equal(mx.matches('town', 'compass:N', 'compass:S'), false)
  const tasks = [{ prompt: 'Tap the title.', target: 'title' }, { prompt: 'Tap N.', target: 'compass:N' }]
  let s = mx.initMap()
  s = mx.tapHit(s, 'place:school', { map: 'town', tasks })
  assert.equal(s.task, 0)
  assert.equal(s.last.right, false)
  s = mx.tapHit(s, 'title', { map: 'town', tasks })
  s = mx.tapHit(s, 'compass:N', { map: 'town', tasks })
  assert.ok(s.done)
  assert.ok(mx.goalMet({ type: 'done' }, s))
  assert.equal(mx.tapHit(s, 'title', { map: 'town', tasks }), s, 'done stays done')
  let e = mx.initMap()
  for (const h of ['place:school', 'place:school', 'place:pond']) e = mx.tapHit(e, h, { map: 'town' })
  assert.equal(e.tapped.length, 2)
  assert.ok(mx.goalMet({ type: 'tapped', value: 2 }, e))
  assert.equal(mx.goalMet({ type: 'tapped', value: 3 }, e), false)
})

test('map explorer: validation catches a wrong direction or a missing place', () => {
  assert.deepEqual(mx.validate({ map: 'town', tasks: [{ prompt: 'North of the pond?', target: 'school', relation: { dir: 'N', of: 'pond' } }] }), [])
  assert.ok(mx.validate({ map: 'town', tasks: [{ prompt: 'North of the pond?', target: 'library', relation: { dir: 'N', of: 'pond' } }] }).length)
  assert.ok(mx.validate({ map: 'town', tasks: [{ prompt: 'Tap the barn.', target: 'barn' }] }).length)
  assert.ok(mx.validate({ map: 'moon' }).length)
})

test('world map: cities land on the right continent, ocean and country', () => {
  const at = (view, lon, lat) => wm.regionsAt(view, [lon, lat])[0]
  const world = {
    'north-america': [[-87.6, 41.9], [-99.1, 19.4], [-75.7, 45.4], [-45, 70]],
    'south-america': [[-47.9, -15.8], [-58.4, -34.6], [-75, -10]],
    europe: [[2.35, 48.85], [37.6, 55.7], [-3.7, 40.4], [12.5, 41.9], [-1, 52.5]],
    africa: [[31.2, 30], [36.8, -1.3], [3.4, 6.5], [20.5, -33], [47, -19]],
    asia: [[116.4, 39.9], [77.2, 28.6], [139.7, 35.7], [100.5, 13.7], [46.7, 24.7], [90, 62]],
    australia: [[151.2, -33.9], [133.9, -23.7], [115.9, -31.9], [175, -41]],
    antarctica: [[0, -80], [-120, -79]],
    pacific: [[-150, 0], [-140, 30], [170, -20], [160, 30], [-100, -30]],
    atlantic: [[-30, 20], [-40, 40], [-20, -20], [-60, 30]],
    indian: [[75, -20], [65, 10], [90, 5], [100, -30]],
    arctic: [[0, 85], [-150, 75], [80, 82]],
    southern: [[-30, -62], [100, -62]],
  }
  for (const [id, points] of Object.entries(world)) for (const [lon, lat] of points) assert.equal(at('world', lon, lat), id, `${lon}, ${lat} should be ${id}`)
  const na = {
    texas: [[-97.7, 30.3], [-96.8, 32.8], [-95.4, 29.8], [-98.5, 29.4], [-106.4, 31.8], [-101.8, 35.2]],
    'united-states': [[-105, 39.7], [-87.6, 41.9], [-74, 40.8], [-149.9, 61.2], [-122.4, 37.8], [-84.4, 33.7], [-93, 31.5]],
    canada: [[-79.4, 43.7], [-123.1, 49.3], [-114, 51], [-75.7, 45.4], [-100, 60]],
    mexico: [[-99.1, 19.4], [-103.3, 20.7], [-100.3, 25.7], [-89.6, 21]],
    gulf: [[-90, 26], [-94, 27]],
    pacific: [[-140, 30], [-110, 15]],
    atlantic: [[-60, 35], [-72, 30]],
  }
  for (const [id, points] of Object.entries(na)) for (const [lon, lat] of points) assert.equal(at('north-america', lon, lat), id, `NA ${lon}, ${lat} should be ${id}`)
  assert.deepEqual(wm.regionsAt('north-america', [-97.7, 30.3]), ['texas', 'united-states'])
  assert.equal(at('north-america', -106.6, 31.2), 'mexico', 'Ciudad Juarez is across the Rio Grande from El Paso')
  assert.equal(at('north-america', -93.2, 30.2), 'united-states', 'Lake Charles is in Louisiana, not Texas')
})

test('world map: seven continents, five oceans, simple shapes', () => {
  assert.equal(WORLD.continents.length, 7)
  assert.equal(WORLD.oceans.length, 5)
  assert.deepEqual(NORTH_AMERICA.continents.map(c => c.id), ['canada', 'united-states', 'mexico', 'texas'])
  assert.ok(TEXAS.length > 20)
  for (const r of [...wm.regions('world'), ...wm.regions('north-america')]) {
    assert.ok(r.name && r.shapes.length, r.id)
    const [lon, lat] = r.label
    if (r.kind === 'land' && r.id !== 'antarctica') assert.ok(r.shapes.some(s => pointInPolygon([lon, lat], s)), `${r.id} label sits on its land`)
  }
})

test('world map: learn and find', () => {
  let s = wm.initWorld()
  s = wm.tap(s, 'africa', { view: 'world' })
  s = wm.tap(s, 'africa', { view: 'world' })
  s = wm.tap(s, 'pacific', { view: 'world' })
  assert.deepEqual(s.tapped, ['africa', 'pacific'])
  assert.ok(wm.goalMet({ type: 'tapped', value: 2 }, s))
  assert.ok(wm.goalMet({ type: 'tapped', ids: ['africa'] }, s))
  assert.equal(wm.goalMet({ type: 'tapped', ids: ['asia'] }, s), false)
  const opts = { view: 'north-america', mode: 'find', targets: ['united-states', 'mexico'] }
  let f = wm.initWorld()
  f = wm.tap(f, 'canada', opts)
  assert.equal(f.found, 0)
  assert.equal(f.last.right, false)
  f = wm.tap(f, 'texas', opts)
  assert.equal(f.found, 1, 'Texas is part of the United States')
  f = wm.tap(f, 'mexico', opts)
  assert.ok(f.done && wm.goalMet({ type: 'found' }, f))
  assert.equal(wm.tap(f, 'canada', opts), f)
  assert.equal(wm.tap(wm.initWorld(), 'atlantis', opts).found, 0)
  assert.ok(wm.validate({ mode: 'find' }).length)
  assert.ok(wm.validate({ mode: 'find', targets: ['texas'] }).length, 'texas is not on the world view')
  assert.deepEqual(wm.validate({ view: 'north-america', mode: 'find', targets: ['texas'] }), [])
})

test('timeline: tray is shuffled, cards go in order, zones must run past to future', () => {
  const events = [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }]
  assert.notDeepEqual(tl.trayOrder(events), [0, 1, 2, 3])
  let s = tl.initTimeline(4)
  s = tl.place(s, 2)
  assert.equal(s.placed, 0)
  for (const i of [0, 1, 2]) s = tl.place(s, i)
  assert.equal(tl.goalMet({ type: 'ordered' }, s), false)
  s = tl.place(s, 3)
  assert.ok(tl.goalMet({ type: 'ordered' }, s))
  assert.equal(tl.place(s, 0), s)
  let h = tl.initTimeline(3, 'show')
  for (const i of [0, 1, 1, 2]) h = tl.hear(h, i)
  assert.ok(tl.goalMet({ type: 'heard' }, h))
  assert.deepEqual(tl.validate({ events: events.slice(0, 3) }), [])
  assert.ok(tl.validate({ events: events.slice(0, 2) }).length)
  assert.ok(tl.validate({ zones: true, events: [{ label: 'x', time: 'future' }, { label: 'y', time: 'past' }, { label: 'z', time: 'present' }] }).length)
})

test('who does it: leaders and helpers match one pair at a time', () => {
  const { pairs } = who.resolve({ set: 'leaders' })
  assert.deepEqual(pairs.map(p => p.left.label), ['Mayor', 'Governor', 'President'])
  assert.notDeepEqual(who.rightOrder(pairs), [0, 1, 2])
  let s = who.initMatch(3)
  s = who.pickLeft(s, 0)
  s = who.pickRight(s, 2)
  assert.equal(s.last.ok, false)
  assert.equal(s.matched.length, 0)
  for (const i of [0, 1, 2]) { s = who.pickRight(s, i); s = who.pickLeft(s, i) }
  assert.ok(who.goalMet({ type: 'matched' }, s))
  assert.equal(who.pickLeft(s, 0), s)
  assert.deepEqual(who.validate({ set: 'helpers' }), [])
  assert.ok(who.validate({ set: 'dragons' }).length)
  assert.ok(who.validate({ pairs: [{ left: { label: 'a' }, right: {} }, { left: { label: 'b' }, right: { label: 'c' } }] }).length)
})

test('sorting: one card at a time, wrong bins do not move on', () => {
  const items = [{ label: 'apple', bin: 'good' }, { label: 'haircut', bin: 'service' }]
  let s = srt.initSort(2)
  s = srt.choose(s, 'service', items)
  assert.equal(s.index, 0)
  s = srt.choose(s, 'good', items)
  s = srt.choose(s, 'service', items)
  assert.ok(srt.goalMet({ type: 'sorted' }, s))
  assert.equal(srt.choose(s, 'good', items), s)
  for (const kind of Object.keys(gs.KINDS)) assert.deepEqual(gs.validate({ kind }), [], kind)
  assert.ok(gs.validate({ kind: 'good-service', items: [{ label: 'x', bin: 'nope' }, { label: 'y', bin: 'good' }, { label: 'z', bin: 'good' }] }).length)
})

test('shop: budget limits choices, the jar takes deposits and withdrawals', () => {
  const items = [{ id: 'ball', price: 4 }, { id: 'book', price: 3 }, { id: 'pencil', price: 1 }]
  let s = gs.initShop(5)
  s = gs.buy(s, 'ball', items)
  assert.equal(s.left, 1)
  s = gs.buy(s, 'book', items)
  assert.equal(s.last.action, 'too-much')
  assert.deepEqual(s.basket, ['ball'], 'scarcity: you cannot have both')
  assert.ok(gs.goalMet({ type: 'bought' }, s))
  assert.ok(gs.goalMet({ type: 'bought', item: 'ball' }, s))
  s = gs.buy(s, 'ball', items)
  assert.equal(s.left, 5, 'tap again to put it back')
  s = gs.deposit(gs.deposit(s))
  assert.equal(s.jar, 2)
  assert.equal(s.left, 3)
  assert.ok(gs.goalMet({ type: 'saved', value: 2 }, s))
  s = gs.withdraw(s)
  assert.ok(gs.goalMet({ type: 'withdrew' }, s))
  assert.equal(s.jar, 1)
  assert.equal(gs.withdraw(gs.withdraw(s)).jar, 0)
  assert.equal(gs.deposit(gs.initShop(0)).jar, 0)
  assert.equal(gs.money(5), '$5')
  assert.equal(gs.money(25, 'cent'), '25¢')
  assert.deepEqual(gs.validate({ mode: 'shop', budget: 5, jar: true, items: [{ id: 'a', label: 'A', price: 2 }] }), [])
  assert.ok(gs.validate({ mode: 'shop', budget: 1, items: [{ id: 'a', label: 'A', price: 2 }] }).length, 'something must fit the budget')
})

test('symbols: flip cards and correct flags', () => {
  assert.ok(sym.cardInfo('alamo').meaning.includes('San Antonio'))
  assert.equal(sym.cardInfo('nope'), null)
  let s = sym.initCards(2)
  s = sym.flip(s, 0)
  s = sym.flip(s, 0)
  assert.deepEqual(s.open, [])
  assert.ok(sym.goalMet({ type: 'flipped', value: 1 }, s))
  assert.equal(sym.goalMet({ type: 'all-flipped' }, s), false)
  s = sym.flip(s, 1)
  assert.ok(sym.goalMet({ type: 'all-flipped' }, s))
  assert.ok(sym.validate({ cards: ['us-flag', 'unicorn'] }).length)
  const flag = sym.usFlagLayout()
  assert.equal(flag.stripes.length, 13)
  assert.equal(flag.stripes[0].color, 'red')
  assert.equal(flag.stripes[12].color, 'red')
  assert.equal(flag.stripes.filter(x => x.color === 'red').length, 7)
  assert.equal(flag.stars.length, 50)
  assert.equal(new Set(flag.stars.map(([, y]) => y)).size, 9)
  assert.ok(Math.abs(flag.canton.h - 7 * flag.stripes[0].h) < 1e-9, 'the canton covers the top 7 stripes')
  assert.ok(flag.stars.every(([x, y]) => x < flag.canton.w && y < flag.canton.h))
})

test('goal contract covers every social widget', () => {
  for (const [id, logic] of Object.entries(SOCIAL_LOGIC)) {
    assert.equal(KID_WIDGET_LOGIC[id], logic, id)
    assert.ok(Array.isArray(logic.goalTypes) && logic.goalTypes.length, id)
    assert.equal(typeof logic.goalMet, 'function')
    assert.equal(typeof logic.validate, 'function')
    assert.ok(isGated({ type: 'widget', widget: id, goal: { type: logic.goalTypes[0] } }), id)
    assert.equal(checkGoal(id, { type: logic.goalTypes[0] }, null), false)
  }
  assert.equal(isGated({ type: 'widget', widget: 'world-map', goal: { type: 'fly' } }), false)
  assert.ok(validateWidget('symbols', {}).length)
})
