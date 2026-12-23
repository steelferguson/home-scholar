// The short screen a child sees when he comes back to a lesson he left
// partway. Drop it into a player's intro screen in place of the Start button.
//   what       'question' | 'puzzle' | 'line' | 'part' ...
//   at, total  where he is
//   finished   he had answered everything and only the save was missing
//   onKeep()   go on from there      onStartOver()  the same questions from the top
// Start over is fair (lib/lessonMemory.js): first answers still count.
export default function WelcomeBack({ what = 'question', at, total, finished = false, onKeep, onStartOver }) {
  return <div className="flex flex-col items-center gap-5 text-center text-white" data-testid="welcome-back">
    <p className="text-3xl font-extrabold">Welcome back!</p>
    <p className="text-2xl font-bold">{finished ? 'You did it all. Let’s save it.' : `You are on ${what} ${at} of ${total}.`}</p>
    <button type="button" onClick={onKeep} className="min-h-14 rounded-full bg-yellow-300 px-12 py-4 text-2xl font-extrabold text-stone-900 shadow-lg active:scale-95">{finished ? 'Save my work' : 'Keep going'}</button>
    {!finished && <div>
      <button type="button" onClick={onStartOver} className="min-h-12 rounded-full bg-black/25 px-8 py-3 text-xl font-bold text-white">Start over</button>
      <p className="mt-2 text-lg font-semibold">Same questions. Your first answers still count.</p>
    </div>}
  </div>
}
