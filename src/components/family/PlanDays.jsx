import { useState } from 'react'
import { describeSlot, entryName, onPlanDay, PLAN_DAYS, rotationPick, WEEKDAY_NAMES } from '../../lib/dailyPlan'

function dayLabel(slot, courses, day) {
  const { config } = slot
  if (slot.kind === 'course_lesson' && slot.label) return 'Lesson ' + config.lesson_number
  if (slot.kind === 'rotate' && config.mode !== 'round_robin') {
    const pick = rotationPick(config.courses, day, slug => courses.some(c => c.slug === slug))
    const name = slug => courses.find(c => c.slug === slug)?.title || slug
    if (!pick) return 'No available course in this rotation'
    return entryName(pick, slug => config.pairs?.[slug] ? name(slug) + ' or ' + name(config.pairs[slug]) : name(slug))
  }
  if (slot.kind === 'review') return 'Review if due'
  return describeSlot(slot, courses)
}

export default function PlanDays({ slots, courses, edit, busy, canSave, save, message }) {
  const [day, select] = useState(1)
  const count = d => slots.filter(slot => onPlanDay(slot, d)).length
  function toggle(slot, index) {
    const config = { ...slot.config }
    const active = PLAN_DAYS.filter(d => d === day ? !onPlanDay(slot, d) : onPlanDay(slot, d))
    if (active.length === PLAN_DAYS.length) delete config.iso_days
    else config.iso_days = active
    edit(index, { ...slot, config })
  }
  return <section className="plan-days" aria-label="Weekly lesson settings">
    <h3>Lessons by day</h3>
    <p className="plan-slot-note">Pick a day, then check the activities to include. Counts include conditional lessons. Changes start tomorrow unless you rebuild today.</p>
    <div role="group" className="plan-day-tabs" aria-label="Choose a day">
      {PLAN_DAYS.map(d => <button type="button" key={d} aria-pressed={d === day} onClick={() => select(d)}>
        {WEEKDAY_NAMES[d-1]}<strong>{count(d)}</strong>
      </button>)}
    </div>
    <div className="plan-day-options">
      {slots.map((slot, i) => <label key={i} className="plan-check">
        <input type="checkbox" disabled={busy} checked={onPlanDay(slot, day)} onChange={() => toggle(slot, i)} />
        <span>{i + 1}. {slot.label && <strong>{slot.label} · </strong>}{dayLabel(slot, courses, day)}{slot.config.once && ' (once)'}{slot.paid && ' 🪙'}</span>
      </label>)}
    </div>
    {slots.some(s => s.config.iso_days?.length === 0) && <p role="alert">Each activity needs a day. Select a day or remove the activity below.</p>}
    <button type="button" disabled={busy || !canSave} onClick={save}>Save weekly schedule</button>
    {message && <p className="plan-slot-note">{message}</p>}
  </section>
}
