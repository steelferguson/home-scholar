import { useMemo, useState } from 'react'
import ReviewQueue from './ReviewQueue'
import ReviewNotes from './ReviewNotes'

// Dev-only (/preview.html): the review queue and the child's notes card, on an
// in-memory stand-in for the Supabase client. Reviewing moves an item to the
// history and onto the notes card.
const KIDS = [{ id: 'kid-rush', name: 'Rush', role: 'child' }, { id: 'kid-zinc', name: 'Zinc', role: 'child' }]
const hoursAgo = h => new Date(Date.now() - h * 3600e3).toISOString()

const PAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#fdfcf5"/><g fill="none" stroke="#9db8d9">' + Array.from({ length: 12 }, (_, i) => `<path d="M40 ${120 + i * 90}h820"/>`).join('') + '</g><g font-family="cursive" font-size="54" fill="#33363b"><text x="60" y="205">The quick brown fox</text><text x="60" y="295">jumps over the lazy dog.</text></g></svg>')}`

function seed() {
  return {
    work_items: [
      { id: 'w1', profile_id: 'kid-rush', lesson_id: 'L1', kind: 'writing', mode: 'typed', title: 'My Robot Helper', prompt: 'Invent a robot that helps at home. What does it do? Write 4 to 6 sentences.\nStory starter: One morning my robot', body: 'One morning my robot Bolt made pancakes. He flipped them so high they hit the ceiling! Then he cleaned my room in ten seconds. Bolt is the best robot ever.', planner: [{ label: 'First', text: 'Bolt makes pancakes' }, { label: 'Next', text: 'cleans my room' }, { label: 'Last', text: 'best robot' }], checklist: [{ item: 'Capitals', checked: true }, { item: 'End marks', checked: true }, { item: 'Makes sense', checked: false }], created_at: hoursAgo(2) },
      { id: 'w2', profile_id: 'kid-rush', lesson_id: 'L2', kind: 'writing', mode: 'paper', title: 'A Letter to Grandma', prompt: 'Write a letter to a grandparent. Tell them two things you did this week.', body: null, planner: [{ label: 'Greeting', text: 'Dear Grandma,' }, { label: 'Thing 1', text: 'lego tower' }, { label: 'Thing 2', text: 'soccer goal' }, { label: 'Closing', text: 'Love, Rush' }], checklist: [], created_at: hoursAgo(26) },
      { id: 'w5', profile_id: 'kid-rush', lesson_id: null, kind: 'paper', mode: 'paper', title: 'Handwriting on paper', prompt: 'Copy a sentence in your best handwriting.', body: null, planner: [], checklist: [], photos: [{ path: 'kid-rush/w5/1.jpg', turn: 0 }], created_at: hoursAgo(1) },
      { id: 'w4', profile_id: 'kid-rush', lesson_id: 'S3', kind: 'investigation', mode: 'typed', title: 'Science log: Melt Race', prompt: 'Try it at home: Melt Race\nPredict: Which ice cube will melt first?\nTalk about it: Why did one melt faster than the others?', body: 'I predicted: the one on the plate in the sun\nWhat happened: the sun one was a puddle first. The fridge one was still hard.', planner: [], checklist: [{ item: 'I drew it on paper', checked: true }], created_at: hoursAgo(3) },
      { id: 'w3', profile_id: 'kid-rush', lesson_id: 'L3', kind: 'writing', mode: 'typed', title: 'If I Were a Shark', prompt: 'What would you do if you were a shark for a day?', body: 'I would swim super fast and say hi to a whale.', planner: [], checklist: [], created_at: hoursAgo(72), reviewed_at: hoursAgo(70), sticker: '😂', parent_note: 'Ha! I would love to meet that whale.' },
    ],
    reading_responses: [
      { id: 'r1', profile_id: 'kid-rush', lesson_id: 'R1', question_id: 'q6', question_type: 'short_response', response: 'I think Sam felt proud because Mom liked the pancakes even with the mess.', created_at: hoursAgo(5), lessons: { title: 'The Pancake Surprise', content_url: '/content/reading-2/lesson_01.json' } },
    ],
  }
}

function mockClient(db) {
  const rpc = async (name, args) => {
    const now = new Date().toISOString()
    if (name === 'paper_photos_ready') return { data: true, error: null }
    if (name === 'turn_paper_photo') {
      const row = db.work_items.find(w => w.id === args.p_id)
      row.photos = row.photos.map(p => (p.path === args.p_path ? { ...p, turn: args.p_turn } : p))
      return { data: row.photos, error: null }
    }
    if (!name.startsWith('review_')) return { data: null, error: { message: 'Not in this preview' } }
    if (name === 'review_work_item') {
      const row = db.work_items.find(w => w.id === args.p_id)
      Object.assign(row, { reviewed_at: now, sticker: args.p_sticker, parent_note: args.p_note })
    } else {
      const r = db.reading_responses.find(x => x.id === args.p_response_id)
      db.work_items.push({ id: `s-${r.id}`, profile_id: r.profile_id, kind: 'short_response', mode: 'typed', title: r.lessons.title, body: r.response, source_id: r.id, created_at: now, reviewed_at: now, sticker: args.p_sticker, parent_note: args.p_note })
    }
    return { data: null, error: null }
  }
  const from = table => {
    const filters = []
    let order = null, limit = Infinity
    const chain = {
      select: () => chain,
      in: (field, values) => { filters.push(row => values.includes(row[field])); return chain },
      eq: (field, value) => { filters.push(row => row[field] === value); return chain },
      not: field => { filters.push(row => row[field] != null); return chain },
      order: field => { order = field; return chain },
      limit: n => { limit = n; return chain },
      then: (resolve, reject) => new Promise(r => setTimeout(r, 150)).then(() => {
        let rows = (db[table] || []).filter(row => filters.every(f => f(row)))
        if (order) rows = [...rows].sort((a, b) => String(b[order]).localeCompare(String(a[order])))
        return { data: rows.slice(0, limit).map(r => ({ ...r })), error: null }
      }).then(resolve, reject),
    }
    return chain
  }
  // Every stored picture is the same drawing of a handwritten page.
  const refuse = async () => ({ data: null, error: { message: 'Not in this preview' } })
  const storage = { from: () => ({ upload: refuse, remove: refuse, createSignedUrls: async paths => ({ data: paths.map(path => ({ path, signedUrl: PAGE, error: null })), error: null }) }) }
  return { from, rpc, storage }
}

export default function ReviewPreview({ onBack }) {
  const client = useMemo(() => mockClient(seed()), [])
  return <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
    <button onClick={onBack} className="text-sm text-blue-600 hover:underline mb-4">&larr; All lessons</button>
    <div className="grid gap-8 lg:grid-cols-[1fr_380px] items-start max-w-5xl">
      <main className="login-page" style={{ minHeight: 0, padding: 0 }}><section className="login-content family-panel">
        <ReviewQueue client={client} profiles={KIDS} />
      </section></main>
      <aside className="grid gap-2">
        <p className="text-sm text-gray-500">Child side: the notes card (reload with the button after reviewing).</p>
        <NotesDemo client={client} />
      </aside>
    </div>
  </div>
}

function NotesDemo({ client }) {
  // Re-mount on demand so a fresh review shows up.
  const [n, setN] = useState(0)
  return <div className="grid gap-2">
    <button onClick={() => setN(x => x + 1)} className="justify-self-start rounded border border-gray-300 bg-white px-3 py-1 text-sm">Reload notes</button>
    <ReviewNotes key={n} client={client} profile={KIDS[0]} />
  </div>
}
