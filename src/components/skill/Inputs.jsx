import { useState } from 'react'
import { ChoicePicture } from './SkillDisplay'
import { feel } from '../../lib/feedback'

// Answer inputs for skill practice. Every target is big; keys act on
// pointer-down like components/math/Keypad so fast taps all register.

const keyProps = (press, key) => ({
  type: 'button',
  onPointerDown: (e) => { if (e.button === 0) { e.preventDefault(); press(key) } },
  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(key) } },
  style: { touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none' },
})
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓']
const keyClass = (key) => `h-14 sm:h-20 wide:h-16 rounded-2xl text-3xl sm:text-4xl font-extrabold shadow-md active:translate-y-0.5 active:bg-yellow-100 disabled:opacity-40 ${key === '✓' ? 'bg-yellow-300 text-teal-900' : 'bg-white text-teal-900'}`

// The Math Facts keypad, with room for numbers up to 1,200 (Keypad stops at two digits).
export function NumberPad({ value, onChange, onSubmit, maxLength = 4, disabled }) {
  const press = (key) => {
    if (disabled) return
    feel('tap')
    if (key === '⌫') onChange(value.slice(0, -1))
    else if (key === '✓') { if (value !== '') onSubmit() }
    else if (value.length < maxLength) onChange(value === '0' ? key : value + key)
  }
  return <div className="grid grid-cols-3 gap-2.5 sm:gap-3 wide:gap-2 w-full max-w-sm" role="group" aria-label="Number keypad">
    {KEYS.map((key) => <button key={key} {...keyProps(press, key)} disabled={disabled || (key === '✓' && value === '')}
      aria-label={key === '⌫' ? 'Delete' : key === '✓' ? 'Check answer' : key} className={keyClass(key)}>{key}</button>)}
  </div>
}

// Typed time: an hour box and a minutes box. Typing fills the hour, then moves
// on by itself when the hour cannot grow (2 to 9, or 10 to 12); tap a box to jump to it.
export function TimePad({ value, onChange, onSubmit, disabled }) {
  const { hour = '', minute = '', field = 'hour' } = value
  const set = (patch) => onChange({ hour, minute, field, ...patch })
  const ready = Number(hour) >= 1 && Number(hour) <= 12 && minute.length === 2 && Number(minute) < 60
  // "1 0 5" for 1:05 lands as 10:5_ (the 1 waits for a 10, 11 or 12). Then ✓
  // shows it as 1:05, and the next ✓ sends it; he is never stuck.
  const early = hour.length === 2 && minute.length === 1
  const press = (key) => {
    if (disabled) return
    feel('tap')
    if (key === '✓') { if (ready) onSubmit(); else if (early) set({ hour: hour[0], minute: hour[1] + minute }); return }
    if (key === '⌫') {
      if (field === 'minute' && minute) set({ minute: minute.slice(0, -1) })
      else if (field === 'minute') set({ field: 'hour', hour: hour.slice(0, -1) })
      else set({ hour: hour.slice(0, -1) })
      return
    }
    if (field === 'hour') {
      if (hour === '') {
        if (key === '0') return
        set(key === '1' ? { hour: key } : { hour: key, field: 'minute' })
      } else if (hour === '1' && '012'.includes(key)) set({ hour: hour + key, field: 'minute' })
      else if (minute.length < 2 && key <= '5') set({ field: 'minute', minute: key }) // "1" then "3" means 1:3_
      else set({ field: 'minute' })
    } else if (minute.length < 2 && !(minute === '' && key > '5')) set({ minute: minute + key })
  }
  const box = (name, text, width) => <button type="button" onClick={() => set({ field: name })} aria-label={name === 'hour' ? 'Hour' : 'Minutes'}
    className={`${width} h-20 rounded-2xl text-5xl font-extrabold tabular-nums ${field === name ? 'bg-white text-teal-900 ring-4 ring-yellow-300' : 'bg-white/70 text-teal-900'}`}>{text || '\u00a0'}</button>
  return <div className="flex flex-col items-center gap-3 w-full max-w-sm">
    <div className="flex items-center gap-2" data-testid="time-entry">
      {box('hour', hour, 'w-24')}<span className="text-5xl font-black">:</span>{box('minute', minute, 'w-28')}
    </div>
    <div className="grid grid-cols-3 gap-2.5 sm:gap-3 wide:gap-2 w-full" role="group" aria-label="Time keypad">
      {KEYS.map((key) => <button key={key} {...keyProps(press, key)} disabled={disabled || (key === '✓' && !ready && !early)}
        aria-label={key === '⌫' ? 'Delete' : key === '✓' ? 'Check answer' : key} className={keyClass(key)}>{key}</button>)}
    </div>
  </div>
}

