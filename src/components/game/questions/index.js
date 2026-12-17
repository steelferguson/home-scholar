import FixSentence from './FixSentence'
import SortWords from './SortWords'
import ChooseWord from './ChooseWord'
import SentenceOrNot from './SentenceOrNot'

// Grammar question types for quiz_game rounds (content `lang: "en"`).
// Rules and content shapes: src/lib/grammar.js.
export const GRAMMAR_QUESTIONS = {
  'fix-sentence': FixSentence,
  'sort-words': SortWords,
  'choose-word': ChooseWord,
  'sentence-or-not': SentenceOrNot,
}
