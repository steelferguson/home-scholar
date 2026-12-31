import { useCallback, useEffect, useState } from 'react'
import { bookShelf, loadBookLogs, QUEST } from '../../lib/engagement'
import Sheet from './Sheet'
import ReadingLog from './ReadingLog'

const BOOK_TARGET = QUEST.find(q => q.id === 'books').target

// Shared by the plan's reading step and My books: the form in a sheet, with
// earlier titles as one-tap choices.
export function ReadingLogSheet({ client, profile, onClose, onSaved, onSaveFailed }) {
  const [titles, setTitles] = useState([])
  useEffect(() => {
    let stale = false
    loadBookLogs(client, profile?.id).then(rows => {
      if (!stale) setTitles([...new Map(rows.map(r => [String(r.title || '').trim().toLowerCase(), String(r.title || '').trim()])).values()].filter(Boolean))
    })
    return () => { stale = true }
  }, [client, profile?.id])
  return <Sheet title="Log my book" onClose={onClose} testId="reading-log-sheet">
    <ReadingLog client={client} profile={profile} recentTitles={titles} onSaved={onSaved} onSaveFailed={onSaveFailed} />
  </Sheet>
}

// The plan's off-screen reading step: "Log my book" saves the log, then
// reports the step for a parent to check through onDone.
export function LogBookStepButton({ client, profile, onDone, disabled, busy }) {
  const [open, setOpen] = useState(false)
  const finish = () => { setOpen(false); onDone() }
  return <>
    <button type="button" className="plan-tick" disabled={disabled} onClick={() => setOpen(true)}>{busy ? 'Saving…' : 'Log my book'}</button>
    {open && <ReadingLogSheet client={client} profile={profile} onClose={() => setOpen(false)} onSaved={finish} onSaveFailed={finish} />}
  </>
}

// "My books" button for the plan page, opening the child's reading log list.
export default function MyBooks({ client, profile }) {
  const [open, setOpen] = useState(false)
  const [logging, setLogging] = useState(false)
  const [rows, setRows] = useState(null)
  const load = useCallback(() => { loadBookLogs(client, profile?.id).then(setRows) }, [client, profile?.id])
  useEffect(() => { if (open) load() }, [open, load])
  if (profile?.role !== 'child') return null
  const shelf = bookShelf(rows || [])
  return <>
    <button type="button" onClick={() => setOpen(true)} data-testid="my-books-button"
      className="inline-flex items-center justify-center gap-2 min-h-[56px] px-5 mb-[18px] ml-2.5 rounded-2xl bg-white border-2 border-violet-300 text-[20px] font-extrabold text-violet-900 shadow-[0_5px_0_#c4b5fd]">
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14" />
      </svg>
      My books
    </button>
    {open && !logging && <Sheet title="My books" onClose={() => setOpen(false)} testId="my-books">
      {rows == null ? <p role="status" className="text-lg">Opening your books…</p> : <div className="grid gap-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat value={shelf.books} label={shelf.books === 1 ? 'book' : 'books'} />
          <Stat value={shelf.totalMinutes} label="minutes" />
          <Stat value={`${Math.min(shelf.thisWeek, BOOK_TARGET)}/${BOOK_TARGET}`} label="this week" />
        </div>
        <button type="button" onClick={() => setLogging(true)}
          className="min-h-[60px] rounded-2xl bg-emerald-600 text-[22px] font-extrabold text-white shadow-[0_5px_0_#047857]">＋ Log a book</button>
        {shelf.logs.length === 0 ? <p className="text-[18px] font-semibold text-stone-600 text-center py-4">No books yet. Read a real book, then log it here!</p>
          : <ul className="grid gap-2" data-testid="book-list">{shelf.logs.map(log => <li key={log.id} className="flex items-center gap-3 rounded-2xl bg-violet-50 px-4 py-3">
            <span className="flex-1 min-w-0">
              <span className="block text-[19px] font-extrabold text-stone-900 break-words">{log.title}</span>
              <span className="block text-[16px] text-amber-600" aria-label={`${log.stars} stars`}>{'★'.repeat(log.stars)}<span className="text-stone-300">{'★'.repeat(5 - log.stars)}</span></span>
              {log.sentence && <span className="block text-[16px] text-stone-600 break-words">{log.sentence}</span>}
            </span>
            <span className="flex-none text-[17px] font-bold text-stone-600">{log.minutes} min</span>
          </li>)}</ul>}
      </div>}
    </Sheet>}
    {open && logging && <ReadingLogSheet client={client} profile={profile} onClose={() => setLogging(false)}
      onSaved={() => { setLogging(false); setRows(null); load() }} />}
  </>
}

const Stat = ({ value, label }) => <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 py-2">
  <span className="block text-[28px] font-black text-amber-900 leading-tight">{value}</span>
  <span className="block text-[14px] font-bold text-stone-600">{label}</span>
</div>
