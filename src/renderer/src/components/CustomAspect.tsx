import { useEffect, useRef, useState } from 'react'
import { aspectLabel, parseAspect, useAspectStore } from '@renderer/stores/useAspectStore'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/**
 * View > Aspect Ratio > Custom…: asks for a width and a height (21 and 9 for 21:9). Enter sets
 * it, Escape (or Cancel, or a click outside) leaves the shape as it was.
 */
export default function CustomAspect() {
  const open = useAspectStore((state) => state.customOpen)
  if (!open) return null
  return <Dialog />
}

function Dialog() {
  const fixed = useAspectStore.getState().fixed
  const [width, setWidth] = useState(fixed ? String(fixed.width) : '21')
  const [height, setHeight] = useState(fixed ? String(fixed.height) : '9')
  const widthInput = useRef<HTMLInputElement>(null)
  const shape = parseAspect(`${width}:${height}`)

  const cancel = () => {
    const { fixed: current, setCustomOpen } = useAspectStore.getState()
    setCustomOpen(false)
    // The menu ticked Custom… when it was clicked; tick the shape in use again
    window.api.layout.aspectChosen(current ? aspectLabel(current) : null)
  }
  const confirm = () => {
    if (shape) useAspectStore.getState().choose(shape)
  }

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    widthInput.current?.focus()
    widthInput.current?.select()
    return () => {
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  // Keys stay out of the editor underneath
  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Enter') {
      event.preventDefault()
      confirm()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  const field =
    'w-16 bg-stone-950 border border-stone-700 px-2 py-0.5 text-stone-100 tabular-nums focus:outline-none focus:border-highlight'

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-stone-950/60"
      onMouseDown={cancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-aspect-title"
        className="flex flex-col gap-3 border border-stone-700 bg-stone-900 p-4 font-neon text-sm shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <span id="custom-aspect-title">Custom aspect ratio</span>
        <div className="flex items-center gap-2">
          <input
            ref={widthInput}
            className={field}
            inputMode="decimal"
            aria-label="Width"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
          />
          <span className="text-stone-400">:</span>
          <input
            className={field}
            inputMode="decimal"
            aria-label="Height"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
          />
        </div>
        <span className="text-xs text-stone-400 h-4">
          {shape
            ? `${(shape.width / shape.height).toFixed(3)} wide for each 1 high`
            : 'Two numbers, like 21 and 9'}
        </span>
        <div className="flex justify-end gap-2 text-xs">
          <button
            className="px-2 py-0.5"
            onClick={cancel}
            {...hint('Keep the shape as it is', SHORTCUTS.escape)}
          >
            Cancel
          </button>
          <button
            className="px-2 py-0.5 bg-highlight border-highlight text-stone-50 disabled:opacity-40"
            disabled={!shape}
            onClick={confirm}
            {...hint('Use this shape', SHORTCUTS.enter)}
          >
            Set
          </button>
        </div>
      </div>
    </div>
  )
}
