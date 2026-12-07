import { useEffect, useRef, useState } from 'react'
import { defaultPresetName, useMixerPresetsStore } from '@renderer/stores/useMixerPresetsStore'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/**
 * Saving a mixer preset (Cmd+S in preview mode, or the presets' save button) asks for its name.
 * Enter saves, Escape (or Cancel, or a click outside) saves nothing.
 */
export default function PresetName() {
  const naming = useMixerPresetsStore((state) => state.naming)
  if (!naming) return null
  return <Dialog />
}

function Dialog() {
  const { naming, presets, savePreset, cancelSave } = useMixerPresetsStore()
  const [name, setName] = useState(() => defaultPresetName(presets))
  const input = useRef<HTMLInputElement>(null)

  const save = () => {
    if (naming) savePreset(naming, name)
  }

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    input.current?.focus()
    input.current?.select()
    return () => {
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  // Keys stay out of the editor underneath
  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Enter') {
      event.preventDefault()
      save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancelSave()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-stone-950/60"
      onMouseDown={cancelSave}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preset-name-title"
        className="flex flex-col gap-3 border border-stone-700 bg-stone-900 p-4 font-neon text-sm shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <span id="preset-name-title">Save the mix as a preset</span>
        <input
          ref={input}
          className="w-56 bg-stone-950 border border-stone-700 px-2 py-0.5 text-stone-100 focus:outline-none focus:border-highlight"
          aria-label="Preset name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex justify-end gap-2 text-xs">
          <button
            className="px-2 py-0.5"
            onClick={cancelSave}
            {...hint("Don't save it", SHORTCUTS.escape)}
          >
            Cancel
          </button>
          <button
            className="px-2 py-0.5 bg-highlight border-highlight text-stone-50"
            onClick={save}
            {...hint('Save the preset', SHORTCUTS.enter)}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
