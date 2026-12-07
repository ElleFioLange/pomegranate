import { create } from 'zustand'
import { usePerformanceStore } from '@renderer/stores/usePerformanceStore'
import type { RecordingOptions } from '../../../types/settings'
import { openAudioDevice, watchSound } from './audioGate'

/**
 * Recording > Start Recording / Stop Recording: a video of the performance window, as the
 * audience sees it (the program and the code overlays). It opens the window if it's closed.
 *
 * The main process lets getDisplayMedia() capture the performance window (and nothing else),
 * keeps what the MediaRecorder records in a temporary file, and on stop asks where to save it
 * (src/main/recording.ts).
 */

export type RecordingPhase =
  /** Not recording */
  | 'idle'
  /** Opening the performance window and setting up the capture */
  | 'starting'
  /** Recording */
  | 'recording'
  /** Clip to Audio: paused (or not started yet) until there's sound */
  | 'paused'
  /** Stopped; the save dialog is up */
  | 'saving'

interface RecordingStore {
  phase: RecordingPhase
  /** Seconds recorded so far (time spent paused doesn't count) */
  seconds: number
}

export const useRecordingStore = create<RecordingStore>(() => ({ phase: 'idle', seconds: 0 }))

const setPhase = (phase: RecordingPhase) => useRecordingStore.setState({ phase })

/** The container and codecs to record in, best first; Chromium tells us which it can do */
const FORMATS: { mimeType: string; extension: 'mp4' | 'webm' }[] = [
  { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', extension: 'mp4' },
  { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4' },
  { mimeType: 'video/mp4', extension: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' }
]

/** What's running while a recording is on */
type Session = {
  recorder: MediaRecorder
  /** Every track we opened, to stop at the end */
  tracks: MediaStreamTrack[]
  /** Chunks go to the main process in order */
  sent: Promise<void>
  /** Keeps `seconds` up to date */
  clock: ReturnType<typeof setInterval>
  /** Recorded time before the current stretch, and when the current stretch began */
  recordedMs: number
  since: number | null
  /** Clip to Audio is on */
  clip: boolean
  /** The audio device as the recording takes it (Include Audio), or null */
  audio: MediaStream | null
  /** The audio device, while Clip to Audio listens to it (the recorded audio, when there is) */
  device: MediaStream | null
  /** Stops listening for sound */
  unwatch: (() => void) | null
  /** There's sound right now */
  sounding: boolean
}

/** The Recording menu's options, kept up to date by the menu */
let options: RecordingOptions = { clipToAudio: false, includeAudio: false }

let current: Session | null = null

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Opens the performance window if it's closed, and waits until it's showing */
async function performanceWindow(): Promise<Window> {
  const perf = usePerformanceStore.getState()
  const open = perf.windowRef && !perf.windowRef.closed ? perf.windowRef : null
  if (open) return open
  perf.openWindow()
  for (let i = 0; i < 60; i++) {
    await sleep(50)
    const win = usePerformanceStore.getState().windowRef
    if (win && !win.closed) {
      // Let it lay out and draw a frame before capturing
      await sleep(400)
      return win
    }
  }
  throw new Error("The performance window didn't open.")
}

/** The performance window's picture, as a video track */
async function captureWindow(): Promise<{ win: Window; track: MediaStreamTrack }> {
  const win = await performanceWindow()
  await window.api.recording.arm()
  const stream = await navigator.mediaDevices.getDisplayMedia({
    // Up to 1920 pixels on the long side (a Retina full screen would be 4K, too much to encode
    // as it plays)
    video: { frameRate: { ideal: 60 }, width: { max: 1920 }, height: { max: 1920 } },
    audio: false
  })
  const [track] = stream.getVideoTracks()
  if (!track) throw new Error('The capture had no picture.')
  return { win, track }
}

// Chromium's frame-by-frame track tools (not in TypeScript's DOM types)
type TrackProcessor = { readable: ReadableStream<VideoFrame> }
type TrackGenerator = MediaStreamTrack & { writable: WritableStream<VideoFrame> }
const media = window as unknown as {
  MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack }) => TrackProcessor
  MediaStreamTrackGenerator?: new (init: { kind: 'video' }) => TrackGenerator
}

const even = (n: number) => Math.max(0, Math.floor(n / 2) * 2)

/**
 * With a shape picked in View > Aspect Ratio the performance window letterboxes its picture, so
 * the video keeps only the picture (the window's `[data-screen]`), following it if the shape
 * changes. Without the frame tools it records the whole window.
 */
function cropToScreen(track: MediaStreamTrack, win: Window): MediaStreamTrack {
  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } = media
  if (!Processor || !Generator) return track
  const processor = new Processor({ track })
  const generator = new Generator({ kind: 'video' })
  const crop = new TransformStream<VideoFrame, VideoFrame>({
    transform(frame, controller) {
      const screen = win.closed ? null : win.document.querySelector('[data-screen]')
      const box = screen?.getBoundingClientRect()
      const full = frame.visibleRect
      if (!box || !full || win.innerWidth <= 0 || win.innerHeight <= 0) {
        controller.enqueue(frame)
        return
      }
      const scaleX = full.width / win.innerWidth
      const scaleY = full.height / win.innerHeight
      const x = even(full.x + Math.max(0, box.left) * scaleX)
      const y = even(full.y + Math.max(0, box.top) * scaleY)
      const width = even(Math.min(box.width * scaleX, full.x + full.width - x))
      const height = even(Math.min(box.height * scaleY, full.y + full.height - y))
      if (width < 2 || height < 2 || (width >= full.width - 2 && height >= full.height - 2)) {
        controller.enqueue(frame)
        return
      }
      try {
        controller.enqueue(
          new VideoFrame(frame, {
            visibleRect: { x, y, width, height },
            displayWidth: width,
            displayHeight: height
          })
        )
      } finally {
        frame.close()
      }
    }
  })
  processor.readable
    .pipeThrough(crop)
    .pipeTo(generator.writable)
    .catch(() => {})
  return generator
}

