import { useEffect, useRef } from 'react'
import { useMixerPresetsStore } from '@renderer/stores/useMixerPresetsStore'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/**
 * "Delete <preset>?" after Shift+clicking a mixer preset. Delete is the default: Enter deletes,
 * Escape (or Keep it, or a click outside) keeps it. Keys are caught before the editor sees them.
 */
export default function PresetDelete() {
  const { deleting, presets, deletePreset, cancelDelete } = useMixerPresetsStore()
  const name = presets.find(({ id }) => id === deleting)?.name
  const deleteButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!deleting) return
    const previous = document.activeElement as HTMLElement | null
    deleteButton.current?.focus()
    // Only Tab moves between the buttons; every other key stays out of the editor underneath
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Enter') {
        if (document.activeElement === keepButton.current) cancelDelete()
        else deletePreset(deleting)
      } else if (event.key === 'Escape') cancelDelete()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (previous?.isConnected) previous.focus()
    }
  }, [deleting, deletePreset, cancelDelete])

  if (!deleting || name === undefined) return null

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-stone-950/60"
      onMouseDown={cancelDelete}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="preset-delete-title"
        className="flex flex-col gap-3 border border-stone-700 bg-stone-900 p-4 font-neon text-sm shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span id="preset-delete-title">
          Delete the preset <span className="text-rose-400">{name}</span>?
        </span>
        <div className="flex justify-end gap-2 text-xs">
          <button
            ref={keepButton}
            className="px-2 py-0.5"
            onClick={cancelDelete}
            {...hint('Keep the preset', SHORTCUTS.escape)}
          >
            Keep it
          </button>
          <button
            ref={deleteButton}
            className="px-2 py-0.5 bg-rose-700 border-rose-700 text-stone-50 hover:bg-rose-600"
            onClick={() => deletePreset(deleting)}
            {...hint('Delete the preset', SHORTCUTS.enter)}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
