import { useEffect, useRef, useState } from 'react'
import {
  ImperativePanelGroupHandle,
  ImperativePanelHandle,
  Panel,
  PanelGroup,
  PanelResizeHandle
} from 'react-resizable-panels'
import Workspace from './Workspace'
import Controls from './Controls'
import Monitors from './Monitors'
import Mixer from './Mixer'
import Devices from './Devices'
import Palette from './Palette'
import { useMixerLayoutStore } from '@renderer/stores/useMixerLayoutStore'
import { SidePanel, usePanelsStore } from '@renderer/stores/usePanelsStore'
import BeatClock, { BEAT_CLOCK_HEIGHT } from './BeatClock'
import Docs from './Docs'
import { useDocsStore } from '@renderer/stores/useDocsStore'
import { useAspectStore } from '@renderer/stores/useAspectStore'

// The editor's header (h-8) sits above its area, which has the performance window's shape
const EDITOR_HEADER = 32
// The editor never takes less or more than this share of the left side's height
const EDITOR_MIN = 40
const EDITOR_MAX = 80
// The left side never takes less than this share of the window's width
const LEFT_MIN = 50
// The devices panel's height, px
const DEVICES_HEIGHT = 108
// A panel folded down to its header (h-8), px
const PANEL_HEADER = 32
// Controls and the palette never get smaller than this while open, px
const PANEL_MIN = 80
// The mixer never gets the sidebar's last this many px (unless expanded)
const BELOW_MIXER_MIN = 160
// The panels under the mixer, top to bottom, and the ones whose height isn't fixed
const BELOW: SidePanel[] = ['clock', 'controls', 'palette', 'devices']
const FLEXIBLE: SidePanel[] = ['controls', 'palette']

