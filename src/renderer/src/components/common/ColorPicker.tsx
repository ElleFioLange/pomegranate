import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type ColorPickerProps = {
  /** `#rrggbb` */
  value: string
  onChange: (color: string) => void
  /** A remove button in the picker, when given */
  onRemove?: () => void
  label: string
  /** The swatch's hover text (by default the colour and what clicking does) */
  title?: string
  /** Whether the picker is open, when the caller opens it too (a double-click elsewhere) */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/** The picker's size, px */
const WIDTH = 200
const HEIGHT = 196

type Hsv = { h: number; s: number; v: number }

function hexToHsv(hex: string): Hsv {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: h * 60, s: max === 0 ? 0 : d / max, v: max }
}

function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return `#${[f(5), f(3), f(1)]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Calls `onMove` with where the pointer is in `element` (0–1 across and down) as it drags */
function useDrag(onMove: (x: number, y: number) => void) {
  return (event: React.PointerEvent<HTMLDivElement>) => {
    const element = event.currentTarget
    element.setPointerCapture(event.pointerId)
    const move = (e: PointerEvent | React.PointerEvent) => {
      const box = element.getBoundingClientRect()
      onMove(
        clamp01((e.clientX - box.left) / box.width),
        clamp01((e.clientY - box.top) / box.height)
      )
    }
    move(event)
    const up = () => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
  }
}

/**
 * A colour swatch that opens Pomegranate's own colour picker (the system's can't be styled):
 * saturation and brightness in a square, a hue strip and the hex code. Changes land as you drag.
 * Escape or a click elsewhere closes it.
 */
export default function ColorPicker({
  value,
  onChange,
  onRemove,
  label,
  title,
  open: openProp,
  onOpenChange
}: ColorPickerProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const openChange = useRef(onOpenChange)
  openChange.current = onOpenChange
  const setOpen = useCallback((next: boolean) => {
    setOpenState(next)
    openChange.current?.(next)
  }, [])
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // Kept apart from the hex, so hue holds while the colour is grey or black
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Follows the colour when it changes from outside (a palette picked)
  useEffect(() => {
    if (hsvToHex(hsv) !== value) setHsv(hexToHsv(value))
    // Only when the value changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const set = (next: Hsv) => {
    setHsv(next)
    setHexDraft(null)
    onChange(hsvToHex(next))
  }

  // Under the swatch (above it when there's no room), in the swatch's own window
  useLayoutEffect(() => {
    if (!open) return
    const button = buttonRef.current
    if (!button) return
    const box = button.getBoundingClientRect()
    const view = button.ownerDocument.defaultView ?? window
    const left = Math.max(4, Math.min(box.left, view.innerWidth - WIDTH - 4))
    const top = view.innerHeight - box.bottom >= HEIGHT + 4 ? box.bottom + 4 : box.top - 4 - HEIGHT
    setPlace({ left, top: Math.max(4, top) })
    panelRef.current?.focus()
  }, [open])

  // A click anywhere else closes it
  useEffect(() => {
    if (!open) return
    const doc = buttonRef.current?.ownerDocument ?? document
    const away = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return
      setOpen(false)
    }
    doc.addEventListener('pointerdown', away, true)
    return () => doc.removeEventListener('pointerdown', away, true)
  }, [open, setOpen])

  const dragSquare = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }))
  const dragHue = useDrag((x) => set({ ...hsv, h: x * 360 }))

  const commitHex = () => {
    if (hexDraft === null) return
    const hex = hexDraft.startsWith('#') ? hexDraft : `#${hexDraft}`
    if (/^#[0-9a-f]{6}$/i.test(hex)) set(hexToHsv(hex.toLowerCase()))
    setHexDraft(null)
  }

  const panel =
    open && place
      ? createPortal(
          <div
            ref={panelRef}
            tabIndex={-1}
            // Clicks in here keep the focus (the hex box), not the editor (utils/editorFocus.ts)
            data-keeps-focus
            role="dialog"
            aria-label={label}
            className="fixed z-50 flex flex-col gap-2 p-2 bg-stone-900 border border-stone-700 shadow-lg font-neon text-xs text-stone-100 outline-none"
            style={{ left: place.left, top: place.top, width: WIDTH }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              event.preventDefault()
              event.stopPropagation()
              setOpen(false)
              buttonRef.current?.focus()
            }}
          >
            <div
              className="relative h-28 cursor-crosshair touch-none border border-stone-700"
              style={{
                background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex({ h: hsv.h, s: 1, v: 1 })})`
              }}
              onPointerDown={dragSquare}
            >
              <div
                className="absolute size-3 -translate-1/2 border-2 border-stone-50 outline outline-stone-950 pointer-events-none"
                style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }}
              />
            </div>
            <div
              className="relative h-3 cursor-ew-resize touch-none border border-stone-700"
              style={{
                background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)'
              }}
              onPointerDown={dragHue}
            >
              <div
                className="absolute top-[-3px] bottom-[-3px] w-1.5 -translate-x-1/2 bg-stone-50 outline outline-stone-950 pointer-events-none"
                style={{ left: `${(hsv.h / 360) * 100}%` }}
              />
            </div>
            <div className="flex items-center gap-2">
              <div
                className="size-5 shrink-0 border border-stone-600"
                style={{ background: value }}
              />
              <input
                aria-label="Hex colour"
                className="min-w-0 flex-1 bg-stone-950 border border-stone-700 px-1 py-0.5 outline-none focus:border-highlight"
                value={hexDraft ?? value}
                onFocus={(event) => event.target.select()}
                onChange={(event) => setHexDraft(event.target.value.trim())}
                onBlur={commitHex}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitHex()
                  if (event.key !== 'Escape') event.stopPropagation()
                }}
                spellCheck={false}
              />
              {onRemove && (
                <button
                  className="text-xs px-1 text-stone-400"
                  onClick={() => {
                    setOpen(false)
                    onRemove()
                  }}
                  title="Take this colour out of the palette"
                >
                  remove
                </button>
              )}
            </div>
          </div>,
          buttonRef.current?.ownerDocument.body ?? document.body
        )
      : null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={title ?? `${value}: click to change${onRemove ? ', right-click to take out' : ''}`}
        className={`size-5 p-0 border ${open ? 'border-highlight' : 'border-stone-600 hover:border-highlight'}`}
        style={{ background: value }}
        onClick={() => setOpen(!open)}
        onContextMenu={(event) => {
          if (!onRemove) return
          event.preventDefault()
          onRemove()
        }}
      />
      {panel}
    </>
  )
}
