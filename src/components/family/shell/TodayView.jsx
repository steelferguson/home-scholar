import { Link, useSearchParams } from 'react-router-dom'
import { useWallet } from '../../../hooks/useWallet'
import { chicagoDate, entryLabel, formatCents } from '../../../lib/wallet'
import { clockTime, shortDate, WEEKDAYS } from '../../../lib/report'
import { isoWeekday } from '../../../lib/engagement'
import { MissingNote } from '../report/Common'
import { appTime, needsYou, questParts, todayPlan } from './needs'
import { sectionPath } from './sections'
import OfflineReview from './OfflineReview.jsx'
import HomeBase from './HomeBase'
import ConnectHomeBase from './ConnectHomeBase'
import { HOME_BASE } from './planTransfer'
import { useToday } from './todayData'

const STATUS = { done: ['✓', 'Done'], skipped: ['–', 'Skipped'], todo: ['', 'To do'] }

export default function TodayView({ client, children, planned, chosen }) {
  const wallet = useWallet()
  const [params] = useSearchParams()
  const sharing = params.get('from') === 'home-base'
  const connecting = sharing && params.get('connect') === '1'
  const everyone = children.map(child => ({ child, planned: planned.includes(child) }))
  const { data, error, busy, refresh } = useToday(client, everyone, wallet?.retry)
  if (!children.length) return <section className="pd-card pd-empty">
    <h2>Add your first child</h2><p>Once a child is set up, their day shows here.</p>
    <Link className="pd-button is-primary" to={sectionPath('family')}>Go to Family</Link>
  </section>
  if (!data) return error ? <section className="pd-card pd-empty" role="alert"><h2>Today could not load</h2><p>Check the connection, then try again.</p><button type="button" className="pd-button" onClick={refresh}>Try again</button></section>
    : <TodaySkeleton cards={planned.length || 1} />
  const items = needsYou({ today: data.today, waiting: data.review.data,
    children: data.rows.map(r => ({ child: r.child, planned: r.planned, runs: r.runs.data, checks: r.checks.data, week: r.week.data, lastWeek: r.lastWeek.data, facts: r.facts.data, template: r.template.data })) })
  const rows = data.rows.filter(r => (chosen ? r.child.id === chosen.id : true))
  const plannedRows = rows.filter(r => r.planned)
  return <div className="pd-today">
    <p className="pd-asof"><span>{WEEKDAYS[isoWeekday(data.today) - 1]}, {shortDate(data.today)}. Updated {clockTime(data.at)}.</span>
      <button type="button" className="pd-textbutton" disabled={busy} onClick={refresh}>{busy ? 'Updating…' : 'Refresh'}</button></p>
    {error && <p role="alert" className="pd-note">Could not update just now. This is from {clockTime(data.at)}.</p>}
    {connecting ? <ConnectHomeBase children={children} /> : sharing && <HomeBase rows={plannedRows} today={data.today} />}
    {rows.map(r => <OfflineReview key={r.child.id} client={client} child={r.child} queue={r.offline} today={data.today} refresh={refresh} />)}
    <NeedsYou items={items} failed={data.failed} onRetry={refresh} offline={rows.some(r => r.offline.status !== 'ready' || r.offline.data.some(item => item.review_state !== 'open'))} />
    {plannedRows.map(r => <PlannedChild key={r.child.id} row={r} today={data.today} wallet={wallet} onRetry={refresh} />)}
    {rows.some(r => !r.planned) && <div className="pd-free">{rows.filter(r => !r.planned).map(r => <FreeChild key={r.child.id} child={r.child} wallet={wallet} />)}</div>}
    {!sharing && <a className="pd-button pd-home-link" href={`${HOME_BASE}/app/school`} rel="noreferrer">Open Home Base</a>}
  </div>
}

function NeedsYou({ items, failed, onRetry, offline }) {
  if (offline && !failed && !items.length) return null
  return <section className="pd-card pd-needs" aria-labelledby="needs-heading" data-testid="needs-you">
    <h2 id="needs-heading">Needs you</h2>
    {items.length > 0 && <ul>{items.map(item => <li key={item.id} data-testid={`need-${item.id}`}>
      <Link to={{ pathname: sectionPath(item.section), search: item.childId ? `?child=${encodeURIComponent(item.childId)}` : '', hash: item.hash || '' }}>
        <span><strong>{item.title}</strong><small>{item.detail}</small></span><i aria-hidden="true">›</i>
      </Link>
    </li>)}</ul>}
    {failed ? <p className="pd-note" role="alert">Some of this could not be checked. <button type="button" className="pd-textbutton" onClick={onRetry}>Try again</button></p>
      : items.length === 0 && <p className="pd-calm" data-testid="needs-calm">Nothing is waiting on you right now.</p>}
  </section>
}

function Stat({ label, value, sub, testid }) {
  return <div className="pd-stat" data-testid={testid}><dt>{label}</dt><dd><strong>{value}</strong>{sub && <span>{sub}</span>}</dd></div>
}

