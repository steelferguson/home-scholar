// Graph builder logic: up to four categories, a scale with an interval of
// one. Either a + and - button per category, or a data story: a row of
// pictures, and tapping each one adds it to its category.
import { int, clamp, checkInt, checkOneOf } from '../util.js'
import { validateQuestions } from './ask.js'

export const MAX_SCALE = 10

export function initGraph({ categories = [], story } = {}) {
  const fromStory = Array.isArray(story)
  return {
    values: categories.map(c => (fromStory ? 0 : clamp(int(c.start, 0), 0, MAX_SCALE))),
    placed: [], // story item indexes in the order he tapped them
  }
}

export function change(state, index, delta, { max = MAX_SCALE } = {}) {
  if (index < 0 || index >= state.values.length) return state
  const v = clamp(state.values[index] + delta, 0, max)
  if (v === state.values[index]) return state
  const values = state.values.slice()
  values[index] = v
  return { ...state, values }
}

// Story mode: tap story item `i`, whose category is story[i] (a label).
export function placeStory(state, i, { story = [], categories = [] } = {}) {
  if (state.placed.includes(i) || i < 0 || i >= story.length) return state
  const cat = categories.findIndex(c => c.label === story[i])
  if (cat < 0) return state
  const values = state.values.slice()
  values[cat] += 1
  return { values, placed: [...state.placed, i] }
}

export function undoStory(state, { story = [], categories = [] } = {}) {
  const last = state.placed.at(-1)
  if (last === undefined) return state
  const cat = categories.findIndex(c => c.label === story[last])
  const values = state.values.slice()
  values[cat] = Math.max(0, values[cat] - 1)
  return { values, placed: state.placed.slice(0, -1) }
}

// The data a story should give: counts per category.
export const storyCounts = (story, categories) => categories.map(c => story.filter(s => s === c.label).length)

export const goalTypes = ['values', 'complete', 'answered']

export function goalMet(goal, state) {
  switch (goal?.type) {
    case 'values': return Array.isArray(goal.values) && goal.values.length === state.values.length && goal.values.every((v, i) => v === state.values[i])
    case 'complete': return Boolean(state.complete)
    case 'answered': return Boolean(state.answered)
    default: return false
  }
}

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'kind', ['bar', 'picture'])
  checkInt(errors, props, 'max', 1, MAX_SCALE, { optional: true })
  const cats = props.categories
  if (!Array.isArray(cats) || cats.length < 2 || cats.length > 4) errors.push('categories: 2 to 4')
  else {
    cats.forEach((c, i) => {
      if (!c || typeof c.label !== 'string' || !c.label) errors.push(`category ${i + 1} needs a label`)
      if (c.start !== undefined && (!Number.isInteger(c.start) || c.start < 0 || c.start > (props.max ?? MAX_SCALE))) errors.push(`category ${i + 1}: start out of range`)
    })
    if (new Set(cats.map(c => c.label)).size !== cats.length) errors.push('category labels must differ')
    if (props.story !== undefined) {
      if (!Array.isArray(props.story) || !props.story.length || props.story.length > 30) errors.push('story must list 1 to 30 items')
      else {
        const labels = new Set(cats.map(c => c.label))
        if (props.story.some(s => !labels.has(s))) errors.push('every story item must be a category label')
        if (storyCounts(props.story, cats).some(n => n > (props.max ?? MAX_SCALE))) errors.push('a story category is taller than the scale')
      }
    }
  }
  validateQuestions(props.questions, errors)
  return errors
}

export function goalReachable(goal, props = {}) {
  const cats = props.categories || []
  if (goal.type === 'complete') return Array.isArray(props.story)
  if (goal.type === 'answered') return Array.isArray(props.questions) && props.questions.length > 0
  if (goal.type === 'values') {
    if (!Array.isArray(goal.values) || goal.values.length !== cats.length) return false
    if (Array.isArray(props.story)) return storyCounts(props.story, cats).every((n, i) => n === goal.values[i])
    return props.editable !== false && goal.values.every(v => v >= 0 && v <= (props.max ?? MAX_SCALE))
  }
  return false
}
