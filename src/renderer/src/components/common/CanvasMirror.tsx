import { useEffect, useRef } from 'react'
import { TILE_CLASS } from './MonitorTile'

/** Tiles are drawn 270 pixels tall, as wide as the source's shape makes them */
const HEIGHT = 270

type CanvasMirrorProps = {
  source: HTMLCanvasElement | null
  title?: string
  onClick?: () => void
  /** Sizing classes; a monitor tile by default */
  className?: string
}

/** Copies a source canvas into a small tile every frame. */
export default function CanvasMirror({
  source,
  title,
  onClick,
  className = TILE_CLASS
}: CanvasMirrorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !source) return
    let rafId = 0
    const loop = () => {
      const canvas = ctx.canvas
      const width = Math.round((HEIGHT * source.width) / Math.max(1, source.height))
      if (canvas.width !== width) canvas.width = width
      ctx.clearRect(0, 0, canvas.width, HEIGHT)
      ctx.drawImage(source, 0, 0, canvas.width, HEIGHT)
      rafId = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(rafId)
  }, [source])

  return (
    <canvas
      ref={canvasRef}
      width={480}
      height={HEIGHT}
      title={title}
      onClick={onClick}
      className={`${className} ${onClick ? 'cursor-pointer hover:outline hover:outline-highlight' : ''}`}
    />
  )
}