export function ChoicePad({ choices, onPick, disabled, marks = {} }) {
  const pictures = choices.some((c) => c.display)
  const long = choices.some((c) => (c.text || '').length > 14)
  return <div className={`grid gap-3 w-full max-w-md ${choices.length === 2 || long ? 'grid-cols-1' : 'grid-cols-2'} ${choices.length === 2 && !long ? 'sm:grid-cols-2' : ''}`} role="group" aria-label="Choices">
    {choices.map((c, i) => <button key={i} type="button" disabled={disabled} onClick={() => onPick(i)} data-testid="choice"
      className={`min-h-16 rounded-2xl px-4 py-3 font-extrabold shadow-md flex items-center justify-center gap-3 border-4 ${long ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'}
        ${marks[i] === 'right' ? 'bg-green-100 border-green-500 text-green-900' : marks[i] === 'wrong' ? 'bg-red-100 border-red-400 text-red-800 line-through' : 'bg-white border-white text-teal-900 active:bg-yellow-100'}
        ${pictures ? 'min-h-24' : ''}`}>
      {c.display && <ChoicePicture display={c.display} />}
      {c.text && <span>{c.text}</span>}
    </button>)}
  </div>
}

export function ComparePad({ onPick, disabled }) {
  const signs = [['<', 'less than'], ['=', 'equal to'], ['>', 'greater than']]
  return <div className="grid grid-cols-3 gap-3 w-full max-w-sm" role="group" aria-label="Compare">
    {signs.map(([s, name]) => <button key={s} type="button" disabled={disabled} onClick={() => onPick(s)} aria-label={name}
      className="h-24 rounded-2xl bg-white text-teal-900 text-6xl font-black shadow-md active:bg-yellow-100 disabled:opacity-50">{s}</button>)}
  </div>
}

// Tap the numbers in order; they jump into the slots. Tap a placed number to send it back.
export function OrderPad({ choices, first, last, onSubmit, disabled }) {
  const [placed, setPlaced] = useState([])
  const free = choices.map((c, i) => i).filter((i) => !placed.includes(i))
  return <div className="flex flex-col items-center gap-4 w-full max-w-md">
    <div className="w-full rounded-3xl bg-white/15 p-3">
      <div className="flex justify-between text-base font-bold px-1 mb-2"><span>{first}</span><span>{last}</span></div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }} data-testid="order-slots">
        {choices.map((_, slot) => {
          const i = placed[slot]
          return <button key={slot} type="button" disabled={disabled || i === undefined} onClick={() => setPlaced((p) => p.filter((x) => x !== i))}
            className={`h-16 rounded-2xl text-2xl font-extrabold tabular-nums ${i === undefined ? 'border-4 border-dashed border-white/60' : 'bg-yellow-300 text-teal-950 shadow-md'}`}>
            {i === undefined ? '' : choices[i].text}</button>
        })}
      </div>
    </div>
    <div className="flex flex-wrap justify-center gap-3 min-h-16" data-testid="order-pool">
      {free.map((i) => <button key={i} type="button" disabled={disabled} onClick={() => setPlaced((p) => [...p, i])}
        className="h-16 min-w-24 px-4 rounded-2xl bg-white text-teal-900 text-3xl font-extrabold tabular-nums shadow-md active:bg-yellow-100">{choices[i].text}</button>)}
    </div>
    <button type="button" disabled={disabled || placed.length !== choices.length} onClick={() => onSubmit(placed.map((i) => choices[i].value))}
      className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg disabled:opacity-40">Check</button>
  </div>
}
