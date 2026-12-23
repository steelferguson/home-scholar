import { useFeedbackSettings } from '../../../hooks/useFeedback'
import { feel } from '../../../lib/feedback'

const box = 'h-6! w-6! flex-none p-0! accent-[#222326]'

// Sound effects and vibration for this device (lib/feedback/settings.js).
export default function SoundSettings() {
  const [settings, set] = useFeedbackSettings()
  const { sound, vibration, muted } = settings
  return <section aria-labelledby="sound-settings-heading" data-testid="sound-settings" className="mb-6 grid gap-5 rounded-2xl border border-[#d1d2d4] bg-white p-6">
    <div className="grid gap-1">
      <h2 id="sound-settings-heading" className="text-xl font-bold">Sound and vibration</h2>
      <p className="text-sm text-[#57595f]">For this device only, and for every child who uses it.</p>
    </div>
    <div className="grid justify-items-start gap-2">
      <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className={box} checked={sound} onChange={event => set({ sound: event.target.checked, muted: false })} /> Sound effects</label>
      <p className="text-sm text-[#57595f]">Short sounds for right answers, finished lessons and money earned. Tapping a word to hear it still works when this is off.</p>
      {sound && muted && <p role="status" className="text-sm font-semibold">Sounds are off right now: someone tapped the speaker button on a child’s screen.</p>}
      {sound && (muted
        ? <button type="button" className="quiet-button" onClick={() => set({ muted: false })}>Turn them back on</button>
        : <button type="button" className="quiet-button" onClick={() => feel('complete')}>Play a sample</button>)}
    </div>
    <div className="grid justify-items-start gap-2">
      <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className={box} checked={vibration} onChange={event => { set({ vibration: event.target.checked }); feel('select') }} /> Vibration</label>
      <p className="text-sm text-[#57595f]">A small buzz with each sound, on phones that can do it. iPads have no vibration motor, so nothing is felt there.</p>
    </div>
  </section>
}
