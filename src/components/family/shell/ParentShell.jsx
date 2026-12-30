import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useFamily } from '../../../hooks/useFamily'
import { isPlanned } from '../../../lib/courseAccess'
import { stop } from '../../../lib/playbackStore'
import { supabase } from '../../../supabaseClient'
import Brand from '../../Brand'
import SectionBoundary from './SectionBoundary'
import { chosenChild, sectionFor, sectionPath, sectionsFor } from './sections'
import { useAction } from './useAction'
import './shell.css'

const TodayView = lazy(() => import('./TodayView'))
const WeeklySummary = lazy(() => import('../summary/WeeklySummary'))
const ParentProgress = lazy(() => import('../progress/ParentProgress'))
const WordsHeard = lazy(() => import('../words/WordsHeard'))
const Portfolio = lazy(() => import('../portfolio/Portfolio'))
const PlanSection = lazy(() => import('./PlanSection'))
const ReviewQueue = lazy(() => import('../ReviewQueue'))
const ParentReport = lazy(() => import('../report/ParentReport'))
const CheckupsSection = lazy(() => import('./CheckupsSection'))
const MoneySection = lazy(() => import('./MoneySection'))
const Printables = lazy(() => import('../../../pages/Printables'))
const FamilySection = lazy(() => import('./FamilySection'))
const GuideSection = lazy(() => import('./GuideSection'))
const PublicFamily = lazy(() => import('./PublicFamily'))
const AccountSection = lazy(() => import('./AccountSection'))
const HelpLinks = lazy(() => import('./HelpLinks'))

