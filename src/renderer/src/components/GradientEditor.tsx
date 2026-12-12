import { useRef, useState } from 'react'
import {
  cssGradient,
  MAX_STOPS,
  MID_MAX,
  MID_MIN,
  usePaletteStore
} from '@renderer/graphics/palette'
import { focusHome } from '@renderer/utils/editorFocus'
import ColorPicker from './common/ColorPicker'

/** What's picked in the editor: a stop, or the midpoint after stop `index` */
type Selection = { kind: 'stop' | 'mid'; index: number } | null

/** Dragging a stop this far below its row takes it out when let go */
const PULL_OFF_PX = 24

/** A click that moves less than this is a click, not a drag */
const DRAG_PX = 2

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
const percent = (x: number) => Math.round(x * 1000) / 10

/**
 * The palette's gradient, edited as in Photoshop's gradient editor: the bar, its colour stops
 * under it and a midpoint diamond between each two. Click on or under the bar to add a stop (in
 * the colour the gradient has there) and drag to place it; drag a stop to move it, or down off the
 * row to take it out; drag a diamond to move where its two colours meet half and half.
 * Double-click a stop to change its colour. The row below edits the picked stop (colour, location,
 * delete) or midpoint; Delete takes the picked stop out, arrows nudge it by 1% (Shift: 10%) and
 * Escape lets go.
 */
