import { useState } from 'react'
import { Coin } from '../../../../skill/displays/Coins'
import { initTray, addCoin, removeCoin, countCoin, total, countedTotal, allCounted, runningTotals, biggestFirst, cents, dollars, COIN_NAMES, COIN_VALUES, MAX_COINS } from './coinTray'
import { tapProps } from '../tap'
import { Sentence, WidgetBox } from '../ui'

// One coin in the tray with its running total under it (25, 35, 40, 41).
function TrayCoin({ value, label, onTap, tapLabel, dim = false }) {
  const body = <span className={`flex flex-col items-center gap-0.5 transition ${dim ? 'opacity-30' : ''}`}>
    <Coin value={value} />
    {label !== undefined && <span className="rounded-md bg-amber-100 px-1.5 text-base font-black tabular-nums text-amber-900">{label}</span>}
  </span>
  if (!onTap) return body
  return <span {...tapProps(onTap, { label: tapLabel })} className="rounded-xl p-0.5">{body}</span>
}

// Coins with the same look as the practice sets. make: tap a coin in the bank
// to drop it in the tray (tap a tray coin to take it out). count: the tray is
// full already; tap each coin to count it, biggest first, and watch the
// running total grow.
export default function CoinTray({ mode = 'make', coins = COIN_VALUES, start = [], max = MAX_COINS, showTotal = true, skipCount = true, showDollars = false, onState }) {
  const [state, setState] = useState(() => initTray({ start }))
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const sum = total(state)
  const bank = COIN_VALUES.filter(c => coins.includes(c))

  if (mode === 'count') {
    const order = state.counted.map(i => state.tray[i])
    const running = runningTotals(order)
    const done = allCounted(state)
    const shown = countedTotal(state)
    return <WidgetBox>
      <div className="w-full rounded-3xl border-4 border-dashed border-amber-300 bg-amber-50 p-3 text-[15px] sm:text-[18px]" data-testid="coin-tray" data-total={sum}>
        <p className="mb-1 text-center text-base font-bold text-amber-800">Tap the coins to count them</p>
        <div className="flex min-h-20 flex-wrap items-center justify-center gap-2">
          {state.tray.map((c, i) => <TrayCoin key={i} value={c} dim={state.counted.includes(i)}
            onTap={state.counted.includes(i) ? undefined : () => update(countCoin(state, i))} tapLabel={`count the ${COIN_NAMES[c]}`} />)}
        </div>
      </div>
      <div className="flex min-h-24 w-full flex-wrap items-start justify-center gap-2 rounded-2xl bg-white p-2 text-[15px] sm:text-[18px]" data-testid="coin-counted" aria-live="polite">
        {order.length === 0 && <p className="self-center text-lg font-bold text-slate-400">Counted coins go here</p>}
        {order.map((c, i) => <TrayCoin key={i} value={c} label={skipCount ? running[i] : undefined} />)}
      </div>
      {order.length > 1 && !biggestFirst(order) && !done && <p className="text-center text-lg font-bold text-amber-800">Tip: count the biggest coins first.</p>}
      {showTotal && <Sentence tone={done ? 'win' : 'plain'} testId="coin-total">{done ? `${cents(shown)}${showDollars || shown >= 100 ? ` = ${dollars(shown)}` : ''}` : cents(shown)}</Sentence>}
    </WidgetBox>
  }

  const running = runningTotals(state.tray)
  return <WidgetBox>
    <div className="grid w-full grid-cols-4 gap-2 text-[14px] sm:text-[18px]" role="group" aria-label="Coin bank">
      {bank.map(c => <button key={c} type="button" onClick={() => update(addCoin(state, c, { max }))} disabled={state.tray.length >= max}
        aria-label={`add a ${COIN_NAMES[c]}`} style={{ touchAction: 'manipulation' }} data-coin={c}
        className="flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-slate-200 bg-white px-1 py-1 shadow-[0_4px_0_#CBD5E1] active:translate-y-1 active:shadow-none disabled:opacity-40">
        <Coin value={c} />
        <span className="text-sm font-extrabold text-slate-600 sm:text-base">{COIN_NAMES[c]}</span>
      </button>)}
    </div>
    <div className="w-full rounded-3xl border-4 border-dashed border-amber-300 bg-amber-50 p-3 text-[15px] sm:text-[18px]" data-testid="coin-tray" data-total={sum} data-count={state.tray.length}>
      <div className="flex min-h-20 flex-wrap items-start justify-center gap-2">
        {state.tray.length === 0 && <p className="self-center text-lg font-bold text-amber-700">Tap a coin to put it here</p>}
        {state.tray.map((c, i) => <TrayCoin key={i} value={c} label={skipCount ? running[i] : undefined}
          onTap={() => update(removeCoin(state, i))} tapLabel={`take out the ${COIN_NAMES[c]}`} />)}
      </div>
    </div>
    {showTotal && <Sentence testId="coin-total">{`${cents(sum)}${showDollars || sum >= 100 ? ` = ${dollars(sum)}` : ''}`}</Sentence>}
    {state.tray.length > 0 && <p className="text-center text-base font-bold text-slate-500">{state.tray.length} coin{state.tray.length === 1 ? '' : 's'}</p>}
  </WidgetBox>
}
