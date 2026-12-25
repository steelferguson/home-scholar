// The destination never comes from the query string or a message.
export const HOME_BASE = 'https://home-base-seven-beta.vercel.app'

// Only a parent's tap calls this. Keep the full report and profile in Scholar.
export function sendPlan(page, child, day, steps) {
  const opener = page.opener
  if (!opener || opener.closed || !steps.length) return null
  const cancel = () => page.removeEventListener('message', received)
  function received(event) {
    if (event.source !== opener || event.origin !== HOME_BASE || event.data !== 'home-base:received') return
    cancel()
    page.close()
  }
  page.addEventListener('message', received)
  try {
    opener.postMessage({
      type: 'home-scholar:day', day, name: child.name,
      steps: steps.map(({ label, title, status }) => ({ label: label || 'Lesson', title: title || label || 'Lesson', status })),
    }, HOME_BASE)
    return cancel
  } catch {
    cancel()
    return null
  }
}
