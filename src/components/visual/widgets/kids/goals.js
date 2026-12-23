// The goal contract for kid widget steps (see docs/KID_WIDGETS.md).
//
// A widget step may carry `"goal": { "type": ..., ...params, "hint": "..." }`.
// The kid player passes the widget an `onState(state)` callback; the widget
// calls it after every change the child makes. The player asks checkGoal()
// whether that state meets the goal, and unlocks Next once it does (it stays
// unlocked). A goal this app version does not understand never locks a step:
// isGated() is false for it, so newer content cannot soft-lock older apps.
import * as tenFrame from './tenFrame.js'
import * as numberLine from './numberLine.js'
import * as baseTen from './baseTen.js'
import * as numberBond from './numberBond.js'
import * as counters from './counters.js'
import * as equalGroups from './equalGroups.js'
import * as arrayGrid from './arrayGrid.js'
import * as fairShare from './fairShare.js'
import * as factFamily from './factFamily.js'
import * as hundredChart from './hundredChart.js'
import { SCIENCE_LOGIC } from './science/logic.js'
import { STRAND_LOGIC } from './strands/logic.js'
import { SOCIAL_LOGIC } from './social/logic.js'
import { READING_LOGIC } from './reading/logic.js'
import { GRAPPLE_LOGIC } from './grapple/logic.js'

export const KID_WIDGET_LOGIC = {
  'ten-frame': tenFrame,
  'number-line': numberLine,
  'base-ten-blocks': baseTen,
  'number-bond': numberBond,
  counters,
  'equal-groups': equalGroups,
  'array-grid': arrayGrid,
  'fair-share': fairShare,
  'fact-family': factFamily,
  'hundred-chart': hundredChart,
  ...SCIENCE_LOGIC,
  ...STRAND_LOGIC,
  ...SOCIAL_LOGIC,
  ...READING_LOGIC,
  ...GRAPPLE_LOGIC,
}

export function goalSupported(widget, goal) {
  const logic = KID_WIDGET_LOGIC[widget]
  return Boolean(logic && goal && typeof goal.type === 'string' && logic.goalTypes.includes(goal.type))
}

// Does this step hold the Next button until the child does something?
// Quiz and number steps wait for a right answer; widget steps wait only for
// a goal this version knows how to check.
export function isGated(step) {
  if (!step) return false
  if (step.type === 'quiz') return Array.isArray(step.choices) && Number.isInteger(step.answer) && step.answer >= 0 && step.answer < step.choices.length
  if (step.type === 'number') return Number.isInteger(step.answer)
  if (step.type === 'widget') return goalSupported(step.widget, step.goal)
  return false
}

export function checkGoal(widget, goal, state) {
  if (!goalSupported(widget, goal) || !state) return false
  return Boolean(KID_WIDGET_LOGIC[widget].goalMet(goal, state))
}

export function validateWidget(widget, props) {
  const logic = KID_WIDGET_LOGIC[widget]
  return logic ? logic.validate(props || {}) : []
}
