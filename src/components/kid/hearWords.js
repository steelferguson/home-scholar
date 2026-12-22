import { createContext, useContext } from 'react'

// What the tappable words on a screen share: the lesson's glossary
// ({ word: meaning }) and onHear(word, meaning), called when he asks for a
// word (the lesson wrappers save it for the parent, see lib/wordTaps.js).
export const HearWordsContext = createContext({ glossary: null, onHear: null })
export const useHearWords = () => useContext(HearWordsContext)
