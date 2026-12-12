import { create } from 'zustand'

/**
 * The palette: the last step of the program, after the layers mix and the master bus. The
 * picture's brightness picks a colour along a gradient, so any visuals come out in those colours:
 * a gradient map. The gradient is a row of stops (a colour at a place, 0 dark to 1 light) with a
 * midpoint between each two, where the two colours mix half and half, as in Photoshop's gradient
 * editor. `amount` mixes it with the picture as it was. Drawn by `paletteMap.ts` on the live and
 * preview compositors; saved in sessions.
 */

/** A colour at a place on the gradient, 0 (dark) to 1 (light) */
export type Stop = { color: string; at: number }

/**
 * Stops in order of place, at least two, and `mids[i]` for the stretch from stop i to stop i+1:
 * how far along it (0–1, 0.5 even) the two colours are half and half
 */
export type Gradient = { stops: Stop[]; mids: number[] }

/** A preset: its colours spread evenly, midpoints in the middle */
export type Palette = { name: string; colors: string[] }

/** At most this many stops in a gradient */
export const MAX_STOPS = 16

/** A midpoint stays this far from either end of its stretch */
export const MID_MIN = 0.05
export const MID_MAX = 0.95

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

/** A palette the user saved: in the session (the .pom file) or globally (this computer) */
export type SavedPalette = { id: string; name: string; gradient: Gradient }

/** Where a saved palette lives */
export type PaletteShelf = 'session' | 'global'

/** Which palette is picked: a shelf and the saved palette's id, or `default` and a preset's name */
export type PaletteKey = `${PaletteShelf | 'default'}:${string}`

const GLOBAL_KEY = 'pomegranate.palettes'

type PaletteState = {
  /** Whether the program is mapped into the palette */
  enabled: boolean
  /** The gradient the program is mapped through */
  gradient: Gradient
  /** How much of the mapped picture shows, 0 (none) to 1 */
  amount: number
  /** Whether black stays black (and see-through parts with it), whatever the gradient's dark end */
  keepBlack: boolean
  /**
   * Whether the last change to the gradient lands at once (a colour being picked or a stop
   * being dragged, which change many times a second) rather than fading over the mixer's fade time
   */
  instant: boolean
  /** The palette the gradient came from, or null once it's been changed by hand */
  selected: PaletteKey | null
  /** Palettes saved in this session (kept in the .pom file when the session is saved) */
  session: SavedPalette[]
  /** Palettes saved on this computer, for every session (localStorage) */
  global: SavedPalette[]
  setEnabled: (enabled: boolean) => void
  setGradient: (gradient: Gradient) => void
  /** Picks a palette's gradient and turns the palette on */
  pick: (key: PaletteKey, gradient: Gradient) => void
  setStopColor: (index: number, color: string) => void
  /** Adds a stop at a place, in the colour the gradient has there; returns its index */
  addStop: (at: number) => number
  removeStop: (index: number) => void
  /** Moves a stop to a place (dragging it, at once); returns its index once back in order */
  moveStop: (index: number, at: number) => number
  /** Sets the midpoint of the stretch after stop `index` (dragging it, at once) */
  setMid: (index: number, mid: number) => void
  /** The gradient the other way round, so dark parts take the light end */
  reverse: () => void
  setAmount: (amount: number) => void
  setKeepBlack: (keepBlack: boolean) => void
  /** Saves the current gradient under a name, and picks it */
  save: (shelf: PaletteShelf, name: string) => void
  remove: (shelf: PaletteShelf, id: string) => void
  /** Replaces the session's palettes (opening a session) */
  setSession: (palettes: unknown, selected?: unknown) => void
}

const HEX = /^#[0-9a-f]{6}$/i

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))

/** Colours spread evenly, midpoints in the middle (one colour runs from black to it) */
export function evenGradient(colors: string[]): Gradient {
  const list = colors.length === 1 ? ['#000000', colors[0]] : colors
  return {
    stops: list.map((color, i) => ({ color, at: i / (list.length - 1) })),
    mids: list.slice(1).map(() => 0.5)
  }
}

export const DEFAULT_GRADIENT = evenGradient(DEFAULT_PALETTE.colors)

/** Keeps only proper colours, up to MAX_STOPS (none, or none proper, gives the default) */
function cleanColors(colors: unknown): string[] {
  const kept = (Array.isArray(colors) ? colors : [])
    .filter((color): color is string => typeof color === 'string' && HEX.test(color))
    .map((color) => color.toLowerCase())
    .slice(0, MAX_STOPS)
  return kept.length > 0 ? kept : [...DEFAULT_PALETTE.colors]
}

/**
 * A gradient read from a file or localStorage: `{ stops, mids }`, or from before stops an even
 * list of `colors`. Puts the stops in order, clamps places and midpoints, and gives the default
 * gradient for anything it can't read.
 */
