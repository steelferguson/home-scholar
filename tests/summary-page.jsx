// Mounts the weekly summary alone in the parent page's panel, on the offline
// fixture (tests/profiles-serve.mjs), for tests/summary-browser.mjs.
//   ?children=2  adds a second child on a daily plan (no work this week)
//   ?report=1    adds the Reports section, which has print rules of its own
//   ?panel=wide  a panel as wide as the window allows
import { createRoot } from 'react-dom/client'
import { supabase } from '../src/supabaseClient'
import WeeklySummary from '../src/components/family/summary/WeeklySummary'
import ParentReport from '../src/components/family/report/ParentReport'
import '../src/index.css'

const params = new URLSearchParams(location.search)
const profiles = [{ id: 'rush', name: 'Rush' }, ...(params.get('children') === '2' ? [{ id: 'zinc', name: 'Zinc' }] : [])]
createRoot(document.getElementById('root')).render(<main className="login-page">
  <section className="login-content family-panel" style={params.get('panel') === 'wide' ? { maxWidth: 960 } : undefined}>
    <p>The rest of the parent page</p>
    <WeeklySummary client={supabase} profiles={profiles} />
    {params.get('report') === '1' && <ParentReport client={supabase} profiles={profiles} />}
  </section>
</main>)
