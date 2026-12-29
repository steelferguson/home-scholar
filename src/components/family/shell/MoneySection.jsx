import { useState } from 'react'
import { supabase } from '../../../supabaseClient'
import { useWallet } from '../../../hooks/useWallet'
import { formatCents, entryLabel } from '../../../lib/wallet'
import { useAction } from './useAction'

export default function MoneySection({ profiles }) {
  const wallet = useWallet()
  const { busy, error, run } = useAction()
  const [disconnected, setDisconnected] = useState(null)
  const [adjusting, setAdjusting] = useState({}) // profileId -> { cents, reason }
  if (!wallet) return null
  return <div className="family-money">
    <p>In a daily plan, each Math Facts set earns 10¢; the other plan steps are unpaid, and so is extra practice. Zinc can choose any course and earn 10¢ per math set or new lesson and 5¢ per repeated lesson, up to 50¢ a day. Change a balance here with a reason.</p>
    {wallet.error && <p role="alert">{wallet.error} <button onClick={wallet.retry}>Try again</button></p>}
    {error && <p role="alert">{error}</p>}
    {profiles.map(child => { const sum = wallet.summaryOf(child.id); const draft = adjusting[child.id] || { cents: '', reason: '' }
      const setDraft = changes => setAdjusting({ ...adjusting, [child.id]: { ...draft, ...changes } })
      return <fieldset key={child.id}>
        <legend>{child.name}</legend>
        <div className="money-row"><span>Balance</span><strong data-testid={`balance-${child.name}`}>{wallet.loading ? '…' : formatCents(sum.balance)}</strong></div>
        <div className="money-row"><span>Earned today</span><span>{sum.earnedToday}¢ of {sum.cap}¢</span></div>
        <form className="money-adjust" onSubmit={event => { event.preventDefault(); run(async () => { await wallet.adjust(child.id, Number(draft.cents), draft.reason); setDraft({ cents: '', reason: '' }) }) }}>
          <label htmlFor={`cents-${child.id}`}>Change (cents, minus to take away)</label>
          <input id={`cents-${child.id}`} type="number" step="1" required value={draft.cents} onChange={event => setDraft({ cents: event.target.value })} placeholder="25 or -10" />
          <label htmlFor={`reason-${child.id}`}>Reason</label>
          <input id={`reason-${child.id}`} maxLength={120} required value={draft.reason} onChange={event => setDraft({ reason: event.target.value })} placeholder="Why" />
          <button disabled={busy}>Adjust {child.name}’s balance</button>
        </form>
        <button type="button" className="pd-button" disabled={busy} onClick={() => run(async () => {
          const { error } = await supabase.rpc('revoke_home_base_profile', { p_profile_id: child.id })
          if (error) throw new Error('Could not disconnect Home Base. Try again.')
          setDisconnected(child.id)
        })}>Disconnect Home Base for {child.name}</button>
        {disconnected === child.id && <p role="status">Home Base access removed.</p>}
        {(wallet.entries[child.id] || []).slice(0, 5).map(entry => <div className="money-row money-entry" key={entry.id}><span>{entryLabel(entry)}</span><span>{entry.cents > 0 ? '+' : ''}{entry.cents}¢</span></div>)}
      </fieldset> })}
  </div>
}
