import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { needsYou, missedDays, waitingCheckup, fluencyDue, todayPlan, appTime, questParts } from '../src/components/family/shell/needs.js'
import { SECTIONS, sectionFor, sectionPath, sectionsFor, chosenChild } from '../src/components/family/shell/sections.js'
import { parseGuide, blocksOf } from '../src/components/family/shell/guide.js'

const rush = { id: 'rush', name: 'Rush' }, jett = { id: 'jett', name: 'Jett' }
const DATES = { '2026-12-14': 'Mon', '2026-12-15': 'Tue', '2026-12-16': 'Wed', '2026-12-17': 'Thu', '2026-12-18': 'Fri', '2026-12-19': 'Sat', '2026-12-21': 'Mon', '2026-12-22': 'Tue' }
const day = (d, planned, completed = planned, skipped = 0) => ({ day: d, label: DATES[d], date: `Dec ${Number(d.slice(8))}`, schoolDay: !['Sat', 'Sun'].includes(DATES[d]), planned, completed, skipped })
const week = (days, extra = {}) => ({ days, empty: false, skills: { stuck: [] }, ...extra })
const quiet = { child: rush, planned: true, runs: [], checks: [{ school_day: '2026-12-14' }], week: week([day('2026-12-21', 9)]), lastWeek: week([day('2026-12-18', 9)]) }
const ids = items => items.map(item => item.id)

test('nothing waiting gives an empty list', () => {
  assert.deepEqual(needsYou({ today: '2026-12-22', waiting: { rush: 0 }, children: [quiet] }), [])
})

test('each kind of waiting item, with its section', () => {
  const items = needsYou({ today: '2026-12-22', waiting: { rush: 2, jett: 1 }, children: [
    { ...quiet, checks: [], runs: [{ finished_at: '2026-12-21T15:00:00Z', outcome: {}, applied: false, lesson_title: 'Getting Started Check-up' }],
      lastWeek: week([day('2026-12-17', 9), day('2026-12-18', 0)]), week: week([day('2026-12-21', 9, 4)], { skills: { stuck: [{ name: 'Plus 9' }] } }) },
    { child: jett, planned: false, runs: [] },
  ] })
  assert.deepEqual(items.map(i => [i.id, i.section, i.hash || '']), [['checkup-rush', 'checkups', ''], ['review', 'review', ''], ['missed-rush', 'reports', ''], ['stuck-rush', 'reports', ''], ['fluency-rush', 'checkups', '#fluency']])
  assert.equal(items[1].title, '3 pieces of work to review')
  assert.equal(items[1].detail, 'Rush 2, Jett 1')
  assert.equal(items[2].detail, 'Not opened: Fri Dec 18. Left unfinished: Mon Dec 21.')
})

test('the weekly summary shows Friday to Sunday, and only for a week with something in it', () => {
  const on = today => ids(needsYou({ today, children: [quiet] })).includes('summary')
  assert.deepEqual(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map(on), [false, true, true, true, false])
  assert.equal(ids(needsYou({ today: '2026-12-18', children: [{ ...quiet, week: week([], { empty: true }) }] })).includes('summary'), false)
})

test('a free-choice child never gets plan, fluency, skill or summary items', () => {
  assert.deepEqual(needsYou({ today: '2026-12-18', waiting: {}, children: [{ child: jett, planned: false, runs: [], checks: [], week: null, lastWeek: null }] }), [])
})

test('parts that could not be read add nothing', () => {
  assert.deepEqual(needsYou({ today: '2026-12-18', waiting: null, children: [{ child: rush, planned: true, runs: null, checks: null, week: null, lastWeek: null }] }), [])
})

test('missed days: looks back three school days, not past the first plan, not at sick days, weekends or today', () => {
  const names = r => [r.unopened.map(d => d.day), r.unfinished.map(d => d.day)]
  const days = [day('2026-12-14', 9, 1), day('2026-12-15', 9, 0, 9), day('2026-12-16', 9, 8), day('2026-12-17', 9, 7, 2), day('2026-12-18', 0), day('2026-12-19', 9, 1), day('2026-12-21', 9, 0)]
  assert.deepEqual(names(missedDays(days, '2026-12-21')), [['2026-12-18'], ['2026-12-16']])
  assert.deepEqual(names(missedDays(days, '2026-12-17')), [[], ['2026-12-14', '2026-12-16']], 'the skipped day is a rest day')
  assert.deepEqual(names(missedDays([day('2026-12-16', 0), day('2026-12-17', 0), day('2026-12-18', 9, 9)], '2026-12-21')), [[], []], 'before the first plan')
  assert.deepEqual(names(missedDays([day('2026-12-18', 0)], '2026-12-21')), [[], []], 'no plans at all')
})

