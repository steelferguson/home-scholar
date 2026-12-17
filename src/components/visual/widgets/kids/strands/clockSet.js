// Clock logic. The time is kept as minutes since midnight (0 to 1439), so
// one number drives both hands, the digital readout and a.m. or p.m.
import { int, checkInt, checkOneOf } from '../util.js'
import { validateQuestions } from './ask.js'

const DAY = 1440, HALF = 720

const mod = (n, m) => ((n % m) + m) % m

export function toMinutes(hour, minute, period = 'am') {
  const h = mod(int(hour, 12), 12) // 12 o'clock counts as 0
  return mod(h * 60 + int(minute, 0) + (period === 'pm' ? HALF : 0), DAY)
}

export function initClock({ hour = 12, minute = 0, period = 'am' } = {}) {
  return { total: toMinutes(hour, minute, period), moves: 0 }
}

export const hourOf = state => mod(Math.floor(state.total / 60) + 11, 12) + 1
export const minuteOf = state => state.total % 60
export const periodOf = state => (state.total < HALF ? 'am' : 'pm')

export const digital = state => `${hourOf(state)}:${String(minuteOf(state)).padStart(2, '0')}`
export const periodWord = state => (periodOf(state) === 'am' ? 'a.m.' : 'p.m.')

// Hand angles in degrees, clockwise from 12. The hour hand moves a little
// with every minute: at 3:30 it is half way from 3 to 4.
export const minuteAngle = state => minuteOf(state) * 6
export const hourAngle = state => ((hourOf(state) % 12) + minuteOf(state) / 60) * 30

export const add = (state, minutes) => ({ total: mod(state.total + minutes, DAY), moves: state.moves + 1 })

export const togglePeriod = state => ({ total: mod(state.total + HALF, DAY), moves: state.moves + 1 })

// Drag the minute hand to an angle. The time moves the short way round, so
// dragging past 12 carries into the next hour (or back into the last one).
export function dragMinute(state, angle, snap = 1) {
  const s = Math.max(1, snap)
  const target = mod(Math.round(mod(angle, 360) / 6 / s) * s, 60)
  const delta = mod(target - minuteOf(state) + 30, 60) - 30
  return delta === 0 ? state : add(state, delta)
}

// Drag the hour hand to an angle: the whole time follows (the minutes too,
// like turning the knob on the back of a real clock).
export function dragHour(state, angle, snap = 5) {
  const s = Math.max(1, snap)
  const target = mod(Math.round((mod(angle, 360) * 2) / s) * s, HALF) // 0.5 degree a minute
  const delta = mod(target - mod(state.total, HALF) + HALF / 2, HALF) - HALF / 2
  return delta === 0 ? state : add(state, delta)
}

// Words for the special times: "3 o'clock", "half past 3", "quarter past 3",
// "quarter to 4". Other times read as "25 minutes after 3".
export function timeWords(state) {
  const h = hourOf(state), m = minuteOf(state)
  const next = (h % 12) + 1
  if (m === 0) return `${h} o'clock`
  if (m === 30) return `half past ${h}`
  if (m === 15) return `quarter past ${h}`
  if (m === 45) return `quarter to ${next}`
  if (m < 30) return `${m} minute${m === 1 ? '' : 's'} after ${h}`
  return `${60 - m} minute${60 - m === 1 ? '' : 's'} before ${next}`
}

export const goalTypes = ['time', 'answered']

export function goalMet(goal, state) {
  if (goal?.type === 'answered') return Boolean(state.answered)
  if (goal?.type !== 'time') return false
  if (hourOf(state) !== goal.hour || minuteOf(state) !== goal.minute) return false
  return !goal.period || goal.period === periodOf(state)
}

export const BUTTONS = ['hour', 'five', 'minute']
export const BUTTON_MINUTES = { hour: 60, five: 5, minute: 1 }

export function validate(props = {}) {
  const errors = []
  checkInt(errors, props, 'hour', 1, 12, { optional: true })
  checkInt(errors, props, 'minute', 0, 59, { optional: true })
  checkInt(errors, props, 'snap', 1, 30, { optional: true })
  checkOneOf(errors, props, 'period', ['am', 'pm'])
  if (props.buttons !== undefined && (!Array.isArray(props.buttons) || props.buttons.some(b => !BUTTONS.includes(b)))) errors.push(`buttons must be a list of ${BUTTONS.join(', ')}`)
  validateQuestions(props.questions, errors)
  return errors
}

// Can the child reach this goal? Buttons or dragging must be able to make the
// minute (dragging snaps to `snap`, the smallest button step also works).
export function goalReachable(goal, props = {}) {
  if (goal.type === 'answered') return Array.isArray(props.questions) && props.questions.length > 0
  if (props.editable === false) return false
  if (goal.period && !props.ampm) return false
  const buttons = props.buttons ?? BUTTONS
  const steps = [props.snap ?? 5, ...buttons.map(b => BUTTON_MINUTES[b])]
  const finest = Math.min(...steps)
  return Number.isInteger(goal.hour) && goal.hour >= 1 && goal.hour <= 12 && goal.minute % finest === 0
}
