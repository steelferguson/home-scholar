import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PLAN, onPlanDay, changeKind, slotProblem, toTemplateJson } from '../src/lib/dailyPlan.js'
import { forecastDay } from '../src/lib/planForecast.js'
import { weekMinutes } from '../src/lib/planPace.js'
import { planWeek } from '../src/lib/printables/plan.js'
import { swapInTimesTables } from '../src/lib/timesTables.js'

test('everyday plans stay intact and a weekend can have just four fact sets', () => {
  const slots = DEFAULT_PLAN.map(s => s.paid ? s : { ...s, config: { ...s.config, iso_days: [1,2,3,4,5] } })
  for (const day of [1,2,3,4,5,6,7]) {
    assert.equal(DEFAULT_PLAN.filter(s => onPlanDay(s, day)).length, DEFAULT_PLAN.length)
    assert.equal(slots.filter(s => onPlanDay(s, day)).length, day < 6 ? slots.length : 4)
  }
  for (const bad of [null, [], [1,1], [0], [8], ['1']]) assert.ok(slotProblem({kind:'review',config:{iso_days:bad}}))
})
test('changes preserve days and page estimates follow the same rules as the builder', () => {
  const slots = [{kind:'offline',config:{title:'Practice',iso_days:[2,6]}}, { ...DEFAULT_PLAN[1],config:{...DEFAULT_PLAN[1].config,iso_days:[2]} }]
  assert.deepEqual(changeKind(slots[1],'review',[]).config.iso_days,[2])
  assert.deepEqual(swapInTimesTables(slots)[1].config.iso_days,[2])
  assert.deepEqual(toTemplateJson(slots)[0].config.iso_days,[2,6])
  assert.deepEqual(planWeek(slots)[0].cells,[null,'Practice',null,null,null,'Practice',null])
  assert.equal(weekMinutes(slots)[0].minutes,0)
  assert.equal(forecastDay(new Map(),slots,'2027-01-02').length,1)
  assert.equal(forecastDay(new Map(),slots,'2027-01-03').length,0)
})
