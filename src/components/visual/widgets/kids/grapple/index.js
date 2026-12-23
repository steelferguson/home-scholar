// Jiu jitsu picture widgets (docs/GRAPPLE.md). One registry object, spread
// into widgets/index.js.
import GrappleMove from './GrappleMove'
import GrappleCards from './GrappleCards'
import GrappleQuiz from './GrappleQuiz'

export const GRAPPLE_WIDGETS = {
  'grapple-move': GrappleMove,
  'grapple-cards': GrappleCards,
  'grapple-quiz': GrappleQuiz,
}