function startClock(session: Session): void {
  session.since = performance.now()
}

function stopClock(session: Session): void {
  if (session.since === null) return
  session.recordedMs += performance.now() - session.since
  session.since = null
}

function recordedSeconds(session: Session): number {
  const running = session.since === null ? 0 : performance.now() - session.since
  return (session.recordedMs + running) / 1000
}

function stopTracks(tracks: MediaStreamTrack[]): void {
  for (const track of tracks) track.stop()
}

function message(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  return String(error)
}

/** Starts, pauses or resumes the recorder: it runs unless Clip to Audio is on and it's quiet */
function apply(session: Session): void {
  if (current !== session) return
  const phase = useRecordingStore.getState().phase
  if (phase === 'saving' || phase === 'idle') return
  const { recorder } = session
  const run = !session.clip || session.sounding
  if (run) {
    if (recorder.state === 'inactive') recorder.start(1000)
    else if (recorder.state === 'paused') recorder.resume()
    if (session.since === null) startClock(session)
    setPhase('recording')
  } else {
    if (recorder.state === 'recording') recorder.pause()
    stopClock(session)
    setPhase('paused')
  }
}

/** Starts or stops listening to the audio device, as Clip to Audio says */
async function listen(session: Session): Promise<void> {
  if (session.clip && !session.unwatch) {
    session.device = session.audio ?? (await openAudioDevice())
    if (current !== session || !session.clip) {
      // Stopped or switched off while the device opened
      unlisten(session)
      return
    }
    session.sounding = false
    session.unwatch = watchSound(session.device, (sounding) => {
      session.sounding = sounding
      apply(session)
    })
  } else if (!session.clip && session.unwatch) {
    unlisten(session)
  }
}

function unlisten(session: Session): void {
  session.unwatch?.()
  session.unwatch = null
  // The recorded audio stays on until the recording stops
  if (session.device !== session.audio) session.device?.getTracks().forEach((t) => t.stop())
  session.device = null
  session.sounding = false
}

/** Recording > Clip to Audio, switched mid-recording */
async function optionsChanged(next: RecordingOptions): Promise<void> {
  options = next
  const session = current
  if (!session) return
  session.clip = next.clipToAudio
  try {
    await listen(session)
  } catch (error) {
    session.clip = false
    await window.api.recording.notice(
      `Clip to Audio couldn't listen to the audio device, so the recording goes on without pausing. ${message(error)}`
    )
  }
  apply(session)
}