export function cleanGradient(gradient: unknown, colors?: unknown): Gradient {
  if (typeof gradient === 'object' && gradient !== null) {
    const { stops, mids } = gradient as Record<string, unknown>
    const kept = (Array.isArray(stops) ? stops : [])
      .flatMap((stop) => {
        if (typeof stop !== 'object' || stop === null) return []
        const { color, at } = stop as Record<string, unknown>
        if (typeof color !== 'string' || !HEX.test(color)) return []
        if (typeof at !== 'number' || !Number.isFinite(at)) return []
        return [{ color: color.toLowerCase(), at: clamp(at, 0, 1) }]
      })
      .slice(0, MAX_STOPS)
      .sort((a, b) => a.at - b.at)
    if (kept.length >= 2) {
      const given = Array.isArray(mids) ? mids : []
      return {
        stops: kept,
        mids: kept
          .slice(1)
          .map((_, i) =>
            typeof given[i] === 'number' && Number.isFinite(given[i])
              ? clamp(given[i], MID_MIN, MID_MAX)
              : 0.5
          )
      }
    }
  }
  return evenGradient(cleanColors(colors))
}

/** Saved palettes read from a file or localStorage, dropping anything malformed */
export function cleanSaved(value: unknown): SavedPalette[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []
    const { id, name, gradient, colors } = entry as Record<string, unknown>
    if (typeof id !== 'string' || (gradient === undefined && !Array.isArray(colors))) return []
    return [
      {
        id,
        name: typeof name === 'string' ? name : 'palette',
        gradient: cleanGradient(gradient, colors)
      }
    ]
  })
}

function readGlobal(): SavedPalette[] {
  try {
    return cleanSaved(JSON.parse(localStorage.getItem(GLOBAL_KEY) ?? '[]'))
  } catch {
    return []
  }
}

function writeGlobal(palettes: SavedPalette[]): void {
  try {
    localStorage.setItem(GLOBAL_KEY, JSON.stringify(palettes))
  } catch (e) {
    console.warn('Palette: could not save the global palettes:', e)
  }
}

/** "palette 1", "palette 2"…: the first not taken on either shelf */
export function defaultPaletteName(): string {
  const { session, global } = usePaletteStore.getState()
  const taken = new Set([...session, ...global].map(({ name }) => name))
  let n = 1
  while (taken.has(`palette ${n}`)) n++
  return `palette ${n}`
}

/**
 * How far into a stretch the colour is, for `t` of the way along it with its midpoint at `mid`:
 * a curve through (mid, 0.5), the same as a CSS colour hint, so swatches match the shader
 */
export function midCurve(t: number, mid: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  if (Math.abs(mid - 0.5) < 1e-6) return t
  return Math.pow(t, Math.log(0.5) / Math.log(mid))
}

/** The gradient's colour at a place, 0–255 red, green and blue */
export function colorAt({ stops, mids }: Gradient, at: number): [number, number, number] {
  if (at <= stops[0].at) return hexToRgb(stops[0].color)
  const last = stops[stops.length - 1]
  if (at >= last.at) return hexToRgb(last.color)
  let i = 0
  while (i < stops.length - 2 && at > stops[i + 1].at) i++
  const a = stops[i]
  const b = stops[i + 1]
  const span = b.at - a.at
  const t = span <= 0 ? 1 : midCurve((at - a.at) / span, mids[i] ?? 0.5)
  const [ar, ag, ab] = hexToRgb(a.color)
  const [br, bg, bb] = hexToRgb(b.color)
  return [ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t]
}

