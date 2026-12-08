import { useEffect, useRef, useState } from 'react'
import { ImperativePanelHandle, Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import Workspace from './Workspace'
import Controls from './Controls'
import Monitors from './Monitors'
import Mixer from './Mixer'
import Devices from './Devices'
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

// Left: the editor on top, monitors below. Right: a full-height sidebar with the mixer on top,
// then the beat clock, the focused layer's controls and the devices at the bottom. Controls gets
// enough height by default for the patch and Poiesis controls to fit without scrolling.
export default function Layout() {
  const leftRef = useRef<HTMLDivElement>(null)
  const leftPanel = useRef<ImperativePanelHandle>(null)
  const editorPanel = useRef<ImperativePanelHandle>(null)
  const monitorsPanel = useRef<ImperativePanelHandle>(null)
  const docsOpen = useDocsStore((state) => state.open)
  // The beat clock keeps the same height in pixels however tall the sidebar is, so its share of
  // the sidebar follows the sidebar's height
  const sidebarRef = useRef<HTMLDivElement>(null)
  const [sidebarHeight, setSidebarHeight] = useState(() => window.innerHeight)
  const clockSize = Math.min(20, (BEAT_CLOCK_HEIGHT / Math.max(1, sidebarHeight)) * 100)

  useEffect(() => {
    const sidebar = sidebarRef.current
    if (!sidebar) return
    const observer = new ResizeObserver(() => {
      const { height } = sidebar.getBoundingClientRect()
      if (height > 0) setSidebarHeight(height)
    })
    observer.observe(sidebar)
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
        <div ref={sidebarRef} className="relative h-full">
          <PanelGroup direction="vertical">
            <Panel defaultSize={50 - clockSize} minSize={25}>
              <Mixer />
            </Panel>

            <PanelResizeHandle className="h-px bg-stone-700 cursor-row-resize flex items-center justify-center" />

            <Panel defaultSize={clockSize} minSize={clockSize} maxSize={clockSize}>
              <BeatClock />
            </Panel>

            <PanelResizeHandle
              disabled
              className="h-px bg-stone-700 flex items-center justify-center"
            />

            <Panel defaultSize={38} collapsible>
              <Controls />
            </Panel>

            <PanelResizeHandle className="h-px bg-stone-700 cursor-row-resize flex items-center justify-center" />

            <Panel defaultSize={12} minSize={12} maxSize={12} collapsedSize={4} collapsible>
              <Devices />
            </Panel>
          </PanelGroup>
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
