import { useDevicesStore } from '@renderer/stores/useDevicesStore'

/**
 * Recording > Clip to Audio listens to the audio device picked in the Devices panel: the
 * recording runs while there's sound and pauses once it has been quiet for a moment.
 */

/** Louder than this (dBFS, as an RMS level) counts as sound */
export const SOUND_THRESHOLD_DB = -50
/** How long it has to stay quiet before the recording pauses, so a short gap doesn't cut it */
export const QUIET_HOLD_MS = 1000
/** How often the level is read */
const INTERVAL_MS = 30

/**
 * Opens the audio device picked in the Devices panel (the system default if none), as it
 * sounds: no echo cancelling, noise suppression or automatic gain.
 */
export async function openAudioDevice(): Promise<MediaStream> {
  const { microphone } = useDevicesStore.getState()
  const audio: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: microphone ? { ...audio, deviceId: { exact: microphone } } : audio
    })
  } catch (error) {
    // The picked device is gone: the system default
    const name = (error as Error).name
    if (!microphone || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw error
    return navigator.mediaDevices.getUserMedia({ audio })
  }
}

/**
 * Calls `onChange(true)` when sound starts and `onChange(false)` once it has been quiet for
 * QUIET_HOLD_MS. It starts out quiet. Returns the function that stops listening.
 */
export function watchSound(stream: MediaStream, onChange: (sounding: boolean) => void): () => void {
  const context = new AudioContext()
  const source = context.createMediaStreamSource(stream)
  const analyser = context.createAnalyser()
  analyser.fftSize = 2048
  source.connect(analyser)
  const samples = new Float32Array(analyser.fftSize)

  let sounding = false
  let lastSound = 0
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) sum += sample * sample
    const rms = Math.sqrt(sum / samples.length)
    const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity
    const now = performance.now()
    if (db > SOUND_THRESHOLD_DB) {
      lastSound = now
      if (!sounding) {
        sounding = true
        onChange(true)
      }
    } else if (sounding && now - lastSound > QUIET_HOLD_MS) {
      sounding = false
      onChange(false)
    }
  }, INTERVAL_MS)

  return () => {
    clearInterval(timer)
    source.disconnect()
    void context.close()
  }
}