export default function GradientEditor() {
  const { gradient, addStop, removeStop, moveStop, setMid, setStopColor, reverse } =
    usePaletteStore()
  const { stops, mids } = gradient
  const [picked, setPicked] = useState<Selection>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  // The stop being dragged off the row, to go when let go
  const [pulling, setPulling] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  // A palette picked from outside can have fewer stops than the one picked here
  const selection: Selection =
    picked && picked.index < (picked.kind === 'stop' ? stops.length : mids.length) ? picked : null
  const stop = selection?.kind === 'stop' ? stops[selection.index] : null

  /** Where the pointer is along the bar, 0–1 */
  const placeOf = (clientX: number) => {
    const box = trackRef.current!.getBoundingClientRect()
    return clamp((clientX - box.left) / box.width, 0, 1)
  }

  /**
   * Follows the pointer from a pointer-down until it's let go. `onMove` gets the place along the
   * bar and how far below the track the pointer is; nothing moves until it has gone DRAG_PX.
   */
  const drag = (
    event: React.PointerEvent,
    onMove: (at: number, below: number) => void,
    onUp?: (moved: boolean) => void
  ) => {
    event.preventDefault()
    event.stopPropagation()
    rootRef.current?.focus()
    const target = event.currentTarget as HTMLElement
    target.setPointerCapture(event.pointerId)
    const startX = event.clientX
    const startY = event.clientY
    let moved = false
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_PX) return
      moved = true
      onMove(placeOf(e.clientX), e.clientY - trackRef.current!.getBoundingClientRect().bottom)
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
      onUp?.(moved)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  /** Drags stop `start`, which moves to other indices as it passes other stops */
  const dragStop = (event: React.PointerEvent, start: number) => {
    let index = start
    let off = false
    setPicked({ kind: 'stop', index })
    drag(
      event,
      (at, below) => {
        off = below > PULL_OFF_PX && usePaletteStore.getState().gradient.stops.length > 2
        setPulling(off ? index : null)
        if (off) return
        index = moveStop(index, at)
        setPicked({ kind: 'stop', index })
      },
      () => {
        setPulling(null)
        if (!off) return
        removeStop(index)
        setPicked(null)
      }
    )
  }

  /** A pointer-down on the bar or the row under it: a new stop there, dragged from the start */
  const addAt = (event: React.PointerEvent) => {
    if (event.button !== 0) return
    const index = addStop(placeOf(event.clientX))
    if (index < 0) return
    dragStop(event, index)
  }

  const dragMid = (event: React.PointerEvent, index: number) => {
    setPicked({ kind: 'mid', index })
    drag(event, (at) => {
      const { stops } = usePaletteStore.getState().gradient
      const span = stops[index + 1].at - stops[index].at
      if (span > 0) setMid(index, (at - stops[index].at) / span)
    })
  }

  const nudge = (by: number) => {
    if (!selection) return
    if (selection.kind === 'stop') {
      setPicked({ kind: 'stop', index: moveStop(selection.index, stops[selection.index].at + by) })
    } else setMid(selection.index, mids[selection.index] + by)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.target !== event.currentTarget) return
    if ((event.key === 'Delete' || event.key === 'Backspace') && selection?.kind === 'stop') {
      event.preventDefault()
      removeStop(selection.index)
      setPicked(null)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      nudge((event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 0.1 : 0.01))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setPicked(null)
      rootRef.current?.blur()
      focusHome()
    }
  }

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      // Clicks here keep the focus, so Delete and the arrows reach it (utils/editorFocus.ts)
      data-keeps-focus
      className="flex flex-col gap-1 outline-none"
      onKeyDown={onKeyDown}
      aria-label="Gradient"
    >
      <div ref={trackRef} className="relative mx-1.5 select-none touch-none">
        <div
          className="h-6 border border-stone-600 cursor-copy"
          style={{ background: cssGradient(gradient) }}
          onPointerDown={addAt}
          title={stops.length < MAX_STOPS ? 'Click to add a stop here' : undefined}
        />
        {/* The midpoints, between each two stops */}
        <div className="relative h-2.5">
          {mids.map((mid, i) => {
            const at = stops[i].at + (stops[i + 1].at - stops[i].at) * mid
            const current = selection?.kind === 'mid' && selection.index === i
            const near =
              selection?.kind === 'stop' && (selection.index === i || selection.index === i + 1)
            return (
              <div
                key={i}
                role="slider"
                aria-label={`Midpoint ${i + 1}`}
                aria-valuenow={percent(mid)}
                className={`absolute top-0.5 size-1.5 -translate-x-1/2 rotate-45 cursor-ew-resize ${
                  current
                    ? 'bg-highlight'
                    : near
                      ? 'bg-stone-300 hover:bg-highlight'
                      : 'bg-stone-500 hover:bg-highlight'
                }`}
                style={{ left: `${at * 100}%` }}
                onPointerDown={(event) => dragMid(event, i)}
                title={`Midpoint: ${percent(mid)}% between its stops (drag to move)`}
              />
            )
          })}
        </div>
        {/* The stops; empty space here adds one too */}
        <div className="relative h-4 cursor-copy" onPointerDown={addAt}>
          {stops.map(({ color, at }, i) => {
            const current = selection?.kind === 'stop' && selection.index === i
            return (
              <div
                key={i}
                role="slider"
                aria-label={`Stop ${i + 1}`}
                aria-valuenow={percent(at)}
                className={`absolute top-0 w-2.5 h-3.5 -translate-x-1/2 cursor-pointer ${
                  current ? 'bg-highlight' : 'bg-stone-400 hover:bg-highlight'
                } ${pulling === i ? 'opacity-30' : ''}`}
                style={{
                  left: `${at * 100}%`,
                  clipPath: 'polygon(50% 0, 100% 35%, 100% 100%, 0 100%, 0 35%)'
                }}
                onPointerDown={(event) => event.button === 0 && dragStop(event, i)}
                onDoubleClick={() => {
                  setPicked({ kind: 'stop', index: i })
                  setPickerOpen(true)
                }}
                title={`${color} at ${percent(at)}%: drag to move, down to take out, double-click to change the colour`}
              >
                <div
                  className="absolute inset-x-[1.5px] bottom-[1.5px] top-[3px]"
                  style={{
                    background: color,
                    clipPath: 'polygon(50% 0, 100% 30%, 100% 100%, 0 100%, 0 30%)'
                  }}
                />
              </div>
            )
          })}
        </div>
      </div>
      <div className="flex items-center gap-2 min-h-5">
        {stop && selection ? (
          <>
            <ColorPicker
              value={stop.color}
              label={`Stop ${selection.index + 1}'s colour`}
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              onChange={(color) => setStopColor(selection.index, color)}
            />
            <PercentBox
              label="location"
              value={stop.at}
              onChange={(at) => setPicked({ kind: 'stop', index: moveStop(selection.index, at) })}
            />
            <button
              className="text-xs px-1"
              disabled={stops.length <= 2}
              onClick={() => {
                removeStop(selection.index)
                setPicked(null)
              }}
              title="Take this stop out (Delete; or drag it down off the row)"
            >
              delete
            </button>
          </>
        ) : selection?.kind === 'mid' ? (
          <PercentBox
            label="midpoint"
            value={mids[selection.index]}
            min={MID_MIN}
            max={MID_MAX}
            onChange={(mid) => setMid(selection.index, mid)}
          />
        ) : (
          <span className="text-stone-500 truncate">click under the bar to add a stop</span>
        )}
        <button
          className="text-xs px-1 ml-auto"
          onClick={reverse}
          title="Reverse the gradient: dark parts take the light end"
        >
          ⇄
        </button>
      </div>
    </div>
  )
}

type PercentBoxProps = {
  label: string
  /** 0–1 */
  value: number
  min?: number
  max?: number
  onChange: (value: number) => void
}

/** A labelled number box in percent; sets the value on Enter or blur */
function PercentBox({ label, value, min = 0, max = 1, onChange }: PercentBoxProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = parseFloat(draft)
    if (Number.isFinite(n)) onChange(clamp(n / 100, min, max))
    setDraft(null)
  }
  return (
    <label className="flex items-center gap-1 min-w-0">
      <span className="text-stone-400">{label}</span>
      <input
        type="number"
        className="w-12 bg-stone-950 border border-stone-700 px-1 py-0.5 outline-none focus:border-highlight"
        value={draft ?? percent(value)}
        min={min * 100}
        max={max * 100}
        step={1}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') commit()
          if (event.key === 'Escape') setDraft(null)
        }}
      />
      <span className="text-stone-400">%</span>
    </label>
  )
}
