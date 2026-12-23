// Mounts the portfolio alone in the parent page's panel, on the offline
// fixture (tests/profiles-serve.mjs), for tests/paper-photos-browser.mjs.
//   ?children=2  adds a second child
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { supabase } from '../src/supabaseClient'
import Portfolio from '../src/components/family/portfolio/Portfolio'
import '../src/index.css'

const two = new URLSearchParams(location.search).get('children') === '2'
const profiles = [{ id: 'rush', name: 'Rush' }, ...(two ? [{ id: 'zinc', name: 'Zinc' }] : [])]
createRoot(document.getElementById('root')).render(<BrowserRouter><main className="login-page">
  <section className="login-content family-panel" style={{ maxWidth: 960 }}>
    <p>The rest of the parent page</p>
    <Portfolio client={supabase} profiles={profiles} />
  </section>
</main></BrowserRouter>)
