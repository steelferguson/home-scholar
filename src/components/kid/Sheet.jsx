import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

// A big bottom sheet for kid forms and lists. Escape or the backdrop closes it.
export default function Sheet({ title, onClose, children, testId }) {
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })
  useEffect(() => {
    closeRef.current?.focus()
    const key = event => { if (event.key === 'Escape') onCloseRef.current() }
    window.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = overflow }
  }, [])
  return createPortal(<div className="fixed inset-0 z-40 bg-stone-900/50 flex items-end sm:items-center justify-center" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label={title} data-testid={testId} onClick={event => event.stopPropagation()}
      className="w-full sm:max-w-[560px] max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white px-5 pt-4 pb-8 shadow-2xl">
      <div className="flex items-center gap-3 mb-3">
        <h2 className="flex-1 text-[26px] font-extrabold text-stone-900">{title}</h2>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"
          className="w-12 h-12 flex-none rounded-full bg-stone-100 text-2xl font-bold text-stone-700">✕</button>
      </div>
      {children}
    </section>
  </div>, document.body)
}
