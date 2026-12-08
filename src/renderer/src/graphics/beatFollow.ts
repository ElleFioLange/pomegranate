import { useBeatClock, beats, MIN_BPM, MAX_BPM } from './beatClock'
import { useDevicesStore } from '@renderer/stores/useDevicesStore'
import { openAudioDevice } from '@renderer/recording/audioGate'

/**
 * Auto beat matching: while the beat clock's auto toggle is on, the clock's tempo and beat follow
 * the microphone picked in the Devices panel.
 *
 * An audio worklet turns the sound into an onset strength every 512 samples: how sharply the
 * loudness rises, mostly in the lows (kicks), a little across the whole range (snares, hats).
 * Twice a second the last eight seconds of that are read for a beat: an autocorrelation finds the
 * rough beat length (preferring tempos near 120 so a beat isn't taken for a half or double one),
 * then a comb, laid over the onsets at slightly different lengths and offsets, finds the exact
 * length and where the beats fall. Once two readings in a row agree, the clock takes that tempo
 * and is nudged onto the beat; small changes are eased in so the clock doesn't wobble. Only the
 * beat is matched, not the bar: Cmd+D still says where beat one is.
 */

/** Samples per onset reading */
const HOP = 512
/** Seconds of onsets read for a beat */
const WINDOW_SECONDS = 8
/** How often the onsets are read for a beat, ms */
const ANALYSE_MS = 500
/** Tempos the beat is looked for in */
const LOW_BPM = Math.max(MIN_BPM, 60)
const HIGH_BPM = Math.min(MAX_BPM, 200)
/** The tempo the search leans toward, and how far (in octaves) the lean reaches */
const PREFERRED_BPM = 120
const PREFERENCE_OCTAVES = 1
/** How much stronger the best beat offset must be than the average one to count as a beat */
const MIN_CONFIDENCE = 1.6
/** Two readings this close (as a share of the tempo) agree */
const AGREE = 0.015
/** A tempo change bigger than this (share) is taken at once; smaller ones are eased in */
const JUMP = 0.04
/** How much of a small tempo or beat difference each reading takes in */
const EASE = 0.3
/** Readings in a row without a beat before auto shows it has lost the beat */
const LOST_AFTER = 4

/** The worklet: an onset strength for every HOP samples, sent in batches with its last frame */
const WORKLET = `
class PomegranateOnsets extends AudioWorkletProcessor {
  constructor() {
    super()
    this.alpha = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate)
    this.lp = 0
    this.low = 0
    this.full = 0
    this.n = 0
    this.prevLow = 0
    this.prevFull = 0
    this.batch = []
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0]
    if (!input) return true
    for (let i = 0; i < input.length; i++) {
      const x = input[i]
      this.lp += this.alpha * (x - this.lp)
      this.low += this.lp * this.lp
      this.full += x * x
      if (++this.n === ${HOP}) {
        const low = Math.log(1e-10 + this.low / ${HOP})
        const full = Math.log(1e-10 + this.full / ${HOP})
        // Near silence only has noise in it
        const onset = full < -16 ? 0 : Math.max(0, low - this.prevLow) + 0.5 * Math.max(0, full - this.prevFull)
        this.prevLow = low
        this.prevFull = full
        this.batch.push(onset)
        this.low = this.full = this.n = 0
        if (this.batch.length === 8) {
          this.port.postMessage({ frame: currentFrame + i + 1, onsets: this.batch })
          this.batch = []
        }
      }
    }
    return true
  }
}
registerProcessor('pomegranate-onsets', PomegranateOnsets)
`

export type Beat = {
  bpm: number
  /** How many onset readings before the last one the last beat fell (fractional) */
  ago: number
  confidence: number
}

/** The onset strength at a fractional reading, between the two around it */
function at(onsets: ArrayLike<number>, x: number): number {
  const i = Math.floor(x)
  if (i < 0 || i >= onsets.length - 1) return i === onsets.length - 1 ? onsets[i] : 0
  const f = x - i
  return onsets[i] * (1 - f) + onsets[i + 1] * f
}

