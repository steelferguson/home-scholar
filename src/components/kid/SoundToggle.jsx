import { useFeedbackSettings } from '../../hooks/useFeedback'
import { feel } from '../../lib/feedback'

// The child's speaker button: sound effects on or off, kept on this device.
// Drawn, not an emoji, because 🔊 means "hear the word" in this app. Gone when
// a parent turned sound effects off. onDark: for the colored lesson headers.
export default function SoundToggle({ onDark = false, className = '' }) {
  const [{ sound, muted }, set] = useFeedbackSettings()
  if (!sound) return null
  const flip = () => { set({ muted: !muted }); feel('select') }
  return <button type="button" onClick={flip} data-testid="sound-toggle" data-muted={muted ? 'yes' : 'no'} aria-label={muted ? 'Turn sounds on' : 'Turn sounds off'}
    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${onDark ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-white/80 text-slate-600 shadow'} ${className}`}>
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.8a7.5 7.5 0 0 1 0 10.4" />}
    </svg>
  </button>
}
