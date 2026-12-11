import Hydra from 'hydra-synth'
import { create } from 'zustand'
import { masterBus } from './masterBus'
import { paletteMap } from './paletteMap'
import { followAspect } from '@renderer/sources/hydra/resolution'
import { registerHydra } from '@renderer/sources/hydra/outputs'
import { evalPatch } from '@renderer/sources/hydra/process'
import { followBeatClock } from './beatClock'

/**
 * The lens (Cmd+Shift+I): shows a patch as the program would show it. While it's on, the
 * graphics behind the patch editor (the layer, or its Cmd+Enter preview) and the file browser's
 * hover previews go through the master bus's chain (Poiesis) and then the palette, the way the
 * whole mix does on its way out. Only how those are drawn changes: the layers, the mix and the
 * program are left alone.
 *
 * The bus's chain runs again in a hidden Hydra of the lens's own (`autoLoop: false`, made the
 * first time it's needed), reading the patch as s0 and the bus's layer inputs as s1–s3. Whenever
 * the bus's code changes (a line comes in, a fade settles) the lens runs the new code.
 */

export const useLensStore = create<{ on: boolean; toggle: () => void }>((set) => ({
  on: false,
  toggle: () => set((state) => ({ on: !state.on }))
}))

type LensHydra = Hydra & {
  synth: Parameters<typeof evalPatch>[0] & Record<string, unknown>
  s: { init: (opts: { src: HTMLCanvasElement; dynamic: boolean }) => void }[]
  canvas: HTMLCanvasElement
  tick: (dt: number) => void
}

class Lens {
  private hydra: LensHydra | null = null
  /** What the lens's Hydra reads as s0: the patch, copied in for each draw */
  private input = document.createElement('canvas')
  /** The picture through the palette */
  private mapped = document.createElement('canvas')
  /** The bus code the lens's Hydra runs, and whether it ran */
  private code: string | null = null
  private failed = false
  private tickedAt = performance.now()

  private ensureHydra(): LensHydra {
    if (this.hydra) return this.hydra
    const canvas = document.createElement('canvas')
    canvas.getContext('webgl', { preserveDrawingBuffer: true })
    document.createElement('div').appendChild(canvas)
    const hydra = new Hydra({
      canvas,
      makeGlobal: false,
      detectAudio: true,
      precision: 'highp',
      autoLoop: false
    }) as unknown as LensHydra
    followAspect(hydra)
    registerHydra(hydra)
    followBeatClock(hydra)
    hydra.s[0].init({ src: this.input, dynamic: true })
    this.hydra = hydra
    return hydra
  }

  /** Runs the bus's current code in the lens's Hydra if it isn't already */
  private sync(hydra: LensHydra, code: string): void {
    if (code === this.code) return
    this.code = code
    this.failed = false
    masterBus.inputs.forEach((input, i) => {
      if (input) hydra.s[i + 1]?.init({ src: input, dynamic: true })
    })
    evalPatch(hydra.synth, code).catch((e) => {
      if (this.code !== code) return
      this.failed = true
      console.warn('Lens: the Poiesis chain did not run on the patch:', e)
    })
  }

  /**
   * Draws `source` into `into` (scaled to fill it) through the Poiesis chain and the palette,
   * whichever are on. With neither, it's drawn as it is.
   */
  draw(source: HTMLCanvasElement, into: HTMLCanvasElement): void {
    const ctx = into.getContext('2d')
    if (!ctx || source.width === 0 || source.height === 0) return
    let frame: HTMLCanvasElement = source

    const code = masterBus.current
    if (code) {
      const hydra = this.ensureHydra()
      this.sync(hydra, code)
      if (!this.failed) {
        if (this.input.width !== source.width || this.input.height !== source.height) {
          this.input.width = source.width
          this.input.height = source.height
        }
        const inputCtx = this.input.getContext('2d')
        inputCtx?.clearRect(0, 0, source.width, source.height)
        inputCtx?.drawImage(source, 0, 0)
        const now = performance.now()
        try {
          hydra.tick(Math.min(now - this.tickedAt, 100))
          frame = hydra.canvas
        } catch (e) {
          console.warn('Lens: tick failed:', e)
        }
        this.tickedAt = now
      }
    }

    if (paletteMap.active && paletteMap.apply(frame, this.mapped)) frame = this.mapped

    ctx.clearRect(0, 0, into.width, into.height)
    ctx.drawImage(frame, 0, 0, into.width, into.height)
  }
}

export const lens = new Lens()
