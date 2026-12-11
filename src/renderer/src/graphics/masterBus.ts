import Hydra from 'hydra-synth'
import { useAspectStore } from '@renderer/stores/useAspectStore'
import { currentResolution, followAspect } from '@renderer/sources/hydra/resolution'
import { registerHydra } from '@renderer/sources/hydra/outputs'
import { evalPatch } from '@renderer/sources/hydra/process'
import { followBeatClock } from '@renderer/graphics/beatClock'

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

/** The bare program, as a picture the bus can fade from or to */
const BARE = 'src(s0)'

/** Eases a fade's progress (0 to 1) in and out */
const ease = (p: number) => p * p * (3 - 2 * p)

/** A fade from one picture to another, read by the running code through `__busFade()` */
type Fade = { from: string; to: string | null; start: number; seconds: number; generation: number }

class MasterBus {
  /** The program as the layers mix it, before the bus */
  readonly mix: HTMLCanvasElement = document.createElement('canvas')
  private hydra: BusHydra | null = null
  /** The chain the bus runs now, as Hydra code; null when clear */
  private code: string | null = null
  /**
   * What the bus shows once any fade is over: a Hydra expression for the picture (see `show`),
   * or null for the bare program
   */
  private picture: string | null = null
  private fade: Fade | null = null
  /** Counts runs, so a fade that ends after a newer run leaves it alone */
  private generation = 0
  /** The show coming in now, for `__busProgress`; null once it's in */
  private ramp: { generation: number; start: number; seconds: number } | null = null
  private listeners = new Set<() => void>()
  /** The layer canvases the running chain reads as s1–s3 */
  private chainInputs: (HTMLCanvasElement | null)[] = []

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
    followBeatClock(hydra)
    hydra.s[0].init({ src: this.mix, dynamic: true })
    this.hydra = hydra
    // The running code reads how far the current fade has got
    ;(window as unknown as { __busFade: () => number }).__busFade = () => this.fadeAmount()
    // A Poiesis line coming in reads its progress (0 to 1, not eased) by its show's token
    ;(window as unknown as { __busProgress: (token: number) => number }).__busProgress = (
      token: number
    ) => this.progressOf(token)
    return hydra
  }

  /** How far the current fade has got, eased, from 0 (the old picture) to 1 (the new one) */
  private fadeAmount(): number {
    const fade = this.fade
    if (!fade) return 1
    const p = Math.min(1, Math.max(0, (performance.now() - fade.start) / (fade.seconds * 1000)))
    return ease(p)
  }

  /** The token the next show() takes, for its picture to read its progress by (`__busProgress`) */
  get progressToken(): number {
    return this.generation + 1
  }

  /**
   * How far the show with this token has come in, 0 to 1 (not eased): 1 once it's in, or for
   * any other show's token
   */
  private progressOf(token: number): number {
    const ramp = this.ramp
    if (!ramp || ramp.generation !== token) return 1
    if (ramp.seconds <= 0) return 1
    return Math.min(1, Math.max(0, (performance.now() - ramp.start) / (ramp.seconds * 1000)))
  }

  /** Whether a chain is running, so the program goes through the bus */
  get active(): boolean {
    return this.code !== null
  }

  /** What the bus runs now, or null when clear */
  get current(): string | null {
    return this.code
  }

  /** The layer canvases the running chain reads as s1–s3 (for the editor's lens, lens.ts) */
  get inputs(): (HTMLCanvasElement | null)[] {
    return this.chainInputs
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
    this.chainInputs = inputs
    // Whatever runs now is what shows; show() records its picture and fade after this
    this.picture = null
    this.fade = null
    this.emit()
  }

  /** Back to the bare program, at once */
  clear(): void {
    this.generation++
    this.fade = null
    this.ramp = null
    this.picture = null
    this.code = null
    this.emit()
  }

  /**
   * Fades the bus to `picture` over `seconds`: a Hydra expression for a chain reading the
   * program as `src(s0)` (it can be an expression that declares things first, like
   * `(() => { const k = …; return src(s0).kaleid(k) })()`), or null for the bare program. The
   * old picture and the new one run side by side, blended by an eased amount, and once the fade
   * is over the new one runs alone. A new fade while one is going starts from the picture as it
   * is at that moment. `inputs` are as for `run`. Throws, and keeps what it had, if the new
   * picture fails to run.
   *
   * The picture can read its progress, 0 to 1 over `seconds`, as `__busProgress(token)` with
   * `progressToken`'s token from just before. With `blend` false it comes in by that alone: it
   * runs at once, with no blend from the old picture.
   */
  async show(
    picture: string | null,
    inputs: (HTMLCanvasElement | null)[] = [],
    seconds = 0,
    blend = true
  ): Promise<void> {
    const generation = ++this.generation
    // Where the picture is now, frozen mid-fade
    const now = this.fade
      ? `(${this.fade.from}).blend(${this.fade.to ?? BARE}, ${this.fadeAmount()})`
      : (this.picture ?? (this.code ? null : BARE))
    this.ramp = seconds > 0 ? { generation, start: performance.now(), seconds } : null
    if (seconds <= 0 || now === null || now === (picture ?? BARE)) {
      await this.showAtOnce(picture, inputs)
      return
    }
    if (!blend && picture !== null) {
      // Its progress brings it in: run it now, and once the time is up run it again at 1
      await this.run(`${picture}.out(o0)`, inputs)
      this.picture = picture
      this.fade = { from: picture, to: picture, start: performance.now(), seconds, generation }
      return
    }
    const code = `(${now}).blend(${picture ?? BARE}, () => __busFade()).out(o0)`
    try {
      await this.run(code, inputs)
    } catch {
      // The old picture may not run any more (the config changed): no fade then
      await this.showAtOnce(picture, inputs)
      return
    }
    this.picture = picture
    this.fade = { from: now, to: picture, start: performance.now(), seconds, generation }
  }

  private async showAtOnce(picture: string | null, inputs: (HTMLCanvasElement | null)[]) {
    if (picture === null) {
      this.clear()
      return
    }
    await this.run(`${picture}.out(o0)`, inputs)
    this.fade = null
    this.picture = picture
  }

  /** Once a fade is over, the new picture runs alone */
  private settle(): void {
    const fade = this.fade
    if (!fade || this.fadeAmount() < 1) return
    this.fade = null
    // In: its progress reads 1 from now on, also where the code read it once, outside a function
    if (this.ramp?.generation === fade.generation) this.ramp = null
    if (fade.to === null) {
      this.clear()
      return
    }
    void evalPatch(this.hydra!.synth, `${fade.to}.out(o0)`)
      .then(() => {
        if (this.generation === fade.generation) this.code = `${fade.to}.out(o0)`
      })
      .catch((e) => console.warn('Master bus could not settle its fade:', e))
  }

  /** Called by the compositor once a frame, after it has drawn the mix */
  tick(dt: number): void {
    if (!this.code || !this.hydra) return
    this.settle()
    if (!this.code) return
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
