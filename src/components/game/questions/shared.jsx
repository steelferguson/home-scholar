// Pieces shared by the grammar question types. None of them speak: these are
// English reading tasks, so the child reads the prompt and the sentence.

export function Prompt({ children }) {
  return <p className="text-center text-white text-2xl sm:text-3xl font-black mb-5 drop-shadow leading-snug">{children}</p>
}

// After the answer: what was right, why, and a big Next button. Grammar
// answers come with a reason worth reading, so the round waits for a tap.
export function Explain({ good, answer, why, onNext }) {
  return <div role="status" className="mt-6 rounded-3xl bg-white text-stone-900 p-5 shadow-xl animate-bounce-in flex flex-col gap-3">
    <p className={`text-2xl font-black ${good ? 'text-green-700' : 'text-indigo-800'}`}>{good ? 'Yes! 🎉' : 'Here is the answer.'}</p>
    {answer && <p className="text-2xl font-bold leading-snug bg-green-100 border-l-8 border-green-400 rounded-xl px-4 py-3">{answer}</p>}
    {why && <p className="text-xl leading-snug">{why}</p>}
    <button type="button" onClick={onNext} autoFocus
      className="self-center mt-1 bg-yellow-400 hover:bg-yellow-300 text-yellow-900 text-2xl font-black rounded-full px-14 py-4 shadow-lg transition active:scale-95">
      Next
    </button>
  </div>
}

export function Hint({ children }) {
  if (!children) return null
  return <p role="status" className="text-center text-white text-xl font-bold mt-4 drop-shadow">{children}</p>
}