// Everything behind the parent lock (ParentPage renders it only while
// unlocked): header, section nav, and the section the URL names.
export default function ParentShell({ onSignOut }) {
  const { profiles, active, isFamily, store } = useFamily()
  const { pathname, hash } = useLocation()
  const [params, setParams] = useSearchParams()
  const [moreOpen, setMoreOpen] = useState(false)
  const { busy, error, run } = useAction()
  const main = useRef(null)
  const more = useRef(null)
  const shown = useRef(null)
  const sections = sectionsFor(isFamily)
  const section = sectionFor(pathname, sections)
  const id = section?.id

  // A new section starts at the top, with focus on it for the keyboard and
  // screen readers. Not on first load, and not on a #place in a section.
  useEffect(() => {
    if (id && shown.current && shown.current !== id) { if (!hash) window.scrollTo(0, 0); main.current?.focus({ preventScroll: true }) }
    shown.current = id
  }, [id, hash])
  useEffect(() => {
    if (!moreOpen) return undefined
    const onKey = event => { if (event.key === 'Escape') { setMoreOpen(false); more.current?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [moreOpen])

  if (!section) return <Navigate to={pathname.startsWith('/parent') ? sections[0].path : sectionPath('family')} replace />

  const children = profiles.filter(p => p.role === 'child')
  const planned = children.filter(child => isPlanned(child, isFamily))
  const chosen = chosenChild(planned, params.get('child'))
  const shownPlanned = chosen ? [chosen] : planned
  const search = chosen ? `?child=${encodeURIComponent(chosen.id)}` : ''
  const choose = value => { const next = new URLSearchParams(params); if (value) next.set('child', value); else next.delete('child'); setParams(next, { replace: true }) }
  const link = item => <li key={item.id}><Link to={{ pathname: item.path, search }} aria-current={item.id === id ? 'page' : undefined} onClick={() => setMoreOpen(false)}>{item.nav}</Link></li>

  return <div className="pd-shell" data-section={id}>
    <header className="pd-header">
      <Link className="pd-brand" to={sections[0].path} aria-label={`Parent page, ${sections[0].nav.toLowerCase()}`}><Brand /></Link>
      {planned.length > 1 && section.perChild && <label className="pd-picker"><span>Child</span>
        <select value={chosen?.id || ''} onChange={event => choose(event.target.value)}>
          <option value="">Everyone</option>{planned.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
        </select></label>}
      <div className="pd-headactions">
        {active && <Link className="pd-button" to="/" onClick={() => { if (active.role === 'child') store.lock() }}>{active.role === 'child' ? `Back to ${active.name}` : 'My courses'}</Link>}
        <button type="button" className="pd-button" aria-label="Lock parent controls" onClick={() => { stop(); store.lock() }}>Lock</button>
        <button type="button" className="pd-button" disabled={busy} onClick={() => run(onSignOut)}>Sign out</button>
      </div>
    </header>
    <nav className={`pd-nav ${moreOpen ? 'is-open' : ''}`} aria-label="Parent sections">
      <ul className="pd-navmain">{sections.filter(item => item.main).map(link)}</ul>
      {sections.some(item => !item.main) && <>
        <button type="button" ref={more} className={`pd-more ${section.main ? '' : 'is-here'}`} aria-expanded={moreOpen} aria-controls="pd-navrest" onClick={() => setMoreOpen(!moreOpen)}>More</button>
        <ul className="pd-navrest" id="pd-navrest">{sections.filter(item => !item.main).map(link)}</ul>
      </>}
    </nav>
    {moreOpen && <div className="pd-scrim" onClick={() => setMoreOpen(false)} />}
    <main className="pd-main" ref={main} tabIndex={-1}>
      {error && <p role="alert">{error}</p>}
      {id !== 'print' && <div className="pd-title"><h1>{section.title}</h1>{section.lead && <p>{section.lead}</p>}</div>}
      <SectionBoundary key={id}><Suspense fallback={<p role="status" className="pd-loading">Loading {section.nav}…</p>}>
        <SectionBody id={id} isFamily={isFamily} children={children} planned={planned} shownPlanned={shownPlanned} chosen={chosen} first={params.get('child')} />
      </Suspense></SectionBoundary>
    </main>
  </div>
}

// .family-panel is the look the housed components were built in (buttons,
// inputs, spacing); report.css also prints by it.
function SectionBody({ id, isFamily, children, planned, shownPlanned, chosen, first }) {
  const needs = { week: planned, progress: planned, plan: planned, reports: planned, review: children, checkups: children, money: children }[id]
  if (needs && !needs.length) return <section className="pd-card pd-empty">
    <h2>{children.length ? 'No child is on a daily plan' : 'No children yet'}</h2>
    <p>{children.length ? 'This section is for children who follow a daily plan. A child you add starts with one.' : 'Add a child first, then come back.'}</p>
    <Link className="pd-button is-primary" to={sectionPath('family')}>Go to Family</Link>
  </section>
  if (id === 'today') return <TodayView client={supabase} children={children} planned={planned} chosen={chosen} />
  if (id === 'print') return <Printables />
  if (id === 'guide') return <GuideSection />
  if (id === 'help') return <HelpLinks />
  return <div className="family-panel">
    {id === 'week' && <WeeklySummary client={supabase} profiles={shownPlanned} links={{ review: sectionPath('review'), checkups: sectionPath('checkups'), fluency: sectionPath('checkups') }} />}
    {id === 'progress' && <><ParentProgress client={supabase} profiles={shownPlanned} /><WordsHeard client={supabase} profiles={shownPlanned} /></>}
    {id === 'plan' && <PlanSection profiles={shownPlanned} />}
    {id === 'review' && <ReviewQueue client={supabase} profiles={children} />}
    {id === 'portfolio' && <Portfolio client={supabase} profiles={children} />}
    {id === 'reports' && <ParentReport client={supabase} profiles={shownPlanned} />}
    {id === 'checkups' && <CheckupsSection client={supabase} profiles={children} planned={planned} first={first} />}
    {id === 'money' && <MoneySection profiles={children} />}
    {id === 'family' && (isFamily ? <FamilySection /> : <PublicFamily />)}
    {id === 'account' && <AccountSection />}
  </div>
}
