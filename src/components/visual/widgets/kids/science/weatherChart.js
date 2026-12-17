// Weather chart logic: a week of weather. Tap a day to see its thermometer;
// in tally mode each tap also counts that day into the bar chart.
import { checkOneOf } from '../util.js'

export const KINDS = ['sunny', 'cloudy', 'rainy', 'windy', 'snowy', 'stormy']
export const KIND_INFO = {
  sunny: { emoji: '☀️', label: 'Sunny', color: '#FACC15' },
  cloudy: { emoji: '☁️', label: 'Cloudy', color: '#94A3B8' },
  rainy: { emoji: '🌧️', label: 'Rainy', color: '#38BDF8' },
  windy: { emoji: '💨', label: 'Windy', color: '#5EEAD4' },
  snowy: { emoji: '❄️', label: 'Snowy', color: '#C7D2FE' },
  stormy: { emoji: '⛈️', label: 'Stormy', color: '#818CF8' },
}

export function initWeather(props = {}) {
  const n = Array.isArray(props.days) ? props.days.length : 0
  const read = (props.mode ?? 'tally') === 'read'
  return { counted: Array(n).fill(read), selected: null }
}

export function tapDay(state, i, mode = 'tally') {
  if (i < 0 || i >= state.counted.length) return state
  const counted = mode === 'tally' && !state.counted[i] ? state.counted.map((c, j) => c || j === i) : state.counted
  if (counted === state.counted && state.selected === i) return state
  return { ...state, counted, selected: i }
}

// Kinds that appear this week, in KINDS order, with how many days are counted.
export function tally(days = [], counted = []) {
  return KINDS.filter(k => days.some(d => d.weather === k))
    .map(k => ({ kind: k, count: days.filter((d, i) => d.weather === k && counted[i]).length, total: days.filter(d => d.weather === k).length }))
}

// The thermometer's scale: whole tens a little past the week's lowest and
// highest temperatures. Ticks every 5 degrees, numbers every 10.
export function scale(days = []) {
  const temps = days.map(d => d.temp)
  const lo = Math.floor((Math.min(...temps) - 5) / 10) * 10
  const hi = Math.ceil((Math.max(...temps) + 5) / 10) * 10
  return { lo, hi, tick: 5, label: 10 }
}

export const warmest = days => days.reduce((best, d, i) => (d.temp > days[best].temp ? i : best), 0)
export const coldest = days => days.reduce((best, d, i) => (d.temp < days[best].temp ? i : best), 0)

export const goalTypes = ['tallied', 'picked', 'warmest', 'coldest']
export function goalMet(goal, state) {
  if (!state?.counted) return false
  const days = state.days || []
  if (goal?.type === 'tallied') return state.counted.length > 0 && state.counted.every(Boolean)
  if (state.selected === null || !days.length) return false
  if (goal?.type === 'picked') return days[state.selected]?.day === goal.day
  if (goal?.type === 'warmest') return days[state.selected].temp === days[warmest(days)].temp
  if (goal?.type === 'coldest') return days[state.selected].temp === days[coldest(days)].temp
  return false
}

export function validate(props = {}) {
  const errors = []
  const days = props.days
  if (!Array.isArray(days) || days.length < 3 || days.length > 7) errors.push('days must be 3 to 7 days')
  else days.forEach((d, i) => {
    if (typeof d?.day !== 'string' || !d.day || d.day.length > 4) errors.push(`day ${i + 1} needs a short day name like Mon`)
    if (!KINDS.includes(d?.weather)) errors.push(`day ${i + 1} weather must be one of ${KINDS.join(', ')}`)
    if (!Number.isInteger(d?.temp) || d.temp < -20 || d.temp > 120 || d.temp % 5 !== 0) errors.push(`day ${i + 1} temp must be a whole number of degrees, a multiple of 5`)
  })
  checkOneOf(errors, props, 'mode', ['tally', 'read'])
  return errors
}
