import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { investigationRow, investigationProblem, hasLog, predictPrompt, DEFAULT_PREDICT, MAX_TEXT } from '../src/lib/investigation.js'
import { KINDS } from '../src/lib/workItems.js'

const activity = { title: 'Melt Race', materials: ['ice'], steps: ['Wait.'], predict: 'Which ice cube will melt first?', talk: 'Why did one melt faster?' }

test('a log needs what happened or a drawing', () => {
  assert.match(investigationProblem({}), /what happened/)
  assert.match(investigationProblem({ predicted: 'the sunny one', happened: '   ' }), /what happened/)
  assert.equal(investigationProblem({ happened: 'It melted.' }), null)
  assert.equal(investigationProblem({ drew: true }), null)
})

test('the work item: typed when there are words, paper when only drawn', () => {
  const row = investigationRow('p1', 'l1', { activity, predicted: ' The sunny one ', happened: 'The sunny one melted first.', drew: false })
  assert.deepEqual(row, {
    profile_id: 'p1', lesson_id: 'l1', kind: 'investigation', mode: 'typed',
    title: 'Science log: Melt Race',
    prompt: 'Try it at home: Melt Race\nPredict: Which ice cube will melt first?\nTalk about it: Why did one melt faster?',
    body: 'I predicted: The sunny one\nWhat happened: The sunny one melted first.',
    planner: [], checklist: [{ item: 'I drew it on paper', checked: false }],
  })
  const paper = investigationRow('p1', undefined, { activity: { title: 'Box Guitar' }, drew: true })
  assert.equal(paper.mode, 'paper'); assert.equal(paper.body, null); assert.equal(paper.lesson_id, null)
  assert.equal(paper.checklist[0].checked, true)
  assert.match(paper.prompt, new RegExp(DEFAULT_PREDICT.replace('?', '\\?')))
  const long = investigationRow('p1', null, { activity, happened: 'x'.repeat(MAX_TEXT + 50) })
  assert.equal(long.body, `What happened: ${'x'.repeat(MAX_TEXT)}`)
  assert.ok(KINDS.includes('investigation'), 'saveWorkItem keeps the kind')
})

test('which activities get a log, and their prompt', () => {
  assert.equal(hasLog(activity), true)
  assert.equal(hasLog({ ...activity, log: false }), false)
  assert.equal(hasLog(null), false)
  assert.equal(predictPrompt(activity), activity.predict)
  assert.equal(predictPrompt({ predict: '  ' }), DEFAULT_PREDICT)
})

test('every science lesson asks for a prediction that ends with a question mark', () => {
  const dir = new URL('../public/content/science-2/', import.meta.url)
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const a = JSON.parse(readFileSync(new URL(file, dir), 'utf8')).activity
    assert.ok(hasLog(a), file)
    assert.ok(typeof a.predict === 'string' && a.predict.endsWith('?') && a.predict.length <= 120, `${file} predict`)
    assert.ok(!a.predict.includes('\u2014'), `${file} em dash`)
  }
})

test('the kind is added by its own re-runnable script, after setup_review.sql', () => {
  const sql = readFileSync(new URL('../scripts/setup_investigation_log.sql', import.meta.url), 'utf8')
  assert.match(sql, /DROP CONSTRAINT IF EXISTS work_items_kind_check/)
  assert.match(sql, /'writing', 'short_response', 'reading_log', 'investigation'/)
  assert.match(sql, /setup_review\.sql first/)
  assert.ok(!sql.includes('\u2014'))
})
