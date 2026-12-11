import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useEffect, useRef } from 'react'
import { ActiveSource, RendererProps } from '@renderer/sources/types'
import { HydraState } from '../store'
import { usePatchPreviewStore } from '../patchPreview'
import { lens, useLensStore } from '@renderer/graphics/lens'

/**
 * The graphics behind the editor: the layer's live output, or, while this layer is being
 * previewed (Cmd+Enter), the hidden preview instance. The live output then shows in the
 * corner picture-in-picture instead. With the lens on (Cmd+Shift+I) it's drawn through the
 * Poiesis chain and the palette, as the program would show it (graphics/lens.ts).
 */
export default function Renderer({ instanceId, ...props }: RendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  const { canvas: layerCanvas } = instance.useStore()
  const previewCanvas = usePatchPreviewStore((state) =>
    state.instanceId === instanceId ? state.canvas : null
  )
  const sourceCanvas = previewCanvas ?? layerCanvas
  const lensOn = useLensStore((state) => state.on)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !sourceCanvas) return
    const ctx = canvas.getContext('2d')

    let rafId = 0
    const animate = () => {
      // Hydra's size follows the performance window's shape (see resolution.ts)
      if (canvas.width !== sourceCanvas.width) canvas.width = sourceCanvas.width
      if (canvas.height !== sourceCanvas.height) canvas.height = sourceCanvas.height
      if (lensOn) lens.draw(sourceCanvas, canvas)
      else {
        ctx?.clearRect(0, 0, canvas.width, canvas.height)
        ctx?.drawImage(sourceCanvas, 0, 0)
      }
      rafId = requestAnimationFrame(animate)
    }
    animate()
    return () => cancelAnimationFrame(rafId)
  }, [sourceCanvas, lensOn])

  return <canvas ref={canvasRef} className="size-full" {...props} />
}
