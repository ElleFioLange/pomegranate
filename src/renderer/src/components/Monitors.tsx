import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import Header from './common/Header'
import { TILE_CAPTION, Tile } from './common/MonitorTile'
import CanvasMirror from './common/CanvasMirror'
import ProgramMonitor from './ProgramMonitor'
import { useAspectStore } from '@renderer/stores/useAspectStore'

// gap-2 between tiles
const GAP = 8
// The divider line between the two halves
const DIVIDER = 1
// Room for each half's thin vertical scrollbar
const SCROLLBAR = 6
// Each half shows two columns of tiles
const COLUMNS = 2
// The small label over each half
const LABEL = 16
// py-2 and px-4 around the tiles and the program monitor
const PADDING_Y = 16
const PADDING_X = 32
// The program monitor always gets at least this share of the panel's width
const PROGRAM_MIN_SHARE = 0.35

function LayerThumb({ instance }: { instance: ActiveSource<HydraState> }) {
  const canvas = instance.useStore((state) => state.canvas)
  const setFocused = useSourcesStore((state) => state.setFocused)
  return (
    <Tile caption={instance.name} showInProgram={() => canvas}>
      <CanvasMirror
        source={canvas}
        title={`Show ${instance.name}`}
        onClick={() => setFocused(instance.instanceId)}
      />
    </Tile>
  )
}

/** One half of the monitors: a label over two columns of tiles that scroll up and down */
function Half({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex-1 min-w-0 flex flex-col" aria-label={label}>
      <div
        className="shrink-0 px-4 text-[10px] text-stone-400 truncate"
        style={{ height: LABEL, lineHeight: `${LABEL}px`, marginTop: 4 }}
      >
        {label}
      </div>
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pb-2 pt-1 [scrollbar-width:thin] [scrollbar-color:var(--color-stone-700)_transparent]"
        style={{ scrollbarGutter: 'stable' }}
      >
        {children}
      </div>
    </section>
  )
}

/**
 * Bottom panel. The left half shows the focused patch's outputs (o0–o3, and up to o7) and the
 * right half every other Hydra layer (click one to switch to it), each two tiles across and
 * scrolling up and down past what fits. On the far right, a larger program monitor of what the
 * performance window shows.
 */
export default function Monitors() {
  const { focused, active } = useSourcesStore()
  const instance = focused !== null ? active[focused] : undefined
  const otherLayers = Object.values(active).filter(
    (source) => source.manifest.id === 'hydra' && source.instanceId !== focused
  ) as ActiveSource<HydraState>[]

  // Every tile is one size: two columns fill each half (no taller than one row the panel can
  // show whole), and the halves together want room for two rows of them.
  // The program monitor on the right takes the width that's left, up to the full panel height
  // (and never under PROGRAM_MIN_SHARE of the width).
  // Tiles take the performance window's shape (View > Sync Aspect Ratios)
  const aspect = useAspectStore((state) => state.aspect)
  const panelRef = useRef<HTMLDivElement>(null)
  const [tileHeight, setTileHeight] = useState(0)
  const [programHeight, setProgramHeight] = useState(0)
  const measure = useCallback(() => {
    const panel = panelRef.current
    if (!panel) return
    const { clientWidth: width, clientHeight: height } = panel

    const tileFit = (height - PADDING_Y - LABEL - 4 - GAP) / 2 - TILE_CAPTION
    const halfWidth = COLUMNS * tileFit * aspect + GAP * (COLUMNS - 1) + PADDING_X + SCROLLBAR
    const halvesWidth = 2 * halfWidth + DIVIDER

    const programFit = height - PADDING_Y - TILE_CAPTION
    const programChrome = PADDING_X + 1 // padding and the left border
    const programWidth = Math.min(
      programFit * aspect + programChrome,
      Math.max(width * PROGRAM_MIN_SHARE, width - halvesWidth)
    )
    const program = Math.max(24, Math.floor((programWidth - programChrome) / aspect))
    setProgramHeight((prev) => (prev === program ? prev : program))

    const half = (width - programWidth - DIVIDER) / 2
    const tileWidth = (half - PADDING_X - SCROLLBAR - GAP * (COLUMNS - 1)) / COLUMNS
    // Two columns fill each half; a short panel still shows one whole row and scrolls to the rest
    const oneRow = height - PADDING_Y - LABEL - 4 - TILE_CAPTION
    const next = Math.max(24, Math.floor(Math.min(oneRow, tileWidth / aspect)))
    setTileHeight((prev) => (prev === next ? prev : next))
  }, [aspect])
  useEffect(() => {
    if (!panelRef.current) return
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(panelRef.current)
    return () => resize.disconnect()
  }, [measure])

  return (
    <div className="flex flex-col h-full">
      <Header title="MONITORS" />
      <div ref={panelRef} className="flex-1 min-h-0 flex">
        <div
          className="flex-1 min-w-0 flex"
          style={{ '--tile-h': `${tileHeight}px` } as React.CSSProperties}
        >
          <Half label={instance ? `this patch · ${instance.name}` : 'this patch'}>
            {instance?.Monitor ? <instance.Monitor instanceId={instance.instanceId} /> : null}
          </Half>
          <div className="w-px shrink-0 bg-stone-700" aria-hidden="true" />
          <Half label={otherLayers.length ? 'other patches' : 'other patches · none open'}>
            <div className="grid grid-cols-2 gap-2 w-max">
              {otherLayers.map((layer) => (
                <LayerThumb key={layer.instanceId} instance={layer} />
              ))}
            </div>
          </Half>
        </div>
        <div
          className="shrink-0 border-l border-stone-700 bg-stone-900/60 px-4 py-2"
          style={{ '--tile-h': `${programHeight}px` } as React.CSSProperties}
        >
          <ProgramMonitor />
        </div>
      </div>
    </div>
  )
}
