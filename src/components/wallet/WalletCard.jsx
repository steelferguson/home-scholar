import { useWallet } from '../../hooks/useWallet'
import { useFamily } from '../../hooks/useFamily'
import { usePlayerState } from '../../hooks/usePlayerState'
import { formatCents, entryLabel } from '../../lib/wallet'
import { ARCADE_GEM } from '../game/constants'

// A child's money: balance, the daily goal bar, and the last few entries.
// A child of a public account has no money: the card is their game gems (the coin means real money).
export default function WalletCard({ profile }) {
  const { isFamily } = useFamily()
  if (profile?.role !== 'child') return null
  return isFamily ? <FamilyWallet profile={profile} /> : <CoinCount profile={profile} />
}

function CoinCount({ profile }) {
  const { playerState } = usePlayerState(profile.user_id)
  return <section className="wallet-card" aria-label="My gems">
    <div className="wallet-balance"><h2>My gems</h2><strong data-testid="coin-count">{playerState.coins} {ARCADE_GEM}</strong></div>
  </section>
}

function FamilyWallet({ profile }) {
  const wallet = useWallet()
  if (!wallet) return null
  const { balance, earnedToday, cap } = wallet.summaryOf(profile.id)
  const recent = (wallet.entries[profile.id] || []).filter(entry => entry.cents !== 0).slice(0, 5)
  const full = earnedToday >= cap
  return <section id="wallet" className="wallet-card" aria-labelledby="wallet-heading">
    <div className="wallet-balance">
      <h2 id="wallet-heading">My money</h2>
      <strong data-testid="wallet-balance">{wallet.loading ? '…' : formatCents(balance)}</strong>
    </div>
    <p>Scholar balance. Check Home Base for purchases and cash payouts.</p>
    {wallet.error ? <p role="alert">{wallet.error} <button onClick={wallet.retry}>Try again</button></p> : <>
      <div className="wallet-goal">
        <span>{full ? 'Daily goal reached! Come back tomorrow.' : `Today: ${earnedToday}¢ of ${cap}¢`}</span>
        <div className="wallet-goal-bar" role="progressbar" aria-label="Daily goal" aria-valuenow={earnedToday} aria-valuemin={0} aria-valuemax={cap}>
          <span style={{ width: `${Math.min(100, earnedToday / cap * 100)}%` }} />
        </div>
      </div>
      {recent.length > 0 && <ul className="wallet-recent">{recent.map(entry => <li key={entry.id}>
        <span>{entryLabel(entry)}</span><strong className={entry.cents < 0 ? 'is-negative' : ''}>{entry.cents > 0 ? '+' : ''}{entry.cents}¢</strong>
      </li>)}</ul>}
    </>}
  </section>
}