/** The beat in a run of onset strengths read `rate` times a second, or null if there's none */
export function findBeat(onsets: ArrayLike<number>, rate: number): Beat | null {
  const n = onsets.length
  if (n < rate * 3) return null
  let mean = 0
  for (let i = 0; i < n; i++) mean += onsets[i]
  mean /= n
  if (mean <= 0) return null

  // The rough beat length: autocorrelation, leaning toward tempos near PREFERRED_BPM
  const shortest = Math.floor((rate * 60) / HIGH_BPM)
  const longest = Math.ceil((rate * 60) / LOW_BPM)
  let best = -Infinity
  let rough = 0
  for (let lag = shortest; lag <= longest && lag < n / 2; lag++) {
    let sum = 0
    for (let i = lag; i < n; i++) sum += (onsets[i] - mean) * (onsets[i - lag] - mean)
    sum /= n - lag
    const octaves = Math.log2((rate * 60) / lag / PREFERRED_BPM) / PREFERENCE_OCTAVES
    const score = sum * Math.exp(-0.5 * octaves * octaves)
    if (score > best) {
      best = score
      rough = lag
    }
  }
  if (!rough || best <= 0) return null

  // The exact length and where the beats fall: a comb over the onsets, back from the newest
  let top = { period: rough, ago: 0, score: -Infinity, confidence: 0 }
  for (let period = rough * 0.96; period <= rough * 1.04; period += 0.02) {
    let peak = -Infinity
    let peakAgo = 0
    let total = 0
    let count = 0
    for (let ago = 0; ago < period; ago += 0.25) {
      let sum = 0
      let teeth = 0
      for (let x = n - 1 - ago; x >= 0; x -= period) {
        sum += at(onsets, x)
        teeth++
      }
      const score = sum / teeth
      total += score
      count++
      if (score > peak) {
        peak = score
        peakAgo = ago
      }
    }
    if (peak > top.score)
      top = { period, ago: peakAgo, score: peak, confidence: peak / (total / count) }
  }
  if (top.confidence < MIN_CONFIDENCE) return null
  return { bpm: (rate * 60) / top.period, ago: top.ago, confidence: top.confidence }
}

type Listening = { stop: () => void }
let listening: Listening | null = null
let starting = 0

async function listen(): Promise<Listening> {
  const stream = await openAudioDevice()
  const context = new AudioContext()
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
  try {
    await context.audioWorklet.addModule(url)
  } finally {
    URL.revokeObjectURL(url)
  }
  const source = context.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(context, 'pomegranate-onsets')
  // The worklet only runs while something pulls on it, so it goes to the speakers, silenced
  const mute = context.createGain()
  mute.gain.value = 0
  source.connect(node).connect(mute).connect(context.destination)

  const rate = context.sampleRate / HOP
  const size = Math.ceil(WINDOW_SECONDS * rate)
  const onsets = new Float32Array(size)
  let filled = 0
  // The audio frame the newest onset reading ends at
  let lastFrame = 0
  node.port.onmessage = ({ data }: MessageEvent<{ frame: number; onsets: number[] }>) => {
    for (const value of data.onsets) {
      onsets.copyWithin(0, 1)
      onsets[size - 1] = value
    }
    filled = Math.min(size, filled + data.onsets.length)
    lastFrame = data.frame
  }

  let previous: number | null = null
  let misses = 0
  const analyse = (): void => {
    const clock = useBeatClock.getState()
    if (!clock.auto || filled < size / 2) return
    const beat = findBeat(onsets.subarray(size - filled), rate)
    if (!beat) {
      previous = null
      if (++misses >= LOST_AFTER && clock.locked) useBeatClock.setState({ locked: false })
      return
    }
    misses = 0
    const agrees = previous !== null && Math.abs(beat.bpm / previous - 1) < AGREE
    previous = beat.bpm
    if (!agrees) return

    // The tempo: at once on the first lock or a big change, eased in otherwise
    const firstLock = !clock.locked
    const change = Math.abs(beat.bpm / clock.bpm - 1)
    clock.setBpm(firstLock || change > JUMP ? beat.bpm : clock.bpm + (beat.bpm - clock.bpm) * EASE)

    // The beat: when the last one fell, as a performance.now() time (the onset is read at the
    // end of its 512 samples, so half that earlier, and the input's own delay before that)
    const beatFrame = lastFrame - (beat.ago + 0.5) * HOP
    const now = performance.now()
    const latency = context.baseLatency || 0.01
    const beatTime =
      now -
      ((context.currentTime * context.sampleRate - beatFrame) / context.sampleRate + latency) * 1000
    const count = beats(beatTime)
    const off = count - Math.round(count)
    useBeatClock.getState().nudge(-off * (firstLock ? 1 : EASE))
    if (firstLock) useBeatClock.setState({ locked: true })
  }
  const timer = window.setInterval(analyse, ANALYSE_MS)

  return {
    stop: () => {
      window.clearInterval(timer)
      node.port.onmessage = null
      source.disconnect()
      node.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      void context.close()
    }
  }
}

function stop(): void {
  starting++
  listening?.stop()
  listening = null
  if (useBeatClock.getState().locked) useBeatClock.setState({ locked: false })
}

async function start(): Promise<void> {
  stop()
  const attempt = starting
  try {
    const opened = await listen()
    // Turned off, or started again, while the microphone was opening
    if (attempt !== starting || !useBeatClock.getState().auto) opened.stop()
    else listening = opened
  } catch (error) {
    console.error('Auto beat matching could not open the microphone', error)
    if (attempt === starting) useBeatClock.getState().setAuto(false)
  }
}

let installed = false

/** Starts and stops listening with the auto toggle, and moves to a newly picked microphone */
export function installBeatFollow(): void {
  if (installed) return
  installed = true
  if (useBeatClock.getState().auto) void start()
  useBeatClock.subscribe((state, before) => {
    if (state.auto === before.auto) return
    if (state.auto) void start()
    else stop()
  })
  useDevicesStore.subscribe((state, before) => {
    if (state.microphone !== before.microphone && useBeatClock.getState().auto) void start()
  })
}