function PlannedChild({ row, today, wallet, onRetry }) {
  const { child, week, screen, engagement } = row
  const plan = todayPlan(week.data, today)
  const time = appTime(screen.data)
  const money = wallet && !wallet.error && wallet.summaries?.[child.id]
  const parts = questParts(engagement?.quest)
  const streak = engagement?.streak
  const headline = week.status !== 'ready' ? '' : plan.status === 'done' ? 'All done for today' : plan.status === 'open' ? `${plan.done} of ${plan.total} steps done`
    : plan.status === 'rest' ? 'Skipped for today' : plan.schoolDay ? 'Not opened yet' : 'No plan opened today'
  return <section className="pd-card pd-child" aria-labelledby={`today-${child.id}`} data-testid={`today-card-${child.name}`}>
    <div className="pd-childhead"><h2 id={`today-${child.id}`}>{child.name}</h2><p data-testid="today-headline">{headline}</p></div>
    {plan.total > 0 && <div className="pd-bar" role="progressbar" aria-label={`${child.name}’s plan today`} aria-valuemin={0} aria-valuemax={plan.total} aria-valuenow={plan.done}><span style={{ width: `${plan.done / plan.total * 100}%` }} /></div>}
    <dl className="pd-stats">
      <Stat testid="stat-time" label="App time" value={screen.data ? `${time.used} min` : 'n/a'} sub={!screen.data ? null : time.budget ? `about, of ${time.budget} planned` : 'about, no daily limit set'} />
      <Stat testid="stat-cents" label="Earned today" value={money ? `${money.earnedToday}¢` : wallet?.loading ? '…' : 'n/a'} sub={money ? `of ${money.cap}¢` : null} />
      <Stat testid="stat-streak" label="Streak" value={streak ? `${streak.current} ${streak.current === 1 ? 'day' : 'days'}` : 'n/a'} sub={streak ? `best ${streak.best}` : null} />
      <Stat testid="stat-quest" label="Weekly quest" value={parts.length ? `${parts.filter(p => p.done).length} of ${parts.length}` : 'n/a'} sub={parts.length ? (engagement.quest.complete ? 'badge earned' : 'goals met') : null} />
    </dl>
    <div className="pd-daygrid">
      <div>
        <h3>Today’s plan</h3>
        {week.status === 'missing' ? <MissingNote what="Today’s steps" />
          : week.status === 'error' ? <p role="alert" className="pd-note">Could not load today’s steps. <button type="button" className="pd-textbutton" onClick={onRetry}>Try again</button></p>
            : plan.steps.length === 0 ? <p className="pd-muted">{plan.schoolDay ? `The steps are set when ${child.name} opens the app. You can look over the template in ` : `It is the weekend. A plan is made only if ${child.name} opens the app. The template is in `}<Link className="pd-link" to={sectionPath('plan')}>Plan</Link>.</p>
              : <ol className="pd-steps">{plan.steps.map(step => <li key={step.slot} className={`is-${step.status}`} data-testid={`step-${step.slot}`} data-status={step.status}>
                <span className="pd-mark" aria-hidden="true">{STATUS[step.status][0]}</span>
                <span className="pd-steptext"><small>{step.label}</small>{step.title}</span>
                <span className="pd-stepstatus">{step.status === 'done' ? step.result : STATUS[step.status][1]}</span>
              </li>)}</ol>}
        {plan.extra.length > 0 && <p className="pd-muted">Extra practice: {plan.extra.map(lesson => lesson.title).join(', ')}.</p>}
      </div>
      {parts.length > 0 && <div>
        <h3>This week’s quest</h3>
        <ul className="pd-quest">{parts.map(part => <li key={part.id} className={part.done ? 'is-done' : ''}><span>{part.name}</span><span className="pd-num">{part.count} of {part.target}{part.done ? <b aria-label="met"> ✓</b> : null}</span></li>)}</ul>
      </div>}
    </div>
  </section>
}

// A free-choice child has no plan: what earned money today, and the balance.
function FreeChild({ child, wallet }) {
  const money = wallet && !wallet.error && wallet.summaries?.[child.id]
  const today = (wallet?.entries?.[child.id] || []).filter(entry => entry.kind !== 'adjustment' && chicagoDate(new Date(entry.created_at)) === chicagoDate())
  const titles = [...new Set(today.map(entryLabel))]
  return <section className="pd-card pd-freecard" aria-labelledby={`today-${child.id}`} data-testid={`today-card-${child.name}`}>
    <div className="pd-childhead"><h2 id={`today-${child.id}`}>{child.name}</h2><p>{money ? formatCents(money.balance) : wallet?.loading ? '…' : ''}</p></div>
    <p className="pd-muted">Free choice. {!money ? '' : titles.length ? `Today: ${titles.join(', ')}.` : 'Nothing finished yet today.'}</p>
  </section>
}

function TodaySkeleton({ cards }) {
  return <div className="pd-today" role="status" aria-label="Loading today">
    <p className="pd-asof"><span className="pd-ghost" style={{ width: 180 }} /></p>
    <div className="pd-card pd-needs"><span className="pd-ghost" style={{ width: 110 }} /><span className="pd-ghost is-row" /><span className="pd-ghost is-row" /></div>
    {Array.from({ length: cards }, (_, i) => <div key={i} className="pd-card pd-child"><span className="pd-ghost" style={{ width: 140 }} /><span className="pd-ghost is-row" />{Array.from({ length: 6 }, (_, n) => <span key={n} className="pd-ghost is-step" />)}</div>)}
  </div>
}
