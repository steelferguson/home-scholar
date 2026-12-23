import { useState } from 'react'

// Runs one parent action at a time and keeps its error message.
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async action => {
    setBusy(true); setError(null)
    try { await action() } catch (err) { setError(err.message || 'Please try again.') }
    finally { setBusy(false) }
  }
  return { busy, error, run, setError }
}