const toHex = ([r, g, b]: [number, number, number]) =>
  `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

/** Back in order of place after a stop moved, keeping each stretch's midpoint where it was */
function inOrder(
  stops: Stop[],
  mids: number[],
  moved: number
): { gradient: Gradient; index: number } {
  const tagged = stops.map((stop, i) => ({ stop, i }))
  tagged.sort((a, b) => a.stop.at - b.stop.at || a.i - b.i)
  return {
    gradient: { stops: tagged.map(({ stop }) => stop), mids },
    index: tagged.findIndex(({ i }) => i === moved)
  }
}

export const usePaletteStore = create<PaletteState>((set, get) => {
  /** A change made by hand: no longer the picked palette */
  const edit = (gradient: Gradient, instant: boolean) => set({ gradient, instant, selected: null })
  return {
    enabled: false,
    gradient: DEFAULT_GRADIENT,
    amount: 1,
    keepBlack: true,
    instant: false,
    selected: `default:${DEFAULT_PALETTE.name}`,
    session: [],
    global: readGlobal(),
    setEnabled: (enabled) => set({ enabled }),
    setGradient: (gradient) => edit(cleanGradient(gradient), false),
    pick: (key, gradient) =>
      set({ gradient: cleanGradient(gradient), instant: false, selected: key, enabled: true }),
    setStopColor: (index, color) => {
      const { stops, mids } = get().gradient
      if (!HEX.test(color) || !stops[index]) return
      edit(
        {
          stops: stops.map((stop, i) =>
            i === index ? { ...stop, color: color.toLowerCase() } : stop
          ),
          mids
        },
        true
      )
    },
    addStop: (place) => {
      const { gradient } = get()
      const { stops, mids } = gradient
      if (stops.length >= MAX_STOPS) return -1
      const at = clamp(place, 0, 1)
      const stop = { color: toHex(colorAt(gradient, at)), at }
      // After every stop at or before it
      let index = stops.findIndex((s) => s.at > at)
      if (index === -1) index = stops.length
      // A new stretch on either side: splitting one in two gives both a middle midpoint, and a
      // stop past either end adds a stretch there
      const nextMids = [...mids]
      if (index === 0 || index === stops.length)
        nextMids.splice(index === 0 ? 0 : mids.length, 0, 0.5)
      else nextMids.splice(index - 1, 1, 0.5, 0.5)
      edit(
        { stops: [...stops.slice(0, index), stop, ...stops.slice(index)], mids: nextMids },
        false
      )
      return index
    },
    removeStop: (index) => {
      const { stops, mids } = get().gradient
      if (stops.length <= 2 || !stops[index]) return
      const nextMids = [...mids]
      // The two stretches either side become one
      if (index === 0) nextMids.splice(0, 1)
      else if (index === stops.length - 1) nextMids.splice(mids.length - 1, 1)
      else nextMids.splice(index - 1, 2, 0.5)
      edit({ stops: stops.filter((_, i) => i !== index), mids: nextMids }, false)
    },
    moveStop: (index, place) => {
      const { stops, mids } = get().gradient
      if (!stops[index]) return index
      const moved = stops.map((stop, i) =>
        i === index ? { ...stop, at: clamp(place, 0, 1) } : stop
      )
      const { gradient, index: now } = inOrder(moved, mids, index)
      edit(gradient, true)
      return now
    },
    setMid: (index, mid) => {
      const { stops, mids } = get().gradient
      if (index < 0 || index >= mids.length) return
      edit(
        { stops, mids: mids.map((m, i) => (i === index ? clamp(mid, MID_MIN, MID_MAX) : m)) },
        true
      )
    },
    reverse: () => {
      const { stops, mids } = get().gradient
      edit(
        {
          stops: stops.map(({ color, at }) => ({ color, at: 1 - at })).reverse(),
          mids: mids.map((mid) => 1 - mid).reverse()
        },
        false
      )
    },
    setAmount: (amount) => set({ amount: clamp(amount, 0, 1) }),
    setKeepBlack: (keepBlack) => set({ keepBlack }),
    save: (shelf, name) => {
      const palette = {
        id: crypto.randomUUID(),
        name: name.trim() || defaultPaletteName(),
        gradient: get().gradient
      }
      const palettes = [...get()[shelf], palette]
      if (shelf === 'global') writeGlobal(palettes)
      set({ [shelf]: palettes, selected: `${shelf}:${palette.id}` })
    },
    remove: (shelf, id) => {
      const palettes = get()[shelf].filter((palette) => palette.id !== id)
      if (shelf === 'global') writeGlobal(palettes)
      set({
        [shelf]: palettes,
        ...(get().selected === `${shelf}:${id}` && { selected: null })
      })
    },
    setSession: (palettes, selected) =>
      set({
        session: cleanSaved(palettes),
        selected:
          typeof selected === 'string' && /^(session|global|default):/.test(selected)
            ? (selected as PaletteKey)
            : null
      })
  }
})

/** A hex colour as 0–255 red, green and blue */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Entries in a palette's lookup table, from black to white */
export const LUT_SIZE = 256

/** With black kept, the table fades up from black over this many entries */
const BLACK_RAMP = 3

/**
 * The gradient as a lookup table: LUT_SIZE RGB colours (0–1), brightness 0 to 1. With
 * `keepBlack`, brightness 0 is black and the first few entries fade up from it into the gradient,
 * so black backgrounds stay black.
 */
export function paletteLut(gradient: Gradient, keepBlack = false): Float32Array {
  const lut = new Float32Array(LUT_SIZE * 3)
  for (let i = 0; i < LUT_SIZE; i++) {
    const rgb = colorAt(gradient, i / (LUT_SIZE - 1))
    const scale = keepBlack && i < BLACK_RAMP ? i / BLACK_RAMP : 1
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = (rgb[c] / 255) * scale
  }
  return lut
}

/** A CSS gradient through the stops, with the midpoints as colour hints, for swatches */
export function cssGradient({ stops, mids }: Gradient): string {
  const parts = stops.flatMap(({ color, at }, i) => {
    const stop = `${color} ${(at * 100).toFixed(2)}%`
    if (i === stops.length - 1) return [stop]
    const next = stops[i + 1].at
    const mid = mids[i] ?? 0.5
    return Math.abs(mid - 0.5) < 1e-6 || next <= at
      ? [stop]
      : [stop, `${((at + (next - at) * mid) * 100).toFixed(2)}%`]
  })
  return `linear-gradient(to right, ${parts.join(', ')})`
}
