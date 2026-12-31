import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './moneyTour.css'

const STEPS = [
  {
    target: 'balance',
    title: 'School earnings',
    words: 'Scholar balance shows this child’s school earnings and any adjustments recorded here.',
  },
  {
    target: 'award',
    title: 'Set money or stars',
    words: 'Open Assign money or stars for a child and choose a specific lesson or an unfinished activity in today’s plan.',
  },
  {
    target: 'adjust',
    title: 'Correct the Scholar balance',
    words: 'Enter a change in cents and a reason, then confirm with your parent password.',
  },
  {
    target: 'connect',
    title: 'Approve wallet sharing',
    words: 'Connect the student from School day in Home Base and approve sharing money and stars history in the Scholar window.',
  },
  {
    target: 'spending',
    title: 'Record spending in Home Base',
    words: 'Use Family money in Home Base to see the full balance and record purchases and cash payouts.',
  },
]

// This flag records only the version seen on this browser for the signed-in account.
const invitationKey = account => `home-scholar:money-tour:v1:${account}`

function needsInvitation(account) {
  try { return localStorage.getItem(invitationKey(account)) !== 'seen' } catch { return true }
}

function rememberInvitation(account) {
  try { localStorage.setItem(invitationKey(account), 'seen') } catch { /* The tour still works. */ }
}

export default function MoneyTour({ account, targets }) {
  const [invite, setInvite] = useState(() => needsInvitation(account))
  const [index, setIndex] = useState(null)
  const launcher = useRef(null)

  useEffect(() => {
    if (invite) rememberInvitation(account)
  }, [account, invite])

  function close() {
    setIndex(null)
    requestAnimationFrame(() => launcher.current?.focus())
  }

  return <>
    <div className={invite ? 'pd-money-tour-launch is-new' : 'pd-money-tour-launch'}
      role={invite ? 'complementary' : undefined} aria-label={invite ? 'Money tour invitation' : undefined}>
      {invite && <p>See how to set school rewards and track them in Home Base.</p>}
      <div className="pd-money-tour-launch-actions">
        <button ref={launcher} type="button" className="pd-button" aria-haspopup="dialog"
          onClick={() => { setInvite(false); setIndex(0) }}>Take a tour</button>
        {invite && <button type="button" className="pd-textbutton" onClick={() => {
          setInvite(false)
          launcher.current?.focus()
        }}>Dismiss invitation</button>}
      </div>
    </div>
    {index !== null && <TourDialog index={index} setIndex={setIndex} close={close} targets={targets} />}
  </>
}

