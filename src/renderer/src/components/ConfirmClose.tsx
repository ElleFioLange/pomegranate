import { useEffect, useRef } from 'react'
import { useConfirmCloseStore } from '@renderer/stores/useConfirmCloseStore'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/**
 * "Close <patch>?" before a layer closes. Close is the default: Enter closes the patch, Escape
 * (or Keep it, or a click outside) keeps it. Keys are caught before the editor sees them.
 */
export default function ConfirmClose() {
  const { pending, confirm, cancel } = useConfirmCloseStore()
  const name = useSourcesStore((state) => (pending ? state.active[pending]?.name : undefined))
  const closeButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!pending) return
    // Give the focus back to wherever it was (e.g. the editor) once answered
    const previous = document.activeElement as HTMLElement | null
    closeButton.current?.focus()
    // Only Tab moves between the buttons; every other key stays out of the editor underneath
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') return
      event.preventDefault()
      event.stopPropagation()
      // Enter answers with the focused button: Close unless you've tabbed to Keep it
      if (event.key === 'Enter') {
        if (document.activeElement === keepButton.current) cancel()
        else confirm()
      } else if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (previous?.isConnected) previous.focus()
    }
  }, [pending, confirm, cancel])

  // The layer closed some other way meanwhile
  useEffect(() => {
    if (pending && name === undefined) cancel()
  }, [pending, name, cancel])

  if (!pending || name === undefined) return null

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-stone-950/60"
      onMouseDown={cancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-close-title"
        className="flex flex-col gap-3 border border-stone-700 bg-stone-900 p-4 font-neon text-sm shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span id="confirm-close-title">
          Close <span className="text-highlight">{name}</span>?
        </span>
        <div className="flex justify-end gap-2 text-xs">
          <button
            ref={keepButton}
            className="px-2 py-0.5"
            onClick={cancel}
            {...hint('Keep the patch open', SHORTCUTS.escape)}
          >
            Keep it
          </button>
          <button
            ref={closeButton}
            className="px-2 py-0.5 bg-highlight border-highlight text-stone-50"
            onClick={confirm}
            {...hint('Close the patch', SHORTCUTS.enter)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
