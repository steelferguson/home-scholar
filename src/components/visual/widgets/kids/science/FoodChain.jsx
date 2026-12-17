import { Fragment, useState } from 'react'
import { initChain, placeLink, labelRole, nextToLabel, needsLabel, mixedOrder } from './foodChain'
import { CardPicture } from './Pics'
import { KidButton, WidgetBox } from '../ui'

const ROLE_LOOK = {
  sun: 'bg-yellow-100 text-yellow-800',
  producer: 'bg-emerald-100 text-emerald-800',
  consumer: 'bg-orange-100 text-orange-800',
}
const ROLE_NAME = { sun: 'Energy', producer: 'Producer', consumer: 'Consumer' }

// Build a food chain: tap who comes next. The arrow points from the food to
// the one that eats it. Then say which are producers and which consumers.
// The chain runs top to bottom so five links fit on any screen.
export default function FoodChain({ chain = [], given = 0, labelRoles = true, onState }) {
  const [state, setState] = useState(() => initChain({ given }))
  const [wiggle, setWiggle] = useState(0)
  const n = chain.length
  const toLabel = labelRoles ? needsLabel(chain) : []
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, n, toLabel })
    if (next.wrong !== null && next.tries !== state.tries) setWiggle(w => w + 1)
  }
  const ordered = state.placed.length === n
  const asking = nextToLabel(state, chain, labelRoles)
  const pool = mixedOrder(n).filter(i => !state.placed.includes(i))
  const wrongName = typeof state.wrong === 'number' ? chain[state.wrong]?.label : null
  const nextIndex = state.placed.length
  const prev = chain[nextIndex - 1]
  const prompt = !ordered
    ? nextIndex === 0 ? 'What comes first? Start with the food.' : prev?.role === 'sun' ? `What uses the ${prev.label}'s light to make food?` : `What eats the ${prev?.label}?`
    : asking !== null ? `Is the ${chain[asking].label} a producer or a consumer?` : labelRoles && toLabel.length ? 'You built a food chain! Energy goes from the food to the eater.' : 'You built a food chain!'

  return <WidgetBox>
    <p aria-live="polite" className="min-h-7 text-center text-lg font-bold text-slate-700">
      {wrongName && !ordered ? <span className="text-amber-700">Not the {wrongName} yet. {prompt}</span> : prompt}
    </p>
    {!ordered && <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Pick what comes next">
      {pool.map(i => <button key={`${i}-${state.wrong === i ? wiggle : 0}`} type="button" data-card={i} onClick={() => update(placeLink(state, i, chain))}
        style={{ touchAction: 'manipulation' }}
        className={`flex min-h-20 min-w-[5.5rem] max-w-[10rem] flex-col items-center justify-center gap-1 rounded-2xl border-4 border-amber-200 bg-white px-2 py-2 text-base font-extrabold text-slate-800 shadow-[0_4px_0_#FCD34D] active:translate-y-1 active:shadow-none ${state.wrong === i ? 'animate-shake opacity-60' : ''}`}>
        <CardPicture card={chain[i]} size={36} />
        <span className="text-center leading-tight">{chain[i].label}</span>
      </button>)}
    </div>}
    {asking !== null && <div className="grid w-full grid-cols-2 gap-3" role="group" aria-label="Producer or consumer">
      {[['producer', '🌿', 'Producer', 'makes its own food'], ['consumer', '🍽️', 'Consumer', 'eats other living things']].map(([role, icon, name, what]) =>
        <KidButton key={`${role}-${state.wrong === `role-${asking}` ? wiggle : 0}`} tone={role === 'producer' ? 'green' : 'go'} data-role={role}
          onClick={() => update(labelRole(state, asking, role, chain))}
          className={`flex flex-col items-center py-2 ${state.wrong === `role-${asking}` && chain[asking].role !== role ? 'animate-shake' : ''}`}>
          <span className="text-2xl">{icon} {name}</span>
          <span className="text-sm font-bold opacity-90">{what}</span>
        </KidButton>)}
    </div>}
    <ol className="flex w-full flex-col items-center gap-0" data-testid="food-chain" aria-label="Food chain">
      {chain.map((c, i) => {
        const placed = i < state.placed.length
        const role = state.labels[i] || (c.role === 'sun' && placed ? 'sun' : null)
        return <Fragment key={i}>
          {i > 0 && <li aria-hidden="true" className={`flex items-center gap-1 text-sm font-bold ${i < state.placed.length ? 'text-slate-600' : 'text-slate-300'}`}>
            <span className="text-2xl leading-none">↓</span>
            <span className="">{chain[i - 1].role === 'sun' ? 'light for' : 'eaten by'}</span>
          </li>}
          <li data-slot={i} data-filled={placed ? 'yes' : 'no'}
            className={`flex ${placed ? 'min-h-12' : 'min-h-10'} w-full max-w-80 items-center gap-3 rounded-2xl border-4 px-3 py-1
              ${placed ? `border-emerald-300 bg-white ${asking === i ? 'ring-4 ring-sky-300' : ''}` : i === nextIndex ? 'border-dashed border-amber-400 bg-amber-50' : 'border-dashed border-slate-200 bg-slate-50'}`}>
            {placed
              ? <>
                <CardPicture card={c} size={32} />
                <span className="min-w-0 flex-1 truncate text-lg font-black text-slate-800">{c.label}</span>
                {role && <span className={`rounded-full px-2 py-0.5 text-sm font-extrabold ${ROLE_LOOK[role]} animate-bounce-in`}>{ROLE_NAME[role]}</span>}
              </>
              : <span className="flex-1 text-center text-xl font-black text-slate-300">?</span>}
          </li>
        </Fragment>
      })}
    </ol>
  </WidgetBox>
}
