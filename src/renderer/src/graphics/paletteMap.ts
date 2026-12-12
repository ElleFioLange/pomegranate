import { useMixerPresetsStore } from '@renderer/stores/useMixerPresetsStore'
import { LUT_SIZE, paletteLut, usePaletteStore } from './palette'

/**
 * Draws the program through the palette (palette.ts): one small WebGL pass that reads each
 * pixel's brightness and looks it up in the palette's table. One instance, `paletteMap`, shared
 * by the live and the preview compositor; each passes its own canvas to draw the result into, so
 * one compositor's frame never overwrites the other's.
 *
 * Changing the palette (a preset, reverse, adding or taking out a stop, keeping black) and turning it on or
 * off fade over the mixer's fade time; picking a colour, dragging a stop or a midpoint and the
 * amount slider change at once.
 */

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

// The picture is uploaded premultiplied, so a see-through part reads as it shows, over black
const FRAGMENT = `
precision mediump float;
uniform sampler2D u_src;
uniform sampler2D u_lut;
uniform float u_amount;
varying vec2 v_uv;
void main() {
  vec3 color = texture2D(u_src, v_uv).rgb;
  float light = clamp(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float at = light * ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(6)} + ${(0.5 / LUT_SIZE).toFixed(6)};
  vec3 mapped = texture2D(u_lut, vec2(at, 0.5)).rgb;
  gl_FragColor = vec4(mix(color, mapped, u_amount), 1.0);
}`

const ease = (p: number) => p * p * (3 - 2 * p)

type Gl = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  src: WebGLTexture
  lut: WebGLTexture
  amount: WebGLUniformLocation
}

/** A change easing in over `seconds` from `start` (performance.now()) */
type Ramp = { start: number; seconds: number }

const progress = (ramp: Ramp | null): number => {
  if (!ramp || ramp.seconds <= 0) return 1
  return ease(Math.min(1, Math.max(0, (performance.now() - ramp.start) / (ramp.seconds * 1000))))
}

class PaletteMap {
  private gl: Gl | null = null
  /** The table shown before the current change, and the one it's going to */
  private fromLut: Float32Array
  private toLut: Float32Array
  private lutRamp: Ramp | null = null
  /** 0 to 1: how far the palette is on, fading as it's turned on or off */
  private fromLevel: number
  private toLevel: number
  private levelRamp: Ramp | null = null
  private lutBytes = new Uint8Array(LUT_SIZE * 4)
  /** The table last uploaded, so a still palette isn't uploaded every frame */
  private uploaded: Float32Array | null = null

  constructor() {
    const { gradient, keepBlack, enabled } = usePaletteStore.getState()
    this.toLut = this.fromLut = paletteLut(gradient, keepBlack)
    this.toLevel = this.fromLevel = enabled ? 1 : 0
    usePaletteStore.subscribe((state, previous) => {
      const seconds = useMixerPresetsStore.getState().fadeSeconds
      if (state.gradient !== previous.gradient || state.keepBlack !== previous.keepBlack) {
        const next = paletteLut(state.gradient, state.keepBlack)
        const instant = state.instant && state.gradient !== previous.gradient
        this.fromLut = instant ? next : this.shownLut()
        this.toLut = next
        this.lutRamp = instant ? null : { start: performance.now(), seconds }
      }
      if (state.enabled !== previous.enabled) {
        this.fromLevel = this.level()
        this.toLevel = state.enabled ? 1 : 0
        this.levelRamp = { start: performance.now(), seconds }
      }
    })
  }

  private level(): number {
    return this.fromLevel + (this.toLevel - this.fromLevel) * progress(this.levelRamp)
  }

  /** The table as it shows now, partway through a change */
  private shownLut(): Float32Array {
    const t = progress(this.lutRamp)
    if (t >= 1) return this.toLut
    return this.fromLut.map((from, i) => from + (this.toLut[i] - from) * t)
  }

  /** Whether the program goes through the palette now (on, or still fading out) */
  get active(): boolean {
    return this.level() > 0
  }

  private ensureGl(): Gl | null {
    if (this.gl && !this.gl.gl.isContextLost()) return this.gl
    this.gl = null
    this.uploaded = null
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
    if (!gl) return null
    const shader = (type: number, source: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(`Palette shader: ${gl.getShaderInfoLog(s)}`)
      return s
    }
    const program = gl.createProgram()!
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    gl.useProgram(program)

    const quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const pos = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)

    const texture = (unit: number, filter: number) => {
      const t = gl.createTexture()!
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      return t
    }
    const src = texture(0, gl.LINEAR)
    const lut = texture(1, gl.LINEAR)
    gl.uniform1i(gl.getUniformLocation(program, 'u_src'), 0)
    gl.uniform1i(gl.getUniformLocation(program, 'u_lut'), 1)
    this.gl = { canvas, gl, src, lut, amount: gl.getUniformLocation(program, 'u_amount')! }
    return this.gl
  }

  private uploadLut({ gl, lut }: Gl): void {
    const table = this.shownLut()
    if (table === this.uploaded) return
    for (let i = 0; i < LUT_SIZE; i++) {
      for (let c = 0; c < 3; c++) this.lutBytes[i * 4 + c] = Math.round(table[i * 3 + c] * 255)
      this.lutBytes[i * 4 + 3] = 255
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, lut)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      LUT_SIZE,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.lutBytes
    )
    this.uploaded = table
  }

  /**
   * Draws `source` through the palette into `into` (sized to match). Returns false if it
   * couldn't, and the caller draws the source as it is.
   */
  apply(source: HTMLCanvasElement, into: HTMLCanvasElement): boolean {
    const ctx = into.getContext('2d')
    const found = this.ensureGl()
    if (!found || !ctx) return false
    const { canvas, gl, src, amount } = found
    const { width, height } = source
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    if (into.width !== width || into.height !== height) {
      into.width = width
      into.height = height
    }
    try {
      gl.viewport(0, 0, width, height)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, src)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      this.uploadLut(found)
      gl.uniform1f(amount, usePaletteStore.getState().amount * this.level())
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(canvas, 0, 0)
      return true
    } catch (e) {
      console.warn('Palette: failed to draw:', e)
      return false
    }
  }
}

export const paletteMap = new PaletteMap()
export type { PaletteMap }
