// The parent's Progress section on its own, on the offline fixture backend
// (tests/profile-backend.js), for tests/progress-browser.mjs. Inside the parent
// page's wrapper classes, whose button and input styles it has to survive, and
// with a child active, as when a parent opens the page from a child's screen.
import { createRoot } from 'react-dom/client'
import { FamilyContext } from '../src/hooks/useFamily'
import ParentProgress from '../src/components/family/progress/ParentProgress'
import { supabase } from './profile-backend'
import '../src/index.css'

const rush = { id: 'rush', user_id: 'family', name: 'Rush', role: 'child' }
createRoot(document.getElementById('root')).render(<FamilyContext.Provider value={{ active: rush, unlocked: true }}>
  <main className="login-page" style={{ placeItems: 'start center', padding: '16px' }}>
    <section className="login-content family-panel" style={{ maxWidth: 1040 }}><ParentProgress client={supabase} profiles={[rush]} /></section>
  </main>
</FamilyContext.Provider>)
