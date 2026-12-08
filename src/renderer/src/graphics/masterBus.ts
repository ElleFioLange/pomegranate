import Hydra from 'hydra-synth'
import { useAspectStore } from '@renderer/stores/useAspectStore'
import { currentResolution, followAspect } from '@renderer/sources/hydra/resolution'
import { registerHydra } from '@renderer/sources/hydra/outputs'
import { evalPatch } from '@renderer/sources/hydra/process'

/**
 * The master bus: one Hydra chain the program passes through on its way out, set by Poiesis.
 * The compositor mixes the layers into `mix`, the bus's Hydra reads that as s0 and runs the
 * chain, and the program's outputs (performance window, program monitor, full preview, the
 * background behind Poiesis) show the bus's canvas. Layers, monitors and the Cmd+Enter preview
 * never go through it, and text and code overlays are drawn on top, so only the program's
 * graphics change.
 *
 * While the bus is clear the compositor draws the layers straight to each output, as it always
 * has, and the bus's Hydra isn't made until the first chain runs.
 */

type BusHydra = Hydra & {
  synth: Parameters<typeof evalPatch>[0] & Record<string, unknown>
  s: {
    init: (opts: { src: HTMLCanvasElement; dynamic: boolean }) => void
    clear: () => void
  }[]
  canvas: HTMLCanvasElement
  tick: (dt: number) => void
}

class MasterBus {
  /** The program as the layers mix it, before the bus */
  readonly mix: HTMLCanvasElement = document.createElement('canvas')
  private hydra: BusHydra | null = null
  /** The chain the bus runs now, as Hydra code; null when clear */
  private code: string | null = null
  private listeners = new Set<() => void>()

  constructor() {
    this.fitMix()
    useAspectStore.subscribe((state, previous) => {
      if (state.aspect !== previous.aspect) this.fitMix()
    })
  }

  private fitMix(): void {
    const { width, height } = currentResolution()
    this.mix.width = width
    this.mix.height = height
  }

  private ensureHydra(): BusHydra {
    if (this.hydra) return this.hydra
    const canvas = document.createElement('canvas')
    const { width, height } = currentResolution()
    canvas.width = width
    canvas.height = height
    // So the compositor can read it back
    canvas.getContext('webgl', { preserveDrawingBuffer: true })
    // Hydra's audio detection adds its meter next to the canvas
    document.createElement('div').appendChild(canvas)
    const hydra = new Hydra({
      canvas,
      makeGlobal: false,
      detectAudio: true,
      precision: 'highp',
      // Ticked by the compositor, right after it mixes the program
      autoLoop: false
    }) as unknown as BusHydra
    followAspect(hydra)
    registerHydra(hydra)
    hydra.s[0].init({ src: this.mix, dynamic: true })
    this.hydra = hydra
    return hydra
  }

  /** Whether a chain is running, so the program goes through the bus */
  get active(): boolean {
    return this.code !== null
  }

  /** What the bus runs now, or null when clear */
  get current(): string | null {
    return this.code
  }

  /** The bus's output, to draw in place of the mix */
  get canvas(): HTMLCanvasElement {
    return this.hydra?.canvas ?? this.mix
  }

  /**
   * Runs a Hydra statement on the bus, reading the program as `src(s0)`, for example
   * `src(s0).kaleid(4).out(o0)`. `inputs` are other canvases to read as s1, s2 and s3 (open
   * layers; null for one that has no canvas yet). Throws, and keeps the chain it had, if the code
   * fails.
   */
  async run(code: string, inputs: (HTMLCanvasElement | null)[] = []): Promise<void> {
    const hydra = this.ensureHydra()
    await evalPatch(hydra.synth, code)
    // After the code is in, so a failing line leaves the running chain's inputs alone
    for (let i = 1; i < 4; i++) {
      const input = inputs[i - 1]
      if (input) hydra.s[i].init({ src: input, dynamic: true })
    }
    this.code = code
    this.emit()
  }

  /** Back to the bare program */
  clear(): void {
    this.code = null
    this.emit()
  }

  /** Called by the compositor once a frame, after it has drawn the mix */
  tick(dt: number): void {
    if (!this.code || !this.hydra) return
    try {
      this.hydra.tick(dt)
    } catch (e) {
      console.warn('Master bus tick failed:', e)
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener())
  }
}

export const masterBus = new MasterBus()
export type { MasterBus }
