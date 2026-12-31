import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from '@phosphor-icons/react'
import { cn } from '../../lib/utils'

let openModalCount = 0
const modalStack = []
let previousHtmlOverflow = ''
let previousBodyOverflow = ''
let previousBodyPaddingRight = ''
let previousRootInert = false

function useModalLock(open, panelRef, onClose) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return

    const html = document.documentElement
    const root = document.getElementById('root')
    const panel = panelRef.current
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    if (openModalCount === 0) {
      const scrollbarWidth = window.innerWidth - html.clientWidth
      previousHtmlOverflow = html.style.overflow
      previousBodyOverflow = document.body.style.overflow
      previousBodyPaddingRight = document.body.style.paddingRight

      html.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`
      }
      if (root) {
        previousRootInert = root.inert
        root.inert = true
      }
    }
    openModalCount += 1
    if (panel) modalStack.push(panel)

    panel?.focus({ preventScroll: true })

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && onCloseRef.current && modalStack[modalStack.length - 1] === panel) {
        event.stopPropagation()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      const idx = modalStack.indexOf(panel)
      if (idx !== -1) modalStack.splice(idx, 1)
      openModalCount = Math.max(0, openModalCount - 1)
      if (openModalCount === 0) {
        html.style.overflow = previousHtmlOverflow
        document.body.style.overflow = previousBodyOverflow
        document.body.style.paddingRight = previousBodyPaddingRight
        if (root) {
          root.inert = previousRootInert
        }
      }
      previouslyFocused?.focus({ preventScroll: true })
    }
  }, [open, panelRef])
}

export function Dialog({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) {
  const panelRef = useRef(null)
  useModalLock(open, panelRef, onClose)

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#0B1F52]/55 p-2 backdrop-blur-[2px] sm:p-4 lg:p-6"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-[#BFDBFE] bg-white shadow-2xl outline-none sm:max-h-[90vh]',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#BFDBFE]/70 bg-[#1A5BFA] px-4 py-3.5 text-white sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold leading-snug sm:text-lg">{title}</h3>
            {subtitle && <p className="mt-0.5 break-words text-xs text-white/80">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
      </div>
    </div>,
    document.body
  )
}

export function Sheet({ open, onClose, title, subtitle, children }) {
  const panelRef = useRef(null)
  useModalLock(open, panelRef, onClose)

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end overscroll-contain bg-[#0B1F52]/50 backdrop-blur-[2px]"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-md flex-col border-l border-[#BFDBFE] bg-white shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-3 bg-[#1A5BFA] px-4 py-3.5 text-white sm:gap-4 sm:px-5 sm:py-4">
          <div className="min-w-0">
            {subtitle && <p className="font-mono text-xs text-white/80">{subtitle}</p>}
            <h3 className="break-words text-base font-bold leading-snug">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
      </div>
    </div>,
    document.body
  )
}