// Left: the editor on top, monitors below. Right: a full-height sidebar with the mixer on top
// (just tall enough for its presets, fade and one layer, `compactHeight`, unless its divider is
// dragged; the whole sidebar while expanded, Cmd+M), then the beat clock, the focused layer's
// controls, the palette and the devices at the bottom.
export default function Layout() {
  const leftRef = useRef<HTMLDivElement>(null)
  const leftPanel = useRef<ImperativePanelHandle>(null)
  const editorPanel = useRef<ImperativePanelHandle>(null)
  const monitorsPanel = useRef<ImperativePanelHandle>(null)
  const docsOpen = useDocsStore((state) => state.open)
  const { expanded, compactHeight, setExpanded } = useMixerLayoutStore()
  const mixerCollapsed = usePanelsStore((state) => state.collapsed.mixer)
  // The panels under the mixer, which fold down to their headers through these
  const belowGroup = useRef<ImperativePanelGroupHandle>(null)
  // Each panel's size before it was folded, to open back to
  const openSizes = useRef<Partial<Record<SidePanel, number>>>({})
  // The mixer's height when its divider has been dragged (double-click goes back to fitting)
  const [mixerDragged, setMixerDragged] = useState<number | null>(null)
  // The beat clock and the devices keep the same height in pixels however tall the panels under
  // the mixer are, so their shares follow that height
  const sidebarRef = useRef<HTMLDivElement>(null)
  const belowRef = useRef<HTMLDivElement>(null)
  const [sidebarHeight, setSidebarHeight] = useState(() => window.innerHeight)
  const [belowHeight, setBelowHeight] = useState(() => Math.max(1, window.innerHeight - 260))
  const share = (px: number) => Math.min(30, (px / Math.max(1, belowHeight)) * 100)
  const clockSize = share(BEAT_CLOCK_HEIGHT)
  const devicesSize = share(DEVICES_HEIGHT)
  const headerSize = share(PANEL_HEADER)
  const panelMin = share(PANEL_MIN)
  // Devices starts folded, so Controls gets the room: most of what's left, the palette the rest
  const rest = 100 - clockSize - headerSize
  const mixerHeight = mixerCollapsed
    ? PANEL_HEADER
    : Math.max(0, Math.min(mixerDragged ?? compactHeight, sidebarHeight - BELOW_MIXER_MIN))

  // The sizes the fold handlers work with, as of the last render
  const sizes = useRef({ headerSize, clockSize, devicesSize, panelMin })
  sizes.current = { headerSize, clockSize, devicesSize, panelMin }

  // The arrows in the panels' headers fold them through here (stores/usePanelsStore.ts)
  useEffect(() => {
    const { setHandler, setCollapsed } = usePanelsStore.getState()
    /**
     * Folds a panel under the mixer to its header, or opens it again. The room it frees or needs
     * goes to or comes from Controls, then the palette, never the clock or the devices (left to
     * itself the panel group would hand it to the next panel, opening a folded Devices). With
     * nothing else open to take the room, the other of Controls and the palette opens.
     */
    const fold = (id: SidePanel) => {
      const group = belowGroup.current
      if (!group) return
      const { headerSize, clockSize, devicesSize, panelMin } = sizes.current
      const layout = group.getLayout()
      const i = BELOW.indexOf(id)
      const folded = (size: number) => size <= headerSize + 0.01
      let target: number
      if (!folded(layout[i])) {
        openSizes.current[id] = layout[i]
        target = headerSize
      } else
        target =
          id === 'clock'
            ? clockSize
            : id === 'devices'
              ? devicesSize
              : Math.max(panelMin, openSizes.current[id] ?? 30)
      const next = [...layout]
      next[i] = target
      // Above 0 the room freed, below 0 the room wanted
      let room = layout[i] - target
      const takers = FLEXIBLE.filter((other) => other !== id)
        .map((other) => BELOW.indexOf(other))
        .filter((j) => !folded(next[j]))
      for (const j of takers) {
        if (room >= 0) {
          next[j] += room
          room = 0
          break
        }
        const take = Math.min(Math.max(0, next[j] - panelMin), -room)
        next[j] -= take
        room += take
      }
      if (room > 0.01) next[BELOW.indexOf(id === 'controls' ? 'palette' : 'controls')] += room
      // Not enough room to open it fully: it opens as far as there is room
      else if (room < -0.01) next[i] += room
      group.setLayout(next)
      BELOW.forEach((panel, j) => setCollapsed(panel, folded(next[j])))
    }
    for (const id of BELOW) setHandler(id, () => fold(id))
    // Folding the mixer while it fills the sidebar gives the others their room back too
    setHandler('mixer', () => {
      const { collapsed } = usePanelsStore.getState()
      if (!collapsed.mixer && useMixerLayoutStore.getState().expanded) setExpanded(false)
      setCollapsed('mixer', !collapsed.mixer)
    })
    return () => {
      for (const id of ['mixer', ...BELOW] as SidePanel[]) setHandler(id, undefined)
    }
  }, [setExpanded])

  /** A panel under the mixer reports folding and unfolding (dragged shut, or its arrow) */
  const folds = (id: SidePanel) => ({
    onCollapse: () => usePanelsStore.getState().setCollapsed(id, true),
    onExpand: () => usePanelsStore.getState().setCollapsed(id, false)
  })

  /** Dragging the divider under the mixer sets its height */
  const dragMixer = (event: React.PointerEvent<HTMLDivElement>) => {
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    const startY = event.clientY
    const start = mixerHeight
    const move = (e: PointerEvent) => setMixerDragged(Math.max(80, start + e.clientY - startY))
    const up = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
  }

  useEffect(() => {
    const sidebar = sidebarRef.current
    const below = belowRef.current
    if (!sidebar || !below) return
    const observer = new ResizeObserver(() => {
      const { height } = sidebar.getBoundingClientRect()
      if (height > 0) setSidebarHeight(height)
      // Hidden (0) while the mixer is expanded: keep the last height
      const under = below.getBoundingClientRect().height
      if (under > 0) setBelowHeight(under)
    })
    observer.observe(sidebar)
    observer.observe(below)
    return () => observer.disconnect()
  }, [])

  // Whenever the left side changes size (window resize, sidebar drag) or the performance window's
  // shape is synced, give the editor exactly that shape and the monitors everything under it.
  // Dragging the divider between them still works; the editor then letterboxes to keep its shape.
  useEffect(() => {
    const left = leftRef.current
    if (!left) return
    const fit = () => {
      // A shape picked in View > Aspect Ratio leaves the panels as they are
      if (monitorsPanel.current?.isCollapsed() || useAspectStore.getState().fixed) return
      const { width, height } = left.getBoundingClientRect()
      if (width === 0 || height === 0) return
      const { aspect } = useAspectStore.getState()
      const editor = (width / aspect + EDITOR_HEADER) / height
      editorPanel.current?.resize(Math.min(EDITOR_MAX, Math.max(EDITOR_MIN, editor * 100)))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(left)
    // The left side's width before a tall shape narrowed it, to go back to once the shape fits
    let narrowedFrom: number | null = null
    const unsubscribe = useAspectStore.subscribe((state, previous) => {
      if (state.aspect === previous.aspect || state.fixed) return
      // A taller shape than the left side can hold narrows the left side, so the editor isn't
      // letterboxed; the sidebar takes the rest. Otherwise only the editor/monitors split moves.
      const { width, height } = left.getBoundingClientRect()
      const windowWidth = left.parentElement?.parentElement?.getBoundingClientRect().width ?? 0
      const fits = ((EDITOR_MAX / 100) * height - EDITOR_HEADER) * state.aspect
      const panel = leftPanel.current
      if (panel && windowWidth > 0 && !monitorsPanel.current?.isCollapsed()) {
        const size = panel.getSize()
        const target = (fits / windowWidth) * 100
        if (width > fits) {
          narrowedFrom ??= size
          panel.resize(Math.max(LEFT_MIN, target))
        } else if (narrowedFrom !== null) {
          panel.resize(Math.min(narrowedFrom, target))
          if (target >= narrowedFrom) narrowedFrom = null
        }
      }
      fit()
    })
    return () => {
      observer.disconnect()
      unsubscribe()
    }
  }, [])

  return (
    <PanelGroup direction="horizontal" className="w-full h-full">
      <Panel ref={leftPanel} defaultSize={68} minSize={LEFT_MIN}>
        <div ref={leftRef} className="size-full">
          <PanelGroup direction="vertical">
            <Panel ref={editorPanel} defaultSize={64} minSize={EDITOR_MIN}>
              <Workspace />
            </Panel>

            <PanelResizeHandle className="h-px bg-stone-700 cursor-row-resize flex items-center justify-center" />

            <Panel ref={monitorsPanel} defaultSize={36} minSize={15} collapsible>
              <Monitors />
            </Panel>
          </PanelGroup>
        </div>
      </Panel>

      <PanelResizeHandle className="w-px bg-stone-700 cursor-col-resize flex items-center justify-center" />

      <Panel defaultSize={32} minSize={18} collapsible>
        {/* The docs cover the sidebar; the mixer, controls and devices stay mounted under them */}
        <div ref={sidebarRef} className="relative h-full flex flex-col">
          <div
            className={expanded ? 'flex-1 min-h-0' : 'shrink-0 min-h-0'}
            style={expanded ? undefined : { height: mixerHeight }}
          >
            <Mixer />
          </div>

          {/* While expanded, the panels under the mixer stay mounted but hidden */}
          <div
            className={`relative h-px shrink-0 bg-stone-700 before:absolute before:inset-x-0 before:-inset-y-1 ${expanded ? 'hidden' : ''} ${mixerCollapsed ? '' : 'cursor-row-resize'}`}
            onPointerDown={mixerCollapsed ? undefined : dragMixer}
            onDoubleClick={() => setMixerDragged(null)}
            title="Drag to resize the mixer; double-click to fit it again"
          />

          <div ref={belowRef} className={`flex-1 min-h-0 ${expanded ? 'hidden' : ''}`}>
            <PanelGroup ref={belowGroup} direction="vertical">
              <Panel
                defaultSize={clockSize}
                minSize={clockSize}
                maxSize={clockSize}
                collapsedSize={headerSize}
                collapsible
                {...folds('clock')}
              >
                <BeatClock />
              </Panel>

              <PanelResizeHandle
                disabled
                className="h-px bg-stone-700 flex items-center justify-center"
              />

              <Panel
                defaultSize={rest * 0.58}
                minSize={panelMin}
                collapsedSize={headerSize}
                collapsible
                {...folds('controls')}
              >
                <Controls />
              </Panel>

              <PanelResizeHandle className="h-px bg-stone-700 cursor-row-resize flex items-center justify-center" />

              <Panel
                defaultSize={rest * 0.42}
                minSize={panelMin}
                collapsedSize={headerSize}
                collapsible
                {...folds('palette')}
              >
                <Palette />
              </Panel>

              <PanelResizeHandle className="h-px bg-stone-700 cursor-row-resize flex items-center justify-center" />

              <Panel
                defaultSize={headerSize}
                minSize={devicesSize}
                maxSize={devicesSize}
                collapsedSize={headerSize}
                collapsible
                {...folds('devices')}
              >
                <Devices />
              </Panel>
            </PanelGroup>
          </div>
          {docsOpen && (
            <div className="absolute inset-0 z-20">
              <Docs />
            </div>
          )}
        </div>
      </Panel>
    </PanelGroup>
  )
}
