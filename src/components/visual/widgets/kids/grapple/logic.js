// Pure logic for the jiu jitsu picture widgets (docs/GRAPPLE.md), keyed by
// widget id and spread into KID_WIDGET_LOGIC in ../goals.js.
import { poseProblems } from '../../../../../lib/grapple/rig.js'

const isText = v => typeof v === 'string' && v.trim().length > 0

// A scene is one picture: figures (blue and maybe red), optional marks and arrows.
export function sceneErrors(scene, where = 'scene') {
  const errors = []
  const figures = scene?.figures
  if (!figures || typeof figures !== 'object' || !figures.blue) return [`${where} needs a blue figure`]
  for (const key of ['az', 'el']) if (scene.view && scene.view[key] !== undefined && !Number.isFinite(scene.view[key])) errors.push(`${where}: view.${key} must be a number`)
  for (const [who, pose] of Object.entries(figures)) {
    if (who !== 'blue' && who !== 'red') errors.push(`${where}: unknown figure ${who}`)
    else errors.push(...poseProblems(pose).map(p => `${where} ${who}: ${p}`))
  }
  if (scene.zoom && !(pointOk(scene.zoom.at, figures) && scene.zoom.r >= 0.2 && scene.zoom.r <= 1.5)) errors.push(`${where}: zoom needs a point and a radius from 0.2 to 1.5`)
  if (scene.verdict !== undefined && scene.verdict !== 'wrong' && scene.verdict !== 'right') errors.push(`${where}: verdict must be wrong or right`)
  if (scene.ghost !== undefined && scene.ghost !== null && !(FIGURES.has(scene.ghost) && figures[scene.ghost])) errors.push(`${where}: ghost must be a figure in the picture`)
  for (const [i, mark] of (scene.marks || []).entries()) {
    if (!isText(mark?.label)) errors.push(`${where} mark ${i + 1} needs a label`)
    if (!pointOk(mark?.at, figures)) errors.push(`${where} mark ${i + 1} points at nothing`)
  }
  for (const [i, arrow] of (scene.arrows || []).entries()) {
    if (!pointOk(arrow?.from, figures) || !pointOk(arrow?.to, figures)) errors.push(`${where} arrow ${i + 1} needs from and to`)
  }
  return errors
}

const FIGURES = new Set(['blue', 'red'])
const PARTS = new Set(['head', 'chest', 'hips', 'pelvis', 'lh', 'rh', 'le', 're', 'lk', 'rk', 'lf', 'rf', 'lsh', 'rsh', 'lhip', 'rhip'])
function pointOk(ref, figures) {
  if (Array.isArray(ref)) return ref.length === 3 && ref.every(Number.isFinite)
  if (typeof ref !== 'string') return false
  const [who, part] = ref.split('.')
  return FIGURES.has(who) && Boolean(figures[who]) && PARTS.has(part)
}

// grapple-move: step through a move. state = { seen, total }.
export const move = {
  goalTypes: ['seen-all'],
  goalMet: (goal, state) => goal?.type === 'seen-all' && state.total > 0 && state.seen >= state.total,
  validate({ steps } = {}) {
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 8) return ['steps must be 1 to 8']
    if (steps.some(step => !step || typeof step !== 'object')) return ['every step must be an object']
    return steps.flatMap((step, i) => [
      ...(steps.length > 1 && !isText(step?.title) ? [`step ${i + 1} needs a title`] : []),
      ...sceneErrors(step, `step ${i + 1}`),
    ])
  },
}

// grapple-cards: flash cards. A card leaves the pile on "Got it" and goes to
// the back on "Again". state = { pile: [card indexes], shown, known, total }.
export const initCards = total => ({ pile: Array.from({ length: total }, (_, i) => i), shown: false, known: 0, total })
export const showAnswer = state => (state.pile.length && !state.shown ? { ...state, shown: true } : state)
export function gradeCard(state, gotIt) {
  if (!state.pile.length || !state.shown) return state
  const [top, ...rest] = state.pile
  return { ...state, pile: gotIt ? rest : [...rest, top], shown: false, known: state.known + (gotIt ? 1 : 0) }
}
export const cards = {
  goalTypes: ['all-known'],
  goalMet: (goal, state) => goal?.type === 'all-known' && state.total > 0 && state.known >= state.total,
  validate({ cards: list } = {}) {
    if (!Array.isArray(list) || list.length < 2 || list.length > 12) return ['cards must be 2 to 12']
    if (list.some(card => !card || typeof card !== 'object')) return ['every card must be an object']
    return list.flatMap((card, i) => [
      ...(isText(card?.q) ? [] : [`card ${i + 1} needs a question`]),
      ...(Array.isArray(card?.a) && card.a.length >= 1 && card.a.length <= 5 && card.a.every(isText) ? [] : [`card ${i + 1} needs 1 to 5 answer lines`]),
      ...sceneErrors(card, `card ${i + 1}`),
    ])
  },
}

// grapple-quiz: a picture and a question. state = { solved }.
export const quiz = {
  goalTypes: ['solved'],
  goalMet: (goal, state) => goal?.type === 'solved' && state.solved === true,
  validate(props = {}) {
    const errors = sceneErrors(props, 'picture')
    if (!isText(props.question)) errors.push('needs a question')
    if (!Array.isArray(props.choices) || props.choices.length < 2 || props.choices.length > 4 || !props.choices.every(isText)) errors.push('choices must be 2 to 4')
    else if (!Number.isInteger(props.answer) || props.answer < 0 || props.answer >= props.choices.length) errors.push('answer must be the index of a choice')
    return errors
  },
}

// real-look: real photos and a coach video. Never holds Next.
// A photo is served by the app itself; a video is a YouTube id, nothing else.
export const photoOk = photo => Boolean(photo) && typeof photo.src === 'string' && /^\/content\/jiu-jitsu\/photos\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(photo.src) && isText(photo.caption) && isText(photo.credit)
export const videoOk = video => Boolean(video) && typeof video.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(video.id) && isText(video.title) && isText(video.by)
  && (video.start === undefined || (Number.isFinite(video.start) && video.start >= 0))
export const real = {
  goalTypes: [],
  goalMet: () => false,
  validate({ photos, video } = {}) {
    const errors = []
    if (photos !== undefined && !Array.isArray(photos)) errors.push('photos must be a list')
    for (const [i, photo] of (Array.isArray(photos) ? photos : []).entries()) if (!photoOk(photo)) errors.push(`photo ${i + 1} needs src under /content/jiu-jitsu/photos/, a caption and a credit`)
    if (video !== undefined && !videoOk(video)) errors.push('video needs an 11 character YouTube id, a title and by')
    if (!(Array.isArray(photos) && photos.length) && video === undefined) errors.push('needs a photo or a video')
    return errors
  },
}

export const GRAPPLE_LOGIC = { 'grapple-move': move, 'grapple-cards': cards, 'grapple-quiz': quiz, 'real-look': real }
