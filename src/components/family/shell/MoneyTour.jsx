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
    const viewport = window.visualViewport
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
      tip.style.width = `${Math.min(400, width - margin * 2)}px`
      const tipWidth = tip.getBoundingClientRect().width
      const fullHeight = Math.min(tip.scrollHeight + tip.offsetHeight - tip.clientHeight, height - margin * 2)
      const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null
      const visible = rect && rect.width > 0 && rect.height > 0 && rect.bottom > top && rect.top < bottom
      const clampX = x => Math.max(left + margin, Math.min(x, right - margin - tipWidth))

      highlight.hidden = !visible
      tip.classList.toggle('without-highlight', !visible)
      if (!visible) {
        tip.style.maxHeight = `${height - margin * 2}px`
        tip.style.left = `${clampX(left + (width - tipWidth) / 2)}px`
        tip.style.top = `${top + (height - fullHeight) / 2}px`
        return
      }

      const edge = 4
      const rimLeft = Math.max(left, rect.left - edge)
      const rimTop = Math.max(top, rect.top - edge)
      const rimRight = Math.min(right, rect.right + edge)
      const rimBottom = Math.min(bottom, rect.bottom + edge)
      Object.assign(highlight.style, {
        left: `${rimLeft}px`, top: `${rimTop}px`,
        width: `${rimRight - rimLeft}px`, height: `${rimBottom - rimTop}px`,
      })
      const below = rimBottom + gap
      const above = rimTop - gap
      const belowRoom = bottom - margin - below
      const aboveRoom = above - (top + margin)
      const putBelow = belowRoom >= fullHeight || belowRoom >= aboveRoom
      const room = putBelow ? belowRoom : aboveRoom
      // Short screens keep the control visible by scrolling the contents of the tip.
      const tipHeight = Math.min(fullHeight, Math.max(80, room))
      const y = putBelow ? below : above - tipHeight
      tip.style.maxHeight = `${tipHeight}px`
      tip.style.left = `${clampX((rimLeft + rimRight - tipWidth) / 2)}px`
      tip.style.top = `${Math.max(top + margin, Math.min(y, bottom - margin - tipHeight))}px`
    }

    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    const observer = new ResizeObserver(place)
    observer.observe(tip)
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
        const first = buttons[0]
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
        <p className="pd-money-tour-progress">Step {index + 1} of {STEPS.length}</p>
        <h2 ref={heading} tabIndex={-1} id={id + '-title'}>{step.title}</h2>
        <p id={id + '-words'}>{step.words}</p>
        <div className="pd-money-tour-controls">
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
