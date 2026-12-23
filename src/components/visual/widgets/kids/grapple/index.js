// Jiu jitsu picture widgets (docs/GRAPPLE.md). One registry object, spread
// into widgets/index.js. Each is wrapped so content this version cannot draw
// shows a note and lets the child go on, instead of blanking the lesson.
import { Component, createElement } from 'react'
import GrappleMove from './GrappleMove'
import GrappleCards from './GrappleCards'
import GrappleQuiz from './GrappleQuiz'
import RealLook from './RealLook'

const safe = (Widget, done) => class extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onState?.(done) }
  render() {
    if (!this.state.failed) return createElement(Widget, this.props)
    return createElement('p', { className: 'rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500' },
      'This picture needs a newer version of the app. Tap Next to keep going.')
  }
}

export const GRAPPLE_WIDGETS = {
  'grapple-move': safe(GrappleMove, { seen: 1, total: 1 }),
  'grapple-cards': safe(GrappleCards, { pile: [], shown: false, known: 1, total: 1 }),
  'grapple-quiz': safe(GrappleQuiz, { solved: true }),
  'real-look': safe(RealLook, {}),
}
