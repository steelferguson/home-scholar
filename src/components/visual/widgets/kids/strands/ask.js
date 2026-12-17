// Questions a widget can ask about its own picture (a graph, a clock), one at
// a time, so the picture stays on screen while he answers.
//   questions: [{ "question": "How many cats?", "choices": ["2", "3", "4"], "answer": 1 }]
export function validateQuestions(questions, errors) {
  if (questions === undefined) return
  if (!Array.isArray(questions) || !questions.length) { errors.push('questions must be a non-empty list'); return }
  questions.forEach((q, i) => {
    const where = `question ${i + 1}`
    if (!q || typeof q.question !== 'string' || !q.question) errors.push(`${where} needs question text`)
    if (!Array.isArray(q?.choices) || q.choices.length < 2 || q.choices.length > 4) errors.push(`${where} needs 2 to 4 choices`)
    else if (new Set(q.choices.map(String)).size !== q.choices.length) errors.push(`${where} has a repeated choice`)
    if (!Number.isInteger(q?.answer) || q.answer < 0 || q.answer >= (q?.choices?.length ?? 0)) errors.push(`${where} answer is not a choice`)
  })
}

export const initAsk = () => ({ index: 0, wrong: [], answered: false })

export function answer(state, questions, choice) {
  if (state.answered) return state
  const q = questions[state.index]
  if (!q) return state
  if (choice !== q.answer) return state.wrong.includes(choice) ? state : { ...state, wrong: [...state.wrong, choice] }
  const index = state.index + 1
  return { index, wrong: [], answered: index >= questions.length, lastRight: q }
}
