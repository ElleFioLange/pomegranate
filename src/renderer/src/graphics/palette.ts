import { create } from 'zustand'

/**
 * The palette: the last step of the program, after the layers mix and the master bus. The
 * picture's brightness picks a colour along a gradient through `colors` (darkest first), so any
 * visuals come out in those colours: a gradient map. `amount` mixes it with the picture as it
 * was. Drawn by `paletteMap.ts` on the live and preview compositors; saved in sessions.
 */

export type Palette = { name: string; colors: string[] }

/** At most this many colours in a palette */
export const MAX_COLORS = 8

export const PALETTES: Palette[] = [
  { name: 'pomegranate', colors: ['#12000a', '#5e0a24', '#b5163e', '#f06a5a', '#ffe3d1'] },
  { name: 'noir', colors: ['#000000', '#ffffff'] },
  { name: 'ember', colors: ['#000000', '#5c0a0a', '#d1361b', '#f6a623', '#fff3c4'] },
  { name: 'magma', colors: ['#000004', '#3b0f70', '#8c2981', '#de4968', '#fe9f6d', '#fcfdbf'] },
  { name: 'ocean', colors: ['#020b1a', '#0b3c5d', '#1d7a8c', '#7fd1c7', '#f1fff9'] },
  { name: 'synth', colors: ['#0d0221', '#261447', '#ff3864', '#2de2e6', '#f6f740'] },
  { name: 'moss', colors: ['#0b1408', '#2e4a1e', '#6b8f3a', '#c9d77e', '#f4f1de'] },
  { name: 'riso', colors: ['#1d3fbb', '#ff48b0', '#ffe800', '#f5f0e6'] },
  { name: 'duotone', colors: ['#1b0f3b', '#ffb347'] },
  { name: 'acid', colors: ['#000000', '#00ff9c', '#000000', '#ff00e1', '#ffffff'] }
]

export const DEFAULT_PALETTE = PALETTES[0]

type PaletteState = {
  /** Whether the program is mapped into the palette */
  enabled: boolean
  /** The gradient, darkest first: hex colours, 1 to MAX_COLORS */
  colors: string[]
  /** How much of the mapped picture shows, 0 (none) to 1 */
  amount: number
  /**
   * Whether the last change to the colours lands at once (a colour being picked, which changes
   * many times a second) rather than fading over the mixer's fade time
   */
  instant: boolean
  setEnabled: (enabled: boolean) => void
  setColors: (colors: string[]) => void
  setColor: (index: number, color: string) => void
  addColor: () => void
  removeColor: (index: number) => void
  /** The colours the other way round, so dark parts take the light end */
  reverse: () => void
  setAmount: (amount: number) => void
}

const HEX = /^#[0-9a-f]{6}$/i

/** Keeps only proper colours, 1 to MAX_COLORS of them (the default palette if none are) */
export function cleanColors(colors: unknown): string[] {
  const kept = (Array.isArray(colors) ? colors : [])
    .filter((color): color is string => typeof color === 'string' && HEX.test(color))
    .map((color) => color.toLowerCase())
    .slice(0, MAX_COLORS)
  return kept.length > 0 ? kept : [...DEFAULT_PALETTE.colors]
}

export const usePaletteStore = create<PaletteState>((set, get) => ({
  enabled: false,
  colors: [...DEFAULT_PALETTE.colors],
  amount: 1,
  instant: false,
  setEnabled: (enabled) => set({ enabled }),
  setColors: (colors) => set({ colors: cleanColors(colors), instant: false }),
  setColor: (index, color) => {
    if (!HEX.test(color)) return
    set({
      colors: get().colors.map((old, i) => (i === index ? color.toLowerCase() : old)),
      instant: true
    })
  },
  addColor: () => {
    const { colors } = get()
    if (colors.length >= MAX_COLORS) return
    // A new colour between the last two, so the gradient doesn't jump
    const last = colors[colors.length - 1]
    const before = colors[colors.length - 2] ?? '#000000'
    set({ colors: [...colors.slice(0, -1), mixHex(before, last, 0.5), last], instant: false })
  },
  removeColor: (index) => {
    const { colors } = get()
    if (colors.length <= 1) return
    set({ colors: colors.filter((_, i) => i !== index), instant: false })
  },
  reverse: () => set({ colors: [...get().colors].reverse(), instant: false }),
  setAmount: (amount) => set({ amount: Math.min(1, Math.max(0, amount)) })
}))

/** A hex colour as 0–255 red, green and blue */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const channel = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0')
  return `#${channel(ar, br)}${channel(ag, bg)}${channel(ab, bb)}`
}

/** Entries in a palette's lookup table, from black to white */
export const LUT_SIZE = 256

/**
 * The palette as a lookup table: LUT_SIZE RGB colours (0–1), brightness 0 to 1 across the
 * colours evenly spaced. One colour runs from black to it.
 */
export function paletteLut(colors: string[]): Float32Array {
  const stops = (colors.length === 1 ? ['#000000', colors[0]] : colors).map(hexToRgb)
  const lut = new Float32Array(LUT_SIZE * 3)
  for (let i = 0; i < LUT_SIZE; i++) {
    const at = (i / (LUT_SIZE - 1)) * (stops.length - 1)
    const low = Math.min(Math.floor(at), stops.length - 2)
    const t = at - low
    for (let c = 0; c < 3; c++)
      lut[i * 3 + c] = (stops[low][c] + (stops[low + 1][c] - stops[low][c]) * t) / 255
  }
  return lut
}

/** A CSS gradient through the colours, for swatches */
export function cssGradient(colors: string[]): string {
  const stops = colors.length === 1 ? ['#000000', colors[0]] : colors
  return `linear-gradient(to right, ${stops.join(', ')})`
}
