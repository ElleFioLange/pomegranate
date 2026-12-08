import { create } from 'zustand'

/**
 * Pomegranate's beat clock. Hydra on its own only has a `bpm` number, and its arrays pick their
 * step from `time × bpm`, so every tempo change jumps their phase and there's no way to put beat
 * one back where you want it. This clock adds up beats as it goes instead: a tempo change starts
 * counting at the new rate from where the count already is (no jump), and the downbeat resets
 * the count to zero.
 *
 * Every Hydra in the window follows it (see followBeatClock): arrays step on its beats, `bpm`
 * reads its tempo, and a layer's patch that sets `bpm = 128` sets its tempo.
 */

export const MIN_BPM = 20
export const MAX_BPM = 300
const DEFAULT_BPM = 120
/** Taps further apart than this start a new tap tempo */
const TAP_GAP_MS = 2000
/** How many of the latest taps the tempo is averaged over */
const TAP_COUNT = 8

type BeatClockState = {
  bpm: number
  /** The beat count at `since` (a performance.now() time); the count goes on from there */
  beatsAt: number
  since: number
  taps: number[]
  /** Auto beat matching: the tempo and the beat follow the microphone (graphics/beatFollow.ts) */
  auto: boolean
  /** While auto is on: whether it has found a steady beat to follow yet */
  locked: boolean
  setAuto: (auto: boolean) => void
  setBpm: (bpm: number) => void
  /** Moves the beat count by a little (auto beat matching keeping the beat on the music's) */
  nudge: (beats: number) => void
  tap: () => void
  /** A tap from the person (Cmd+T or the tap button): takes over from auto beat matching */
  tapByHand: () => void
  downbeat: () => void
}

const AUTO_KEY = 'pomegranate.autoBeat'

function storedAuto(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) === 'on'
  } catch {
    return false
  }
}

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, bpm))
}

function countAt(state: Pick<BeatClockState, 'bpm' | 'beatsAt' | 'since'>, now: number): number {
  return state.beatsAt + ((now - state.since) / 60000) * state.bpm
}

export const useBeatClock = create<BeatClockState>((set, get) => ({
  bpm: DEFAULT_BPM,
  beatsAt: 0,
  since: performance.now(),
  taps: [],
  auto: storedAuto(),
  locked: false,

  setAuto: (auto) => {
    set({ auto, locked: false })
    try {
      localStorage.setItem(AUTO_KEY, auto ? 'on' : 'off')
    } catch {
      // Not kept; it still holds for this run
    }
  },

  setBpm: (value) => {
    if (!Number.isFinite(value)) return
    const bpm = clampBpm(value)
    const state = get()
    if (bpm === state.bpm) return
    const now = performance.now()
    set({ bpm, beatsAt: countAt(state, now), since: now })
  },

  // Each tap after the first sets the tempo from the average gap between the latest taps, and
  // puts the count on the nearest whole beat, so the beat lands where you tap.
  tap: () => {
    const now = performance.now()
    const state = get()
    const last = state.taps[state.taps.length - 1]
    const taps = last !== undefined && now - last < TAP_GAP_MS ? [...state.taps, now] : [now]
    const recent = taps.slice(-TAP_COUNT)
    if (recent.length < 2) {
      set({ taps: recent })
      return
    }
    const gap = (recent[recent.length - 1] - recent[0]) / (recent.length - 1)
    const bpm = clampBpm(Math.round((60000 / gap) * 10) / 10)
    set({ taps: recent, bpm, beatsAt: Math.round(countAt(state, now)), since: now })
  },

  nudge: (by) => {
    const now = performance.now()
    set({ beatsAt: countAt(get(), now) + by, since: now })
  },

  tapByHand: () => {
    if (get().auto) get().setAuto(false)
    get().tap()
  },

  // The beat count back to zero: beat one of the bar, and every array's first step
  downbeat: () => set({ beatsAt: 0, since: performance.now() })
}))

/** Beats counted since the last downbeat */
export function beats(now = performance.now()): number {
  return countAt(useBeatClock.getState(), now)
}

type OutputTick = (props: { time: number; bpm: number } & Record<string, unknown>) => unknown
type HydraLike = { o?: object[]; synth: Record<string, unknown> }
const patched = new WeakSet<object>()

/**
 * Has a Hydra follow the beat clock. Its arrays step on the clock's beats: Hydra works out an
 * array's step as `time × bpm / 60`, so its outputs are handed the bpm that makes that the beat
 * count. Its `bpm` reads the clock's tempo. With `setsTempo` (a layer's own Hydra), a patch that
 * sets `bpm` sets the clock's tempo; the hidden Hydras (previews, monitors, checks) leave it be.
 */
export function followBeatClock(hydra: unknown, setsTempo = false): void {
  const { o, synth } = hydra as HydraLike
  // Hydra's outputs share one class, so patching it through any Hydra covers every Hydra
  const proto = o?.[0] && (Object.getPrototypeOf(o[0]) as { tick: OutputTick })
  if (proto && !patched.has(proto)) {
    patched.add(proto)
    const tick = proto.tick
    proto.tick = function (this: unknown, props) {
      const { bpm } = useBeatClock.getState()
      const arrayBpm = props.time > 0 ? (beats() * 60) / props.time : bpm
      return tick.call(this, { ...props, bpm: arrayBpm })
    }
  }
  Object.defineProperty(synth, 'bpm', {
    configurable: true,
    enumerable: true,
    get: () => useBeatClock.getState().bpm,
    set: (value: unknown) => {
      if (setsTempo && typeof value === 'number') useBeatClock.getState().setBpm(value)
    }
  })
}
