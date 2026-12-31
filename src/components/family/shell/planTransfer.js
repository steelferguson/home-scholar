// The destination never comes from the query string or a message.
export const HOME_BASE = 'https://home-base-seven-beta.vercel.app'

// Only a parent's tap calls this. Keep the full report and profile in Scholar.
export function sendPlan(page, child, day, steps, queue = []) {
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
      steps: steps.map(({ label, title, status, kind, slot }) => {
        const item = { label: label || 'Lesson', title: title || label || 'Lesson', status }
        // The weekly report has no review data. Match today's queue by content
        // as well as slot, since rebuilding a plan can reorder assignments.
        if (kind === 'offline' && status === 'todo') {
          const review = queue.find(row => row.school_day === day && row.slot === slot
            && row.label === label && row.title === title)?.review_state
          if (review === 'pending' || review === 'correction') item.review = review
        }
        return item
      }),
    }, HOME_BASE)
    return cancel
  } catch {
    cancel()
    return null
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function acceptLinkRequest(event, opener) {
  const { source, origin, data } = event
  if (!opener || source !== opener || origin !== HOME_BASE || data?.type !== 'home-base:link') return null
  return typeof data.nonce === 'string' && UUID.test(data.nonce) ? data.nonce : null
}

export function sendLink(page, nonce, token, child) {
  if (!page.opener || page.opener.closed) return false
  try {
    page.opener.postMessage({ type: 'home-scholar:linked', nonce, token, name: child.name }, HOME_BASE)
    return true
  } catch {
    return false
  }
}