/** Recording > Start Recording */
export async function startRecording(): Promise<void> {
  if (useRecordingStore.getState().phase !== 'idle') return
  useRecordingStore.setState({ phase: 'starting', seconds: 0 })
  const tracks: MediaStreamTrack[] = []
  let session: Session | null = null
  try {
    options = await window.api.recording.options()
    const capture = await captureWindow()
    tracks.push(capture.track)
    const video = cropToScreen(capture.track, capture.win)
    if (video !== capture.track) tracks.push(video)
    // Include Audio: the audio device picked in the Devices panel
    const audio = options.includeAudio
      ? await openAudioDevice().catch((error) => {
          throw new Error(
            `Include Audio couldn't open the audio device (${message(error)}). Pick one in the Devices panel, or turn off Recording > Include Audio to record without sound.`
          )
        })
      : null
    if (audio) tracks.push(...audio.getAudioTracks())

    const format = FORMATS.find(({ mimeType }) => MediaRecorder.isTypeSupported(mimeType))
    if (!format) throw new Error("This system can't record video.")
    const recorded = [video, ...(audio?.getAudioTracks() ?? [])]
    const recorder = new MediaRecorder(new MediaStream(recorded), {
      mimeType: format.mimeType,
      videoBitsPerSecond: 16_000_000,
      audioBitsPerSecond: 192_000
    })

    const started: Session = {
      recorder,
      tracks,
      sent: Promise.resolve(),
      clock: setInterval(() => {
        useRecordingStore.setState({ seconds: recordedSeconds(started) })
      }, 250),
      recordedMs: 0,
      since: null,
      clip: options.clipToAudio,
      audio,
      device: null,
      unwatch: null,
      sounding: false
    }
    session = started
    current = started

    recorder.ondataavailable = (event) => {
      if (event.data.size === 0) return
      const blob = event.data
      started.sent = started.sent.then(async () =>
        window.api.recording.chunk(await blob.arrayBuffer())
      )
    }
    recorder.onerror = () => void fail(started, 'The recorder stopped with an error.')
    // Closing the performance window ends the capture: stop and save what there is
    capture.track.addEventListener('ended', () => void stopRecording())

    await listen(started).catch((error) => {
      throw new Error(`Clip to Audio couldn't listen to the audio device. ${message(error)}`)
    })
    await window.api.recording.begin(format.extension)
    setPhase('paused')
    apply(started)
  } catch (error) {
    stopTracks(tracks)
    if (session) {
      clearInterval(session.clock)
      unlisten(session)
    }
    current = null
    setPhase('idle')
    await window.api.recording.failed(message(error))
  }
}

async function fail(session: Session, text: string): Promise<void> {
  if (current !== session) return
  current = null
  clearInterval(session.clock)
  unlisten(session)
  stopTracks(session.tracks)
  setPhase('idle')
  await window.api.recording.failed(text)
}

/** Recording > Stop Recording: stops, then the save dialog */
export async function stopRecording(): Promise<void> {
  const session = current
  if (!session || useRecordingStore.getState().phase === 'saving') return
  setPhase('saving')
  stopClock(session)
  clearInterval(session.clock)
  unlisten(session)
  useRecordingStore.setState({ seconds: recordedSeconds(session) })
  const { recorder } = session
  if (recorder.state !== 'inactive') {
    await new Promise<void>((resolve) => {
      recorder.addEventListener('stop', () => resolve(), { once: true })
      recorder.stop()
    })
  }
  stopTracks(session.tracks)
  await session.sent
  current = null
  try {
    await window.api.recording.finish()
  } finally {
    useRecordingStore.setState({ phase: 'idle', seconds: 0 })
  }
}

/** Listens to the Recording menu; returns the unsubscribe */
export function installRecording(): () => void {
  const unsubStart = window.api.recording.onStart(() => void startRecording())
  const unsubStop = window.api.recording.onStop(() => void stopRecording())
  const unsubOptions = window.api.recording.onOptions((next) => void optionsChanged(next))
  return () => {
    unsubStart()
    unsubStop()
    unsubOptions()
  }
}