test('only the newest finished check-up can be waiting', () => {
  const run = (finished_at, applied, outcome = {}) => ({ finished_at, applied, outcome })
  assert.equal(waitingCheckup([run('2026-12-01', false), run('2026-12-10', true)]), null)
  assert.ok(waitingCheckup([run('2026-12-10', false), run('2026-12-01', true)]))
  assert.equal(waitingCheckup([run(null, false, null)]), null)
})

test('fluency is due after three weeks, or when there is none', () => {
  assert.deepEqual(fluencyDue([], '2026-12-22'), { due: true, last: null })
  assert.equal(fluencyDue([{ school_day: '2026-12-01' }], '2026-12-22').due, false)
  assert.deepEqual(fluencyDue([{ school_day: '2026-10-01' }, { school_day: '2026-11-30' }], '2026-12-22'), { due: true, last: '2026-11-30' })
})

test('today plan, app time and quest', () => {
  const steps = [{ completed: true }, { skipped: true }, {}]
  const plan = todayPlan({ days: [{ day: '2026-12-22', steps }] }, '2026-12-22')
  assert.deepEqual([plan.status, plan.done, plan.total, plan.steps.map(s => s.status)], ['open', 1, 2, ['done', 'skipped', 'todo']])
  assert.equal(todayPlan({ days: [{ day: '2026-12-22', steps: steps.slice(0, 2) }] }, '2026-12-22').status, 'done')
  assert.equal(todayPlan({ days: [{ day: '2026-12-22', steps: [{ skipped: true }] }] }, '2026-12-22').status, 'rest')
  assert.equal(todayPlan(null, '2026-12-22').status, 'none')
  assert.deepEqual(appTime({ daily_minutes_budget: 60, completed_at: ['2026-12-22T15:00:00Z', '2026-12-22T15:10:00Z'] }), { used: 15, budget: 60 })
  assert.deepEqual(appTime(null), { used: 0, budget: null })
  assert.deepEqual(questParts({ parts: [{ id: 'books', count: 7, target: 3, done: true, label: 'x' }] }).map(p => [p.name, p.count]), [['Books logged', 3]])
})

test('sections: every URL resolves, unknown ones do not, four sit in the phone bar', () => {
  for (const s of SECTIONS) { assert.equal(sectionFor(s.path), s); assert.equal(sectionFor(`${s.path}/`), s); assert.equal(sectionPath(s.id), s.path) }
  assert.equal(sectionFor('/parent/nope'), null)
  assert.equal(sectionFor('/'), null)
  assert.equal(SECTIONS.filter(s => s.main).length, 4)
  assert.equal(chosenChild([rush], 'rush'), null, 'one planned child: no picker')
  assert.equal(chosenChild([rush, jett], 'jett'), jett)
  assert.equal(chosenChild([rush, jett], 'zinc'), null)
})

test('sections by account: the family gets every family section, a public account only Family, Account and Support', () => {
  assert.deepEqual(sectionsFor(true).map(s => s.id), ['today', 'week', 'review', 'progress', 'plan', 'reports', 'checkups', 'money', 'print', 'portfolio', 'family', 'guide'])
  assert.deepEqual(sectionsFor(true).filter(s => s.main).map(s => s.id), ['today', 'week', 'review', 'progress'])
  const open = sectionsFor(false)
  assert.deepEqual(open.map(s => [s.id, s.path, s.main]), [['family', '/parent/family', true], ['account', '/parent/account', true], ['help', '/parent/help', true]])
  for (const path of ['/parent', '/parent/week', '/parent/plan', '/parent/money', '/parent/print', '/parent/reports', '/parent/checkups', '/parent/review', '/parent/progress', '/parent/portfolio', '/parent/guide'])
    assert.equal(sectionFor(path, open), null, `${path} is not a public section`)
  for (const s of open) assert.doesNotMatch(`${s.title} ${s.lead || ''}`, /plan|money|report|second grade|homeschool/i)
})

test('the in-app guide has every section and table row of docs/PARENT_GUIDE.md', () => {
  const doc = readFileSync(new URL('../docs/PARENT_GUIDE.md', import.meta.url), 'utf8')
  const guide = parseGuide(doc)
  assert.deepEqual(guide.sections.map(s => s.title), [...doc.matchAll(/^## (.+)$/gm)].map(m => m[1].trim()))
  assert.equal(new Set(guide.sections.map(s => s.id)).size, guide.sections.length, 'link targets are unique')
  const tables = guide.sections.flatMap(s => s.blocks).filter(b => b.kind === 'table')
  assert.equal(tables.reduce((n, t) => n + t.rows.length + 2, 0), [...doc.matchAll(/^\|.*\|\s*$/gm)].length)
  for (const t of tables) for (const row of t.rows) assert.equal(row.length, t.head.length)
})

test('a pipe line that is not a table stays text', () => {
  assert.deepEqual(blocksOf(['| not a table |', 'next']), [{ kind: 'markdown', markdown: '| not a table |\nnext' }])
})