function TourDialog({ index, setIndex, close, targets }) {
  const dialog = useRef(null)
  const card = useRef(null)
  const ring = useRef(null)
  const copy = useRef(null)
  const controls = useRef(null)
  const heading = useRef(null)
  const id = useId()
  const step = STEPS[index]

  useLayoutEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  useLayoutEffect(() => {
    const anchor = targets.current?.querySelector(`[data-money-tour="${step.target}"]`)
    const tip = card.current
    const highlight = ring.current
    const description = copy.current
    const actions = controls.current
    const viewport = window.visualViewport
    description.scrollTop = 0
    tip.scrollTop = 0
    anchor?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    heading.current?.focus({ preventScroll: true })

    function place() {
      const margin = 12
      const gap = 16
      const left = viewport?.offsetLeft ?? 0
      const top = viewport?.offsetTop ?? 0
      const width = viewport?.width ?? document.documentElement.clientWidth
      const height = viewport?.height ?? window.innerHeight
      const right = left + width
      const bottom = top + height
      const usableHeight = Math.max(1, height - margin * 2)
      tip.style.width = `${Math.max(1, Math.min(400, width - margin * 2))}px`
      const tipWidth = tip.getBoundingClientRect().width
      const border = tip.offsetHeight - tip.clientHeight
      const actionHeight = actions.offsetHeight
      const fullHeight = description.scrollHeight + actionHeight + border
      // Leave room for navigation and enough of the scrollable explanation
      // to tell where the step is. Center the tip if that would cover the anchor.
      const minimum = actionHeight + border + Math.min(description.scrollHeight, 72)
      const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null
      const edge = 4
      const rimLeft = Math.max(left, (rect?.left ?? left) - edge)
      const rimTop = Math.max(top, (rect?.top ?? top) - edge)
      const rimRight = Math.min(right, (rect?.right ?? left) + edge)
      const rimBottom = Math.min(bottom, (rect?.bottom ?? top) + edge)
      const belowRoom = bottom - margin - rimBottom - gap
      const aboveRoom = rimTop - gap - top - margin
      const visible = rect && rect.width > 0 && rect.height > 0 &&
        rect.bottom > top && rect.top < bottom && rect.right > left && rect.left < right
      const anchored = visible && Math.max(aboveRoom, belowRoom) >= minimum
      const placeBelow = belowRoom >= fullHeight || belowRoom >= aboveRoom
      const room = anchored ? (placeBelow ? belowRoom : aboveRoom) : usableHeight
      const tipHeight = Math.min(fullHeight, room)

      highlight.hidden = !anchored
      tip.classList.toggle('without-highlight', !anchored)
      // On a viewport smaller than the controls themselves, let the whole
      // tip scroll so that every control can still be reached.
      tip.classList.toggle('scroll-all', tipHeight < actionHeight + border + 32)
      tip.style.maxHeight = `${tipHeight}px`
      const center = anchored ? (rimLeft + rimRight) / 2 : left + width / 2
      const x = Math.max(left + margin, Math.min(center - tipWidth / 2, right - margin - tipWidth))
      const y = anchored ? (placeBelow ? rimBottom + gap : rimTop - gap - tipHeight) : top + (height - tipHeight) / 2
      tip.style.left = `${x}px`
      tip.style.top = `${y}px`
      if (anchored) {
        Object.assign(highlight.style, {
          left: `${rimLeft}px`, top: `${rimTop}px`,
          width: `${rimRight - rimLeft}px`, height: `${rimBottom - rimTop}px`,
        })
      }
      // Let keyboard users scroll clipped instructions before moving to the
      // action buttons, without adding a tab stop to steps where the copy fits.
      description.tabIndex = description.scrollHeight > description.clientHeight ? 0 : -1
    }

    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    const observer = new ResizeObserver(place)
    observer.observe(tip)
    observer.observe(actions)
    if (anchor) observer.observe(anchor)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
      observer.disconnect()
    }
  }, [step, targets])

  const last = index === STEPS.length - 1
  return createPortal(
    <dialog ref={dialog} className="pd-money-tour" aria-labelledby={id + '-title'} aria-describedby={id + '-words'}
      onCancel={event => { event.preventDefault(); close() }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const buttons = card.current.querySelectorAll('button:not(:disabled)')
        const first = copy.current.tabIndex === 0 ? copy.current : buttons[0]
        const lastButton = buttons[buttons.length - 1]
        if (event.shiftKey && (event.target === first || event.target === heading.current)) {
          event.preventDefault()
          lastButton?.focus()
        } else if (!event.shiftKey && event.target === lastButton) {
          event.preventDefault()
          first?.focus()
        }
      }}>
      <div ref={ring} className="pd-money-tour-ring" aria-hidden="true" hidden />
      <section ref={card} className="pd-money-tour-card">
        <div ref={copy} className="pd-money-tour-copy" role="region" aria-label="Tour instructions">
          <p className="pd-money-tour-progress">Step {index + 1} of {STEPS.length}</p>
          <h2 ref={heading} tabIndex={-1} id={id + '-title'}>{step.title}</h2>
          <p id={id + '-words'}>{step.words}</p>
        </div>
        <div ref={controls} className="pd-money-tour-controls">
          <button type="button" className="pd-textbutton" onClick={close}>Skip tour</button>
          <div>
            {index > 0 && <button type="button" className="pd-button" onClick={() => setIndex(index - 1)}>Back</button>}
            <button type="button" className="pd-button is-primary" onClick={() => last ? close() : setIndex(index + 1)}>
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </section>
    </dialog>,
    document.body,
  )
}
