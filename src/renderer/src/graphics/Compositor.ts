/**
 * CompositorSource represents a canvas that can be blended into the compositor output
 */

import { BlendMode } from '@renderer/stores/useGraphicsStore'
import type { MasterBus } from './masterBus'
import type { PaletteMap } from './paletteMap'
import { currentResolution } from '@renderer/sources/hydra/resolution'

// TODO Should compositor handle the editors? Needs to at least handle virtual camera inputs for 3rd party programs (touch designer, etc.) until syphon integration is built
export interface CompositorSource {
  id: string
  canvas: HTMLCanvasElement | OffscreenCanvas
  alpha: number // 0-1 opacity
  zIndex: number // Layer order (lower = behind)
  blendMode: BlendMode
  enabled: boolean
}

export interface CompositorOutput {
  id: string
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  window: Window
  animationFrameId: number | null
}

/**
 * Compositor blends multiple canvas sources into a single output canvas.
 * Uses the target window's requestAnimationFrame for proper timing when
 * rendering to a child window.
 */
export class Compositor {
  private sources: Map<string, CompositorSource> = new Map()
  private outputs: Map<string, CompositorOutput> = new Map()
  private runningTracker: Map<string, boolean> = new Map()
  // The master bus the program goes through, when this is the live compositor (see masterBus.ts)
  private bus: MasterBus | null = null
  // The palette, the very last step (see palette.ts); the live and preview compositors share it
  private palette: PaletteMap | null = null
  // The mix, when the palette needs it in a canvas of its own (no bus running)
  private mix: HTMLCanvasElement | null = null
  // This compositor's picture through the palette
  private mapped: HTMLCanvasElement | null = null
  private frame: CanvasImageSource | null = null
  private frameAt = 0

  /** Sends this compositor's outputs through the master bus while it runs a chain */
  setBus(bus: MasterBus | null): void {
    this.bus = bus
  }

  /** Sends this compositor's outputs through the palette while it's on */
  setPalette(palette: PaletteMap | null): void {
    this.palette = palette
  }

  /**
   * Add a canvas source to the compositor
   */
  addSource(source: CompositorSource): void {
    this.sources.set(source.id, source)
  }

  /**
   * Remove a source by ID
   */
  removeSource(id: string): void {
    this.sources.delete(id)
  }

  /**
   * Update properties of an existing source
   */
  updateSource(id: string, updates: Partial<Omit<CompositorSource, 'id'>>): void {
    const source = this.sources.get(id)
    if (source) {
      this.sources.set(id, { ...source, ...updates })
    }
  }

  addOutput(output: Omit<CompositorOutput, 'ctx' | 'animationFrameId'>): void {
    const { id, canvas } = output
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Unable to get rendering context for provided output')
    // A new canvas for an id already here (the performance window reopened): stop the old one's
    // loop, or startRenderLoop would see it running and never draw the new canvas
    if (this.outputs.has(id)) this.stopRenderLoop(id)
    this.outputs.set(id, { ...output, ctx, animationFrameId: null })
  }

  removeOutput(id: string): void {
    if (this.outputs.has(id)) this.stopRenderLoop(id)
    this.outputs.delete(id)
  }

  /**
   * Render a single frame of one output - composites all enabled sources.
   * Each output's loop renders only that output, so several outputs (performance
   * window, program monitor) can run at once without drawing each other twice.
   */
  private render({ canvas, ctx }: CompositorOutput): void {
    if (this.bus?.active || this.palette?.active) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      try {
        ctx.drawImage(this.programFrame(), 0, 0, canvas.width, canvas.height)
      } catch (e) {
        console.warn('Compositor: Failed to draw the program:', e)
      }
      return
    }
    this.mixInto(ctx, canvas.width, canvas.height)
  }

  /**
   * The program's picture for this frame: the mix, through the master bus while it runs, then
   * through the palette while it's on. The outputs run on their own windows' frames, so the
   * first to ask in a frame mixes the program and ticks the bus, and the rest reuse it.
   */
  private programFrame(): CanvasImageSource {
    const now = performance.now()
    const dt = now - this.frameAt
    if (dt < 4 && this.frame) return this.frame
    this.frameAt = now
    let frame: HTMLCanvasElement
    if (this.bus?.active) {
      const { mix } = this.bus
      const ctx = mix.getContext('2d')
      if (ctx) this.mixInto(ctx, mix.width, mix.height)
      this.bus.tick(Math.min(dt, 100))
      frame = this.bus.canvas
    } else {
      frame = this.mix ??= document.createElement('canvas')
      const { width, height } = currentResolution()
      if (frame.width !== width || frame.height !== height) {
        frame.width = width
        frame.height = height
      }
      const ctx = frame.getContext('2d')
      if (ctx) this.mixInto(ctx, width, height)
    }
    if (this.palette?.active) {
      const mapped = (this.mapped ??= document.createElement('canvas'))
      if (this.palette.apply(frame, mapped)) frame = mapped
    }
    this.frame = frame
    return frame
  }

  /** Composites all enabled sources onto a canvas */
  private mixInto(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // Sort sources by z-index (lower = drawn first = behind)
    const sortedSources = Array.from(this.sources.values())
      .filter((s) => s.enabled && s.alpha > 0)
      .sort((a, b) => a.zIndex - b.zIndex)

    ctx.clearRect(0, 0, width, height)
    for (const source of sortedSources) {
      ctx.save()
      ctx.globalAlpha = source.alpha
      ctx.globalCompositeOperation = source.blendMode as GlobalCompositeOperation // Casting because typeof source.blendMode is Omit<GlobalCompositeOperation, 'copy'>
      try {
        // Draw the source canvas scaled to fill the output
        ctx.drawImage(source.canvas, 0, 0, width, height)
      } catch (e) {
        // Canvas might not be ready or could be tainted
        console.warn(`Compositor: Failed to draw source ${source.id}:`, e)
      }
      ctx.restore()
    }
  }

  /**
   * Start the render loop using the target window's RAF
   */
  startRenderLoop(outputId: string): void {
    const output = this.outputs.get(outputId)
    if (output === undefined) throw new Error('No output found with id ' + outputId)

    if (this.runningTracker.get(outputId)) return
    this.runningTracker.set(outputId, true)

    const loop = (): void => {
      if (!this.runningTracker.get(outputId) || !output?.window) return

      this.render(output)

      // Use target window's RAF for proper timing
      output.animationFrameId = output.window.requestAnimationFrame(loop)
    }

    loop()
  }

  /**
   * Stop the render loop
   */
  stopRenderLoop(outputId: string): void {
    const output = this.outputs.get(outputId)
    if (output === undefined) throw new Error('No output found with id ' + outputId)
    this.runningTracker.set(outputId, false)
    if (output.animationFrameId !== null) {
      output.window?.cancelAnimationFrame(output.animationFrameId)
      output.animationFrameId = null
    }
  }

  /**
   * Get all current sources
   */
  getSources(): CompositorSource[] {
    return Array.from(this.sources.values())
  }

  /**
   * Get a specific source by ID
   */
  getSource(id: string): CompositorSource | undefined {
    return this.sources.get(id)
  }

  /**
   * Get all current outputs
   */
  getOutputs(): CompositorOutput[] {
    return Array.from(this.outputs.values())
  }

  /**
   * Get a specific output by ID
   */
  getOutput(id: string): CompositorOutput | undefined {
    return this.outputs.get(id)
  }

  /**
   * Clean up and stop rendering
   */
  destroy(): void {
    this.outputs.entries().forEach(([outputId]) => {
      this.stopRenderLoop(outputId)
    })
    this.outputs.clear()
    this.sources.clear()
  }
}
