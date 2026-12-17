// Change matter logic. An object, a few things you can do to it, and what
// it looks like after. For each action the child answers "Is it still the
// same stuff?" and, where the lesson asks and the answer is clear, "Can it
// go back the way it was?". Every change here is one where the stuff stays
// the same stuff (melting, freezing, cutting, folding, sanding, mixing), so
// the second question is the one that sorts them.

export const ACTIONS = {
  heat: { emoji: '🔥', label: 'Heat it' },
  cool: { emoji: '❄️', label: 'Cool it' },
  cut: { emoji: '✂️', label: 'Cut it' },
  fold: { emoji: '📄', label: 'Fold it' },
  sand: { emoji: '🪵', label: 'Sand it' },
  mix: { emoji: '🥄', label: 'Mix it' },
}

// art names are drawn in MatterArt.jsx.
export const OBJECTS = {
  ice: {
    label: 'an ice cube', art: 'ice',
    actions: {
      heat: { art: 'puddle', after: 'water', same: true, back: true, why: 'Ice is frozen water. Melted ice is still water. Freeze it and it turns back into ice.' },
    },
  },
  water: {
    label: 'a cup of water', art: 'water-cup',
    actions: {
      cool: { art: 'ice-cup', after: 'ice', same: true, back: true, why: 'Very cold water freezes into ice. It is still water, just solid. Warm it and it melts back.' },
    },
  },
  chocolate: {
    label: 'a chocolate bar', art: 'chocolate',
    actions: {
      heat: { art: 'chocolate-melted', after: 'melted chocolate', same: true, back: true, why: 'Heat makes chocolate soft and runny. It is still chocolate. Cool it and it gets hard again.' },
    },
  },
  butter: {
    label: 'a stick of butter', art: 'butter',
    actions: {
      heat: { art: 'butter-melted', after: 'melted butter', same: true, back: true, why: 'Warm butter melts into a liquid. It is still butter. Cool it and it gets firm again.' },
    },
  },
  clay: {
    label: 'a ball of clay', art: 'clay-ball',
    actions: {
      fold: { art: 'clay-folded', after: 'folded clay', same: true, back: true, why: 'Folding changes the shape, not the stuff. You can roll it into a ball again.' },
      cut: { art: 'clay-pieces', after: 'two pieces of clay', same: true, back: true, why: 'Each piece is still clay. Squish them together and you have one ball again.' },
    },
  },
  paper: {
    label: 'a sheet of paper', art: 'paper',
    actions: {
      cut: { art: 'paper-cut', after: 'paper pieces', same: true, back: false, why: 'Every piece is still paper. But you cannot make it one whole sheet again.' },
      fold: { art: 'paper-folded', after: 'folded paper', same: true, why: 'Folding changes the shape of the paper. It is still paper.' },
    },
  },
  wood: {
    label: 'a rough block of wood', art: 'wood-rough',
    actions: {
      sand: { art: 'wood-smooth', after: 'smooth wood', same: true, back: false, why: 'Sanding rubs off the rough bits. It is still wood, but the rough bits do not come back.' },
      cut: { art: 'wood-cut', after: 'two pieces of wood', same: true, back: false, why: 'Both pieces are still wood. You cannot make it one block again.' },
    },
  },
  apple: {
    label: 'an apple', art: 'apple',
    actions: {
      cut: { art: 'apple-slices', after: 'apple slices', same: true, back: false, why: 'The slices are still apple. You cannot put the apple back together.' },
    },
  },
  beads: {
    label: 'beads and buttons', art: 'beads-apart',
    actions: {
      mix: { art: 'beads-mixed', after: 'a mix of beads and buttons', same: true, back: true, why: 'Mixing puts them together. Each bead and button is the same. You can sort them apart again.' },
    },
  },
}

export function actionsFor(props = {}) {
  const obj = OBJECTS[props.object]
  if (!obj) return []
  const all = Object.keys(obj.actions)
  return Array.isArray(props.actions) ? props.actions.filter(a => all.includes(a)) : all
}

export function questionsFor(props, action) {
  const ask = Array.isArray(props.ask) ? props.ask : ['same']
  const change = OBJECTS[props.object]?.actions[action]
  if (!change) return []
  return ask.filter(q => (q === 'same' ? true : q === 'back' ? typeof change.back === 'boolean' : false))
}

export const initChange = () => ({ current: null, answered: {}, misses: 0, wrong: null })

// Do an action: the picture changes and its questions start.
export function doAction(state, action, props) {
  if (!actionsFor(props).includes(action)) return state
  if (state.current === action) return state
  return { ...state, current: action, wrong: null, answered: { ...state.answered, [action]: state.answered[action] || [] } }
}

export function nextQuestion(state, props) {
  if (!state.current) return null
  return questionsFor(props, state.current).find(q => !state.answered[state.current].includes(q)) ?? null
}

// Answer the current question with yes (true) or no (false).
export function answer(state, yes, props) {
  const q = nextQuestion(state, props)
  if (!q) return state
  const change = OBJECTS[props.object].actions[state.current]
  const right = q === 'same' ? change.same : change.back
  if (yes !== right) return { ...state, misses: state.misses + 1, wrong: `${q}-${yes ? 'yes' : 'no'}` }
  return { ...state, wrong: null, answered: { ...state.answered, [state.current]: [...state.answered[state.current], q] } }
}

export const actionDone = (state, props, action) => Boolean(state.answered[action]) && questionsFor(props, action).every(q => state.answered[action].includes(q))
export const allDone = (state, props) => actionsFor(props).every(a => actionDone(state, props, a))

export const goalTypes = ['done', 'tried']
export function goalMet(goal, state) {
  if (!state?.answered) return false
  if (goal?.type === 'done') return Boolean(state.allDone)
  if (goal?.type === 'tried') return (state.doneCount ?? 0) >= goal.value
  return false
}

export function validate(props = {}) {
  const errors = []
  const obj = OBJECTS[props.object]
  if (!obj) errors.push(`object must be one of ${Object.keys(OBJECTS).join(', ')}`)
  if (props.actions !== undefined) {
    if (!Array.isArray(props.actions) || !props.actions.length) errors.push('actions must list at least one action')
    else if (obj) props.actions.forEach(a => { if (!obj.actions[a]) errors.push(`${props.object} has no action ${a}`) })
  }
  if (props.ask !== undefined && (!Array.isArray(props.ask) || !props.ask.length || props.ask.some(q => !['same', 'back'].includes(q)))) errors.push('ask must list same and/or back')
  return errors
}
