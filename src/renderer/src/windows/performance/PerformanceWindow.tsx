import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePerformanceStore } from '../../stores/usePerformanceStore'
// import HydraPlugin from '@renderer/sources/hydra'
// import PoiesisRenderer from '../../surfaces/poiesis/ui/Renderer'
import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'
import EditorOverlays from '@renderer/components/EditorOverlays'
import { useAspectStore } from '@renderer/stores/useAspectStore'

/**
 * PerformanceWindow renders a full-screen compositor canvas into a child window.
 * Uses React Portal to render into the child window's document body.
 * The child window runs in the same renderer process, sharing all stores.
 */
export function PerformanceWindow() {
  const { isOpen, closeWindow, setWindowRef } = usePerformanceStore()
  const { editors, editorsOrder, addOutput, removeOutput, startRenderLoop } = useGraphicsStore()
  const [childWindow, setChildWindow] = useState<Window | null>(null)
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // A shape picked in View > Aspect Ratio letterboxes the picture into the window
  const fixed = useAspectStore((state) => state.fixed)

  // Open window when isOpen becomes true
  useEffect(() => {
    if (!isOpen) {
      // Clean up if window was open
      if (childWindow && !childWindow.closed) {
        childWindow.close()
      }
      setChildWindow(null)
      setContainer(null)
      return
    }

    // Open the performance window
    const win = window.open('', 'performance', 'width=1920,height=1080')
    if (!win) {
      console.error('Failed to open performance window')
      closeWindow()
      return
    }

    // Set up minimal document styling
    win.document.title = 'Performance'
    win.document.body.style.margin = '0'
    win.document.body.style.padding = '0'
    win.document.body.style.overflow = 'hidden'
    win.document.body.style.backgroundColor = '#000'
    win.document.body.style.width = '100vw'
    win.document.body.style.height = '100vh'
    win.document.body.style.cursor = 'none'

    // Copy stylesheets from parent window to child window
    Array.from(document.styleSheets).forEach((stylesheet) => {
      try {
        if (stylesheet.href) {
          // External stylesheet - create link element
          const link = win.document.createElement('link')
          link.rel = 'stylesheet'
          link.href = stylesheet.href
          win.document.head.appendChild(link)
        } else if (stylesheet.cssRules) {
          // Inline stylesheet - copy rules
          const style = win.document.createElement('style')
          Array.from(stylesheet.cssRules).forEach((rule) => {
            style.appendChild(win.document.createTextNode(rule.cssText))
          })
          win.document.head.appendChild(style)
        }
      } catch (e) {
        console.warn('Could not copy stylesheet:', e)
      }
    })

    setChildWindow(win)
    setWindowRef(win)
    setContainer(win.document.body)

    // Handle window close by user
    const handleBeforeUnload = (): void => {
      closeWindow()
    }
    win.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      win.removeEventListener('beforeunload', handleBeforeUnload)
      if (!win.closed) {
        win.close()
      }
      setWindowRef(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, closeWindow, setWindowRef])

  // Initialize compositor when canvas is ready
  useEffect(() => {
    if (!childWindow || !container) return

    const outputId = 'performance'

    let observer: ResizeObserver | null = null
    let added = false
    // Wait for next frame to ensure canvas is mounted
    const timeoutId = setTimeout(() => {
      const canvas = container.querySelector('canvas') as HTMLCanvasElement | null
      if (!canvas) {
        console.error('Canvas not found in performance window')
        return
      }

      // The canvas draws at the size of its screen: the whole window, or the letterboxed shape
      const fitCanvas = (): void => {
        const screen = canvas.parentElement ?? canvas
        canvas.width = Math.max(1, Math.round(screen.clientWidth))
        canvas.height = Math.max(1, Math.round(screen.clientHeight))
      }
      fitCanvas()

      addOutput({ id: outputId, canvas, window })
      added = true
      startRenderLoop(outputId)

      observer = new (childWindow as unknown as typeof globalThis).ResizeObserver(fitCanvas)
      observer.observe(canvas.parentElement ?? canvas)
    }, 0)

    // Closed: stop drawing its canvas, so reopening starts a fresh loop on the new one
    return () => {
      clearTimeout(timeoutId)
      observer?.disconnect()
      if (added) removeOutput(outputId)
    }
  }, [addOutput, removeOutput, childWindow, container, startRenderLoop])

  // Don't render if not open or container not ready
  if (!isOpen || !container) return null

  // Render canvas into child window via portal
  return createPortal(
    <div className="w-screen h-screen flex items-center justify-center bg-black overflow-hidden">
      {/* The screen: the picture and the code over it. Recording crops to it (data-screen). */}
      <div
        data-screen
        className="relative shrink-0"
        style={
          fixed
            ? {
                width: `min(100vw, calc(100vh * ${fixed.width / fixed.height}))`,
                aspectRatio: `${fixed.width} / ${fixed.height}`
              }
            : { width: '100%', height: '100%' }
        }
      >
        <canvas className="size-full block absolute" ref={canvasRef} />
        <EditorOverlays editors={editors} editorsOrder={editorsOrder} environment="performance" />
      </div>
    </div>,
    container
  )
}
