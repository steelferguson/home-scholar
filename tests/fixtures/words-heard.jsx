// The parent "Words he asked to hear" section on its own, on the offline
// fixture backend (tests/words-heard.html, used by tests/words-browser.mjs).
import { createRoot } from 'react-dom/client'
import { supabase } from '../profile-backend'
import WordsHeard from '../../src/components/family/words/WordsHeard'
import '../../src/index.css'

createRoot(document.getElementById('root')).render(<main style={{ maxWidth: 760, margin: '0 auto', padding: 16 }}>
  <WordsHeard client={supabase} profiles={[{ id: 'rush', name: 'Rush' }, { id: 'zinc', name: 'Zinc' }]} />
</main>)
