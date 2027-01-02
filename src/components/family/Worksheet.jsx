import { useState } from 'react'
import { Link } from 'react-router-dom'
import { sheets, worksheetUrl } from '../../lib/printables/worksheet'

export function WorksheetLink({ title }) {
  const url = worksheetUrl(title)
  return url && <Link className="pd-textbutton" to={url}>Open {title} to print</Link>
}

export function AddWorksheet({ disabled, add }) {
  const [index, setIndex] = useState(0)
  const [number, setNumber] = useState('1')
  const sheet = sheets[index]
  const valid = /^[1-9]\d*$/.test(number) && Number(number) <= sheet.max
  const title = sheet.title + ' #' + number
  return <>
    <div className="plan-actions">
      <label>Paper activity<select value={index} onChange={event => { setIndex(Number(event.target.value)); setNumber('1') }}>
        {sheets.map((s, i) => <option key={s.title} value={i}>{s.label}</option>)}
      </select></label>
      <label>Number (1–{sheet.max})<input type="number" min="1" max={sheet.max} value={number} onChange={event => setNumber(event.target.value)} /></label>
      <button type="button" disabled={disabled || !valid} onClick={() => add({
        kind: 'offline', label: sheet.label, paid: false,
        config: { title, note: 'Finish the paper sheet and show it to a grown-up.' },
      })}>Add worksheet</button>
    </div>
    <p className="plan-slot-note">Each scheduled day repeats this sheet. Keep the numbered card title to reprint it from Today. Set the answer key aside.</p>
  </>
}
