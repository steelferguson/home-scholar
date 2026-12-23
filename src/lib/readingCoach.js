// The proof coach (components/reading/Coach.jsx): what happens after a first
// miss on a passage question. It teaches one habit: go back, find the
// sentence, then answer. Pure functions, tested in tests/reading-coach.test.js.
//
// The hunt: the text opens and he taps the sentence that proves the answer.
//   hunt    nothing is marked
//   narrow  after two wrong taps (or a tap on "I need help") the paragraph is yellow
//   shown   after one more, the sentence is green
//   found   he tapped a right one
// found and shown both give him the sentence to keep above the choices while
// he answers again. The coach never changes a score: the first answer counts.
import { evidenceParagraph, evidenceSentence, evidenceSentences, isNotSaid } from './reading.js'

const NOUNS = { poem: 'poem', informational: 'article', how_to: 'article', persuasive: 'article', biography: 'article', play: 'play', drama: 'play', letter: 'letter' }
// What to call the text: "Does the story say that?"
export const textNoun = genre => NOUNS[genre] || (genre === 'paired' ? 'text' : 'story')

// Skills where the text gives a clue and he does the last step himself.
export const CLUE_SKILLS = ['comp.inference', 'comp.predict', 'comp.connect', 'lit.theme', 'lit.character', 'lit.setting', 'craft.point_of_view', 'craft.purpose', 'craft.figurative']
export const isClueQuestion = question => CLUE_SKILLS.includes(question?.skill) && question?.type !== 'in_text'
// Questions that are about proof, for the "You found the proof" beat.
export const isProofQuestion = question => question?.type === 'find_evidence' || question?.type === 'in_text' || question?.skill === 'comp.evidence'
const isBigIdea = question => /^(comp\.main_idea|info\.central_idea|lit\.theme)$/.test(question?.skill || '')

// Can the coach send him back for a sentence?
export const canHunt = question => question?.type !== 'find_evidence' && evidenceSentences(question).length > 0

// What to say after a first miss: about his slip, never the answer.
export function nudgeFor(question, slip, genre) {
  const noun = textNoun(genre)
  if (question.type === 'vocab_context') return 'That does not fit here. Look for a clue about the word.'
  if (question.type === 'sequence') return 'Not that order yet. Go back and find what comes first.'
  if (question.type === 'find_evidence') return `That is in the ${noun}, but does it answer the question? Read the question again.`
  switch (slip) {
    case 'not_in_text': return `Good thinking, but does the ${noun} SAY that? Go back and find ${isClueQuestion(question) ? 'a clue' : 'the sentence'}.`
    case 'opposite': return `Careful. The ${noun} tells it a different way. Go back and check.`
    case 'wrong_part': return `That is in the ${noun}, but it is not what the question asks. Go back and look.`
    case 'too_small': return 'That is just one small part. Go back and look for the big idea.'
    case 'overlooked': return `The ${noun} does tell about this. Go back and find the sentence.`
    default: return 'Not quite. Go back and find the sentence that helps.'
  }
}

// The job on the hunt screen.
export function huntPrompt(question) {
  if (question.type === 'sequence') return 'Tap the sentence that tells what comes FIRST.'
  if (question.type === 'vocab_context') return `Tap a sentence that gives a clue about “${question.word}.”`
  if (question.skill === 'lit.poetry') return 'Tap a line that shows it.'
  if (question.skill === 'info.text_features') return 'Tap the heading or sentence that shows it.'
  if (isBigIdea(question)) return 'Tap a sentence that tells the big idea.'
  if (isClueQuestion(question)) return 'Tap a sentence that is a CLUE.'
  return 'Tap the sentence that tells you.'
}

export const startHunt = () => ({ stage: 'hunt', wrong: [], pin: null })
const NEXT_STAGE = { hunt: 'narrow', narrow: 'shown' }
const step = (hunt, question) => {
  const stage = NEXT_STAGE[hunt.stage]
  return { ...hunt, stage, pin: stage === 'shown' ? evidenceSentence(question) : null }
}
export const huntOver = hunt => hunt?.stage === 'found' || hunt?.stage === 'shown'

// One tap on a sentence. Two wrong ones narrow it, the next one shows it.
export function huntTap(hunt, question, sentenceId) {
  if (huntOver(hunt) || !sentenceId || hunt.wrong.includes(sentenceId)) return hunt
  if (evidenceSentences(question).includes(sentenceId)) return { ...hunt, stage: 'found', pin: sentenceId }
  const next = { ...hunt, wrong: [...hunt.wrong, sentenceId] }
  return hunt.stage === 'narrow' || next.wrong.length >= 2 ? step(next, question) : next
}
// "I need help": the same help, without having to tap wrong ones.
export const huntHelp = (hunt, question) => (huntOver(hunt) ? hunt : step(hunt, question))

export function huntMessage(hunt, question) {
  if (hunt.stage === 'found') return isClueQuestion(question) ? 'You found a clue!' : 'You found it!'
  if (hunt.stage === 'shown') return 'Here it is, in green. Read it.'
  if (hunt.stage === 'narrow') return 'Look in the yellow part.'
  return hunt.wrong.length ? 'Not that one. Read the question again.' : null
}
export const huntParagraph = (hunt, question) => (hunt?.stage === 'narrow' ? evidenceParagraph(question) : null)

// Saved hunts (lessonMemory) are checked before use.
export const validHunt = hunt => Boolean(hunt) && ['hunt', 'narrow', 'found', 'shown'].includes(hunt.stage) && Array.isArray(hunt.wrong)
  && huntOver(hunt) === (typeof hunt.pin === 'string')

// "It does not say": why there is nothing to find.
export const NOT_SAID_WHY = 'Look again. Can you find a sentence that says that? There is none. So the answer is: it does not say.'

// The label over the sentence he brought back.
export function pinLabel(question, genre) {
  if (question.type === 'sequence') return 'This comes first:'
  return isClueQuestion(question) || question.type === 'vocab_context' ? 'Your clue:' : `The ${textNoun(genre)} says:`
}
// The thinking step after a clue question: the clue, then what it tells.
export function thinkingStep(question, sentence, genre) {
  if (!isClueQuestion(question) || !sentence || !Array.isArray(question.choices)) return null
  return { says: `The ${textNoun(genre)} says:`, clue: sentence, so: 'So you can tell:', answer: question.choices[question.answer] }
}

// ---- A right first answer on a proof question ----
export const nextStreak = (streak, question, firstTry) => (isProofQuestion(question) ? (firstTry ? streak + 1 : 0) : streak)
export function proofBeat(question, streak) {
  if (!isProofQuestion(question) || streak < 1) return null
  if (streak % 3 === 0) return { big: true, text: `${streak} proofs in a row! You are a proof detective.` }
  return { big: false, text: isNotSaid(question) ? 'You checked, and it is not there.' : 'You found the proof.' }
}
