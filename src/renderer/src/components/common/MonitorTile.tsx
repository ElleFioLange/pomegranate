import { ReactNode, useEffect, useRef } from 'react'
import { useMonitorHoverStore } from '@renderer/stores/useMonitorHoverStore'

/** Small caption under each tile: o0–o7, a layer's name, or "program" */
const CAPTION_HEIGHT = 14
// gap-0.5 between a tile and its caption
const CAPTION_GAP = 2
/** Height a tile's caption adds under it */
export const TILE_CAPTION = CAPTION_HEIGHT + CAPTION_GAP

/**
 * Shared tile styling: 16:9 at the height the Monitors panel sets in --tile-h, so tiles
 * grow and shrink with the panel.
 */
export const TILE_CLASS = 'block h-(--tile-h) w-[calc(var(--tile-h)*16/9)] shrink-0 bg-black'

/** A row of monitor tiles in the bottom panel */
export function MonitorRow({ children }: { children?: ReactNode }) {
  return <div className="flex gap-2">{children}</div>
}

/**
 * A tile with a small caption under it. With `showInProgram`, hovering it shows that canvas in
 * the program monitor, captioned with `programLabel` (the caption by default).
 */
export function Tile({
  caption,
  children,
  showInProgram,
  programLabel
}: {
  caption: string
  children: ReactNode
  showInProgram?: () => HTMLCanvasElement | null | undefined
  programLabel?: string
}) {
  const hovering = useRef(false)
  const label = programLabel ?? caption
  const show = () => {
    const canvas = showInProgram?.()
    if (!canvas) return
    hovering.current = true
    useMonitorHoverStore.getState().setHovered({ label, canvas })
  }
  const hide = () => {
    if (!hovering.current) return
    hovering.current = false
    useMonitorHoverStore.getState().setHovered(null)
  }
  // A tile that goes away under the pointer (a layer closes or loses focus) lets go too
  useEffect(() => () => hide(), [])

  return (
    <div
      data-tile
      className="shrink-0 flex flex-col gap-0.5"
      onPointerEnter={showInProgram ? show : undefined}
      onPointerLeave={showInProgram ? hide : undefined}
    >
      {children}
      <span
        className="text-[10px] text-stone-500 truncate w-[calc(var(--tile-h)*16/9)]"
        style={{ height: CAPTION_HEIGHT, lineHeight: `${CAPTION_HEIGHT}px` }}
      >
        {caption}
      </span>
    </div>
  )
}
