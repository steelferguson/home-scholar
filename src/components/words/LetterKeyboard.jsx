import { useEffect, useState } from 'react'
import { feel } from '../../lib/feedback'

// Big on-screen letter keyboard for spelling. No system keyboard (no
// autocorrect, no suggestions that give the word away). Keys act on
// pointer-down like Keypad, and a hardware keyboard works too.
//
// Props:
//   value, onChange(next)  the typed letters
//   onSubmit()             the Check key (or Enter)
//   apostrophe             show the ' key (lists with contractions)
//   disabled               ignore every key (feedback is showing)
//   maxLength              stop adding letters past this
const QWERTY = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const ABC = ['abcdefg', 'hijklmn', 'opqrstu', 'vwxyz']
const LAYOUT_KEY = 'hs-word-keyboard'

function savedLayout() {
  try { return localStorage.getItem(LAYOUT_KEY) === 'abc' ? 'abc' : 'qwerty' } catch { return 'qwerty' }
}

export default function LetterKeyboard({ value, onChange, onSubmit, apostrophe = false, disabled = false, maxLength = 16, initialLayout }) {
  const [layout, setLayout] = useState(() => initialLayout || savedLayout())
  const press = key => {
    if (disabled) return
    feel('tap')
    if (key === 'back') onChange(value.slice(0, -1))
    else if (key === 'enter') { if (value) onSubmit() }
    else if (value.length < maxLength) onChange(value + key)
  }

  // Hardware keyboard (iPad case, laptop): letters, apostrophe, backspace, enter.
  useEffect(() => {
    const onKey = event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key
      if (key === 'Backspace') { event.preventDefault(); press('back') }
      else if (key === 'Enter') { event.preventDefault(); press('enter') }
      else if (/^[a-zA-Z]$/.test(key)) { event.preventDefault(); press(key.toLowerCase()) }
      else if ((key === "'" || key === '\u2019') && apostrophe) { event.preventDefault(); press("'") }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const switchLayout = () => {
    const next = layout === 'abc' ? 'qwerty' : 'abc'
    setLayout(next)
    try { localStorage.setItem(LAYOUT_KEY, next) } catch { /* private mode */ }
  }

  const rows = (layout === 'abc' ? ABC : QWERTY).map(row => row.split(''))
  const last = rows[rows.length - 1]
  if (apostrophe) last.push("'")
  last.push('back')

  const keyProps = key => ({
    type: 'button',
    disabled,
    onPointerDown: event => { if (event.button === 0) { event.preventDefault(); press(key) } },
    onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); press(key) } },
    style: { touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none' },
  })

  return <div className="w-full max-w-2xl mx-auto flex flex-col gap-1.5 sm:gap-2 px-1 select-none" role="group" aria-label="Letter keyboard" data-testid="keyboard" data-layout={layout}>
    {rows.map((row, r) => <div key={r} className="flex justify-center gap-1 sm:gap-1.5">
      {row.map(key => key === 'back'
        ? <button key={key} {...keyProps('back')} aria-label="Delete"
          className="h-14 [@media(min-width:640px)_and_(min-height:900px)]:h-[4.5rem] flex-[1.5] max-w-20 rounded-xl bg-orange-200 text-orange-950 text-2xl font-extrabold shadow-md active:translate-y-0.5 disabled:opacity-40">⌫</button>
        : <button key={key} {...keyProps(key)} aria-label={key === "'" ? 'apostrophe' : key}
          className={`h-14 [@media(min-width:640px)_and_(min-height:900px)]:h-[4.5rem] flex-1 rounded-xl bg-white text-orange-950 font-extrabold shadow-md active:translate-y-0.5 active:bg-yellow-100 disabled:opacity-40 ${layout === 'abc' ? 'max-w-16 sm:max-w-20 text-3xl' : 'max-w-14 sm:max-w-[4.5rem] text-2xl sm:text-3xl'}`}>{key}</button>)}
    </div>)}
    <div className="flex justify-center gap-1.5 sm:gap-2 mt-0.5">
      <button type="button" onClick={switchLayout} disabled={disabled} aria-label={layout === 'abc' ? 'Use a QWERTY keyboard' : 'Use an ABC keyboard'}
        className="h-14 [@media(min-width:640px)_and_(min-height:900px)]:h-[4.5rem] w-24 rounded-xl bg-white/25 text-white text-lg font-bold shadow-md disabled:opacity-40">{layout === 'abc' ? 'qwe' : 'abc'}</button>
      <button {...keyProps('enter')} disabled={disabled || !value} aria-label="Check spelling" data-testid="check"
        className="h-14 [@media(min-width:640px)_and_(min-height:900px)]:h-[4.5rem] flex-1 max-w-72 rounded-xl bg-yellow-300 text-orange-950 text-2xl font-extrabold shadow-md active:translate-y-0.5 disabled:opacity-50">Check ✓</button>
    </div>
  </div>
}
