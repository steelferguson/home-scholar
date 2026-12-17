import { useState } from 'react'
import SortBoard from './SortBoard'
import { sortSetup, initShop, buy, deposit, withdraw, money } from './goodsServices'
import { KidButton, WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

// sort: good or service, producer or consumer, need or want (presets, or
// your own items). shop: a limited budget, things to buy, and a saving jar.
export default function GoodsServices(props) {
  if (props.mode === 'shop') return <Shop {...props} />
  const { bins, items } = sortSetup(props)
  return <SortBoard bins={bins} items={items} onState={props.onState} />
}

function Bills({ n, unit }) {
  if (unit === 'cent' || n > 10) return null
  return <span className="text-2xl tracking-tighter" aria-hidden="true">{'💵'.repeat(n)}</span>
}

function Jar({ amount, unit }) {
  const coins = Math.min(amount, 12)
  return <svg viewBox="0 0 120 140" className="h-36 w-32" data-testid="saving-jar" aria-label={`Saving jar: ${money(amount, unit)}`}>
    <rect x={30} y={8} width={60} height={14} rx={4} fill="#94A3B8" stroke="#334155" strokeWidth={3} />
    <path d="M26 24 h68 q10 0 10 12 v84 q0 14 -14 14 h-60 q-14 0 -14 -14 v-84 q0 -12 10 -12 z" fill="#E0F2FE" fillOpacity={0.7} stroke="#334155" strokeWidth={3} />
    {Array.from({ length: coins }, (_, i) => <g key={i}>
      <ellipse cx={42 + (i % 3) * 18} cy={124 - Math.floor(i / 3) * 14} rx={9} ry={6} fill="#FACC15" stroke="#A16207" strokeWidth={2} />
    </g>)}
    <text x={60} y={60} textAnchor="middle" fontSize={22} fontWeight={900} fill="#0F172A">{money(amount, unit)}</text>
  </svg>
}

function Shop({ budget = 5, unit = 'dollar', items = [], jar: showJar = false, jarStart = 0, onState }) {
  const [state, setState] = useState(() => initShop(budget, jarStart))
  const [flash, setFlash] = useState(0)
  const update = (next, words) => {
    if (next === state) return
    setState(next)
    setFlash(f => f + 1)
    onState?.(next)
    if (words) speakEnglish(words)
  }
  const tapItem = it => {
    const next = buy(state, it.id, items)
    const act = next.last?.action
    update(next, act === 'buy' ? `${it.label}. ${money(it.price, unit)}. You have ${money(next.left, unit)} left.`
      : act === 'return' ? `You put back the ${it.label}.`
        : `Not enough money. You have ${money(state.left, unit)}.`)
  }
  const tooMuch = state.last?.action === 'too-much' ? state.last.id : null

  return <WidgetBox>
    <div className="flex w-full items-center justify-center gap-3 rounded-2xl border-4 border-emerald-300 bg-emerald-50 px-3 py-2" data-testid="shop-wallet">
      <span className="text-3xl" aria-hidden="true">👛</span>
      <div className="flex flex-col">
        <span className="text-2xl font-black text-emerald-900">You have {money(state.left, unit)}</span>
        <Bills n={state.left} unit={unit} />
      </div>
    </div>
    <div className={`grid w-full gap-2 ${items.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {items.map(it => {
        const inBasket = state.basket.includes(it.id)
        const shake = tooMuch === it.id
        return <button key={`${it.id}-${shake ? flash : 0}`} type="button" data-item={it.id} onClick={() => tapItem(it)} style={{ touchAction: 'manipulation' }}
          className={`relative flex min-h-32 flex-col items-center justify-center rounded-2xl border-4 px-1 py-2 text-center transition active:translate-y-1 ${inBasket ? 'border-emerald-500 bg-emerald-100' : 'border-slate-200 bg-white shadow-[0_4px_0_#CBD5E1]'} ${shake ? 'animate-shake border-amber-400' : ''}`}>
          <span className="text-5xl" aria-hidden="true">{it.emoji}</span>
          <span className="text-lg font-extrabold leading-tight text-slate-800">{it.label}</span>
          <span className="mt-1 rounded-full bg-amber-300 px-3 text-xl font-black text-amber-950">{money(it.price, unit)}</span>
          {inBasket && <span className="absolute right-1 top-1 text-2xl" aria-label="in your basket">✅</span>}
        </button>
      })}
    </div>
    <p aria-live="polite" className="min-h-8 text-center text-xl font-bold">
      {tooMuch ? <span className="text-amber-700">Not enough money left! Put something back, or pick something else.</span>
        : state.basket.length ? <span className="text-slate-700">🧺 You chose: {state.basket.map(id => items.find(i => i.id === id)?.label).join(', ')}</span>
          : <span className="text-slate-500">Tap what you want to buy.</span>}
    </p>
    {showJar && <div className="flex w-full items-center justify-center gap-3 rounded-2xl border-4 border-sky-200 bg-white p-2">
      <Jar amount={state.jar} unit={unit} />
      <div className="flex flex-col gap-2">
        <p className="text-center text-lg font-black text-slate-600">Saving jar</p>
        <KidButton tone="green" data-testid="jar-deposit" disabled={state.left <= 0} onClick={() => update(deposit(state), `Deposit. You put ${money(1, unit)} in the jar.`)}>Deposit {money(1, unit)}</KidButton>
        <KidButton tone="calm" data-testid="jar-withdraw" disabled={state.jar <= 0} onClick={() => update(withdraw(state), `Withdraw. You took ${money(1, unit)} out of the jar.`)}>Withdraw {money(1, unit)}</KidButton>
      </div>
    </div>}
  </WidgetBox>
}
