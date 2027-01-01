import { useEffect, useId, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { supabase } from '../../../supabaseClient'
import { acceptLinkRequest, HOME_BASE, sendLink } from './planTransfer'
import { useAction } from './useAction'

export default function ConnectHomeBase({ children }) {
  const { store } = useFamily()
  const passwordId = useId()
  const [nonce, setNonce] = useState(null)
  const [selected, choose] = useState('')
  const [password, setPassword] = useState('')
  const [needsPassword, requirePassword] = useState(false)
  const [reports, allowReports] = useState(false)
  const [suits, shareSuits] = useState(false)
  const [history, shareHistory] = useState(false)
  const [sent, setSent] = useState(false)
  const { busy, error, run } = useAction()
  const child = children.find(profile => profile.id === selected)

  useEffect(() => {
    const opener = window.opener
    if (!opener || opener.closed) return
    const receive = event => {
      const next = acceptLinkRequest(event, opener)
      if (next) setNonce(next)
    }
    window.addEventListener('message', receive)
    opener.postMessage('home-scholar:ready', HOME_BASE)
    return () => window.removeEventListener('message', receive)
  }, [])

  const approve = event => {
    event.preventDefault()
    if (busy || !child || !nonce || sent) return
    const entered = password
    setPassword('')
    run(async () => {
      if (needsPassword) await store.unlock(entered)
      const { data, error } = await (reports
        ? supabase.rpc('create_buddy_report_grant', { p_profile_id: child.id, p_history: history, p_suits: suits })
        : suits
        ? supabase.rpc('create_buddy_grant', { p_profile_id: child.id, p_history: history })
        : supabase.rpc(history ? 'create_home_base_wallet_grant' : 'create_home_base_grant', { p_profile_id: child.id }))
      if (error?.code === '42501' && !needsPassword) {
        requirePassword(true)
        return
      }
      if (error || typeof data !== 'string') throw new Error('Could not connect right now. Try again.')
      if (!sendLink(window, nonce, data, child)) throw new Error('Open Home Base and start the connection again.')
      setSent(true)
    })
  }

  return <section className="pd-card pd-share">
    <h2>Connect Home Base</h2>
    <p>Share one child’s lesson titles, progress and wallet totals. My Day shows today’s plan and extra completions. Sidney can use the current lesson to offer hints and practice.</p>
    {!nonce ? <p role="status">Waiting for the Home Base tab. If it closed, start the connection again from School day.</p>
      : sent ? <p role="status">Return to Home Base to confirm the student.</p>
        : <form onSubmit={approve}>
          <label className="pd-picker"><span>Scholar student</span>
            <select required value={selected} onChange={event => { choose(event.target.value); shareSuits(false); shareHistory(false); allowReports(false); setPassword('') }} disabled={busy}>
              <option value="">Choose a child</option>
              {children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="pd-wallet-consent">
            <input type="checkbox" checked={history} disabled={busy} onChange={event => shareHistory(event.target.checked)} />
            <span>Also share money and stars history with Home Base parents</span>
          </label>
          <label className="pd-wallet-consent">
            <input type="checkbox" checked={suits} disabled={busy} onChange={event => shareSuits(event.target.checked)} />
            <span>Share earned Buddy suits with this child’s Home Base. Unlocked suits stay after disconnecting.</span>
          </label>
          <label className="pd-wallet-consent">
            <input type="checkbox" checked={reports} disabled={busy} onChange={event => allowReports(event.target.checked)} />
            <span>Let Buddy report today’s off-screen work for this child. A parent still checks it in Scholar before it counts or earns rewards.</span>
          </label>
          {history && <p>Home Base can import activity titles, adjustment reasons and amounts. Imported entries stay in its ledger after you disconnect.</p>}
          {needsPassword && <>
            <label htmlFor={passwordId}>Confirm your parent password</label>
            <input id={passwordId} type="password" autoComplete="current-password" required value={password}
              onChange={event => setPassword(event.target.value)} disabled={busy} />
          </>}
          <button type="submit" disabled={!child || busy} className="pd-button is-primary">{busy ? 'Connecting…' : 'Share with Home Base'}</button>
        </form>}
    {error && <p role="alert">{error}</p>}
  </section>
}
