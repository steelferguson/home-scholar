import FixSentence from './FixSentence'
import SortWords from './SortWords'
import ChooseWord from './ChooseWord'
import SentenceOrNot from './SentenceOrNot'
import PickOne from './PickOne'
import TrueOrNot from './TrueOrNot'
import PutInOrder from './PutInOrder'
import MatchUp from './MatchUp'

// Grammar question types for quiz_game rounds (content `lang: "en"`).
// Rules and content shapes: src/lib/grammar.js.
export const GRAMMAR_QUESTIONS = {
  'fix-sentence': FixSentence,
  'sort-words': SortWords,
  'choose-word': ChooseWord,
  'sentence-or-not': SentenceOrNot,
}

// Science and social studies practice types (science-practice,
// social-practice). Rules and content shapes: src/lib/practice.js.
export const PRACTICE_QUESTIONS = {
  'pick-one': PickOne,
  'true-or-not': TrueOrNot,
  'put-in-order': PutInOrder,
  'match-up': MatchUp,
}

// Every English reading question type a round can hold.
export const ENGLISH_QUESTIONS = { ...GRAMMAR_QUESTIONS, ...PRACTICE_QUESTIONS }
