import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { microphoneLabel, useDevicesStore } from '@renderer/stores/useDevicesStore'
import type { PoiesisState } from '../store'

/**
 * Poiesis's side of the Devices panel. Poiesis captures audio in the main process (audify), whose
 * devices aren't the browser's, so the chosen microphone is matched to one by name.
 */

/** "MacBook Pro Microphone (Built-in)" → "macbook pro microphone" */
function plainName(name: string): string {
  return name
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/^.*?:\s*/, '')
    .trim()
    .toLowerCase()
}

/** The audify device for the chosen microphone, or undefined for the default input. */
export async function chosenAudifyDevice(): Promise<string | undefined> {
  const { microphone, microphones, refresh } = useDevicesStore.getState()
  if (microphone && microphones.length === 0) await refresh()
  const label = microphoneLabel()
  if (!label) return undefined
  const wanted = plainName(label)
  const devices = await window.api.audio.listDevices()
  const match =
    devices.find((d) => plainName(d.name) === wanted) ??
    devices.find((d) => d.name.toLowerCase().includes(wanted))
  if (!match) console.warn(`[devices] No audio capture device matches "${label}"; using default`)
  return match?.id
}

const WATCHING = Symbol.for('pomegranate.poiesisWatchingDevices')
const flags = globalThis as { [WATCHING]?: () => void }
// Replace the subscription on hot reload instead of adding a second one
flags[WATCHING]?.()
flags[WATCHING] = useDevicesStore.subscribe((state, previous) => {
  if (state.microphone === previous.microphone) return
  const poiesis = Object.values(useSourcesStore.getState().active).find(
    (source) => source.manifest.id === 'poiesis'
  ) as ActiveSource<PoiesisState> | undefined
  const audioManager = poiesis?.useStore.getState().audioManager
  if (!audioManager) return
  void chosenAudifyDevice()
    .then((deviceId) => audioManager.switchDevice(deviceId))
    .catch((error) => console.error('[devices] Poiesis could not switch microphone:', error))
})
