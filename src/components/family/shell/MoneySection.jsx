import BuddySharing from './BuddySharing'
import { useRef, useState } from 'react'
import { supabase } from '../../../supabaseClient'
import { useFamily } from '../../../hooks/useFamily'
import { useWallet } from '../../../hooks/useWallet'
import { formatCents, entryLabel } from '../../../lib/wallet'
import { useAction } from './useAction'
import MoneyTour from './MoneyTour'
import { HOME_BASE } from './planTransfer'
import WalletRewardEditor from './WalletRewardEditor'

export default function MoneySection({ profiles }) {
  const { store } = useFamily()
  const wallet = useWallet()
  const { busy, error, run } = useAction()
  const [disconnecting, setDisconnecting] = useState(null)
  const [disconnected, setDisconnected] = useState(null)
  const [adjusting, setAdjusting] = useState({}) // profileId -> { cents, reason }
  const pendingAdjustments = useRef(new Map())
  const content = useRef(null)
  const account = profiles[0]?.user_id
  if (!wallet) return null

  function disconnect(event, childId) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    form.reset()
    run(async () => {
      await store.unlock(password)
      const { error } = await supabase.rpc('revoke_home_base_profile', { p_profile_id: childId })
      if (error) throw new Error('Could not disconnect Home Base. Try again.')
      setDisconnected(childId)
      setDisconnecting(null)
    })
  }
  function adjust(event, childId, draft, clear) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const password = form.elements.password.value
    form.elements.password.value = ''
    const cents = Number(draft.cents)
    const reason = draft.reason.trim()
    const previous = pendingAdjustments.current.get(childId)
    const id = previous?.cents === cents && previous?.reason === reason ? previous.id : crypto.randomUUID()
    pendingAdjustments.current.set(childId, { id, cents, reason })
    run(async () => {
      await store.unlock(password)
      await wallet.adjust(childId, cents, reason, id)
      pendingAdjustments.current.delete(childId)
      clear()
    })
  }

  return <div className="family-money" ref={content}>
    {account && <MoneyTour key={account} account={account} targets={content} />}
    <div>
      <p>Home Base shows the full family balance and records purchases and cash payouts.</p>
      <nav className="pd-family-money-links" aria-label="Home Base wallet">
        <a data-money-tour="spending" className="pd-textbutton" href={HOME_BASE + '/app/money'}>Family money</a>
        <a data-money-tour="connect" className="pd-textbutton" href={HOME_BASE + '/app/school'}>Connect a student</a>
      </nav>
    </div>
    {wallet.error && <p role="alert">{wallet.error} <button onClick={wallet.retry}>Try again</button></p>}
    {error && <p role="alert">{error}</p>}
    {profiles.map(child => { const sum = wallet.summaryOf(child.id); const draft = adjusting[child.id] || { cents: '', reason: '' }
      const setDraft = changes => setAdjusting({ ...adjusting, [child.id]: { ...draft, ...changes } })
      return <fieldset key={child.id}>
        <legend>{child.name}</legend>
        <div className="money-row" data-money-tour="balance"><span>Scholar balance</span><strong data-testid={`balance-${child.name}`}>{wallet.loading ? '…' : formatCents(sum.balance)}</strong></div>
        <div className="money-row"><span>Standard earnings today</span><span>{sum.earnedToday}¢ of {sum.cap}¢</span></div>
        <WalletRewardEditor child={child} />
        <form className="money-adjust" onSubmit={event => adjust(event, child.id, draft, () => setDraft({ cents: '', reason: '' }))}>
          <label htmlFor={`cents-${child.id}`}>Change (cents, minus to take away)</label>
          <input id={`cents-${child.id}`} type="number" step="1" required value={draft.cents} onChange={event => setDraft({ cents: event.target.value })} placeholder="25 or -10" />
          <label htmlFor={`reason-${child.id}`}>Reason</label>
          <input id={`reason-${child.id}`} maxLength={120} required value={draft.reason} onChange={event => setDraft({ reason: event.target.value })} placeholder="Why" />
          <label htmlFor={`adjust-password-${child.id}`}>Parent password for adjustment</label>
          <input id={`adjust-password-${child.id}`} name="password" type="password" autoComplete="current-password" required disabled={busy} />
          <button disabled={busy} data-money-tour="adjust">Adjust {child.name}’s balance</button>
        </form>
        {disconnected !== child.id && disconnecting !== child.id && <BuddySharing child={child} />}
        {disconnecting === child.id ? <form className="money-adjust" onSubmit={event => disconnect(event, child.id)}>
          <label htmlFor={`disconnect-password-${child.id}`}>Confirm your parent password</label>
          <input id={`disconnect-password-${child.id}`} type="password" name="password" autoComplete="current-password" required disabled={busy} />
          <button className="pd-button" type="submit" disabled={busy}>Remove {child.name}’s connection</button>
          <button className="pd-button" type="button" disabled={busy} onClick={() => setDisconnecting(null)}>Cancel</button>
        </form> : <button type="button" className="pd-button" disabled={busy} onClick={() => {
          setDisconnecting(child.id)
          setDisconnected(null)
        }}>Disconnect Home Base for {child.name}</button>}
        {disconnected === child.id && <p role="status">Home Base access removed.</p>}
        {(wallet.entries[child.id] || []).slice(0, 5).map(entry => <div className="money-row money-entry" key={entry.id}><span>{entryLabel(entry)}</span><span>{entry.cents !== 0 && `${entry.cents > 0 ? '+' : ''}${formatCents(entry.cents)}`}{entry.stars > 0 && `${entry.cents !== 0 ? ' · ' : ''}${entry.stars} ${entry.stars === 1 ? 'star' : 'stars'}`}</span></div>)}
      </fieldset> })}
  </div>
}
