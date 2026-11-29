import { create } from 'zustand'

/**
 * The microphone and camera patches use, picked in the Devices panel. null means the system
 * default. The choice is kept in localStorage.
 *
 * `installDeviceDefaults()` routes requests that don't name a device (Hydra's audio and a plain
 * `s0.initCam()`) to the chosen ones. Sources react to a change themselves by subscribing to this
 * store (see sources/hydra/devices.ts and sources/poiesis/audio/devices.ts).
 */

export type DeviceOption = { deviceId: string; label: string }

const STORAGE_KEYS = {
  microphone: 'pomegranate.microphone',
  camera: 'pomegranate.camera'
} as const

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Not saved; the choice still holds for this run
  }
}

interface DevicesState {
  microphones: DeviceOption[]
  cameras: DeviceOption[]
  /** Chosen microphone's deviceId, or null for the system default */
  microphone: string | null
  /** Chosen camera's deviceId, or null for the system default */
  camera: string | null
  /** Re-lists the devices (on mount and whenever one is plugged in or out) */
  refresh: () => Promise<void>
  setMicrophone: (deviceId: string | null) => void
  setCamera: (deviceId: string | null) => void
}

// Chromium lists these alongside the real devices; "system default" covers them
const PSEUDO_DEVICES = new Set(['default', 'communications'])

export const useDevicesStore = create<DevicesState>((set, get) => ({
  microphones: [],
  cameras: [],
  microphone: stored(STORAGE_KEYS.microphone),
  camera: stored(STORAGE_KEYS.camera),

  refresh: async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const devices = await navigator.mediaDevices.enumerateDevices()
    const options = (kind: MediaDeviceKind, fallback: string): DeviceOption[] =>
      devices
        .filter((d) => d.kind === kind && d.deviceId && !PSEUDO_DEVICES.has(d.deviceId))
        .map((d, index) => ({ deviceId: d.deviceId, label: d.label || `${fallback} ${index + 1}` }))
    set({
      microphones: options('audioinput', 'microphone'),
      cameras: options('videoinput', 'camera')
    })
  },

  setMicrophone: (microphone) => {
    if (microphone === get().microphone) return
    store(STORAGE_KEYS.microphone, microphone)
    set({ microphone })
  },

  setCamera: (camera) => {
    if (camera === get().camera) return
    store(STORAGE_KEYS.camera, camera)
    set({ camera })
  }
}))

/** The chosen microphone's label, or null for the system default (or if it isn't listed) */
export function microphoneLabel(): string | null {
  const { microphone, microphones } = useDevicesStore.getState()
  return microphones.find((d) => d.deviceId === microphone)?.label ?? null
}

// Camera streams opened on the chosen camera by a plain request, stopped when the camera changes
const defaultCameraStreams = new Set<MediaStream>()

/** Stops every camera stream that followed the Devices panel's choice. */
export function stopDefaultCameraStreams(): void {
  for (const stream of defaultCameraStreams) stream.getVideoTracks().forEach((t) => t.stop())
  defaultCameraStreams.clear()
}

let installed = false

/**
 * Makes `getUserMedia({ audio: true })` and `getUserMedia({ video: true })` use the chosen
 * microphone and camera. Requests for a specific device (e.g. `s0.initCam(1)`) are left alone.
 * If the chosen device is gone, the system default is used.
 */
export function installDeviceDefaults(): void {
  const media = navigator.mediaDevices
  if (installed || !media?.getUserMedia) return
  installed = true
  const getUserMedia = media.getUserMedia.bind(media)

  media.getUserMedia = async (constraints: MediaStreamConstraints = {}) => {
    const { microphone, camera } = useDevicesStore.getState()
    const chosen = { ...constraints }
    if (constraints.audio === true && microphone) chosen.audio = { deviceId: { exact: microphone } }
    const followsCamera = constraints.video === true
    if (followsCamera && camera) chosen.video = { deviceId: { exact: camera } }

    let stream: MediaStream
    try {
      stream = await getUserMedia(chosen)
    } catch (error) {
      const name = (error as Error).name
      if (chosen.audio === constraints.audio && chosen.video === constraints.video) throw error
      if (name !== 'OverconstrainedError' && name !== 'NotFoundError') throw error
      stream = await getUserMedia(constraints)
    }
    if (followsCamera) defaultCameraStreams.add(stream)
    return stream
  }
}
