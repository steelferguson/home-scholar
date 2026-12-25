import { useEffect, useSyncExternalStore } from 'react'
import { getSettings, setSettings, subscribe } from '../lib/feedback/settings'
import { feel, moneyEarned, resetStreak, setTapTicks } from '../lib/feedback'

// The sound and vibration choices, live: [settings, setSettings].
export function useFeedbackSettings() {
  return [useSyncExternalStore(subscribe, getSettings), setSettings]
}

// Buttons tick only while a child profile is using the app.
export function useTapTicks(on) {
  useEffect(() => { setTapTicks(on); return () => setTapTicks(false) }, [on])
}

// A new lesson starts counting right answers in a row from zero.
export function useFreshStreak(lessonKey) {
  useEffect(() => { resetStreak() }, [lessonKey])
}

// The results banner: a coin only for cents really paid, a neutral note when
// the save failed.
export function useEarnedFeedback(earned, error) {
  useEffect(() => { moneyEarned(earned) }, [earned])
  useEffect(() => { if (error) feel('error') }, [error])
}
