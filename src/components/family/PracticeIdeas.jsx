import { skillGuide } from '../../lib/skillGuide'
import './practiceIdeas.css'

const method = {
  model: 'Show one together',
  recall: 'Try from memory first',
  practice: 'Take turns',
  explain: 'Let your child teach you',
}

// Parent-only. No changes to the daily plan or the exported weekly summary.
export default function PracticeIdeas({ items, onOpen }) {
  if (!items?.length) return null
  return <section className="practice-ideas" aria-label="Practice this week" data-testid="practice-ideas">
    <h4>Practice this week</h4>
    <p>Pick one for five minutes. These ideas use the last seven days of saved results and reviews due now.</p>
    <ul>{items.map(item => <li key={item.id}>
      <span>{method[item.approach]}</span>
      <strong>{item.name}</strong>
      <p>{skillGuide(item).home}</p>
      <small>{item.reason}</small>
      {onOpen && <button type="button" aria-label={'See details for ' + item.name} onClick={() => onOpen(item.id)}>See skill and lessons</button>}
    </li>)}</ul>
  </section>
}
