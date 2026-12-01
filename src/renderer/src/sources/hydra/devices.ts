import Hydra from 'hydra-synth'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { stopDefaultCameraStreams, useDevicesStore } from '@renderer/stores/useDevicesStore'
import { HydraState } from './store'
import { evaluateShader } from './process'
import { previewFocused, usePatchPreviewStore } from './patchPreview'

/**
 * Hydra's side of the Devices panel. Every Hydra instance (layers, monitors and the hidden
 * previews) is remembered when it starts its audio, so a new microphone can restart the audio of
 * each. On a new microphone or camera, every layer that has run re-runs the patch it last ran
 * (not edits that haven't been run), so `a` and `s0.initCam()` pick up the new device.
 */

type HydraAudio = { stream?: MediaStream; context?: AudioContext; canvas?: HTMLCanvasElement }
type HydraWithAudio = {
  detectAudio: boolean
  synth: { a?: HydraAudio }
  _initAudio: () => void
}

const instances = new Set<WeakRef<HydraWithAudio>>()
const proto = (Hydra as unknown as { prototype: HydraWithAudio }).prototype
const PATCHED = Symbol.for('pomegranate.hydraAudioTracked')
const tracked = proto as HydraWithAudio & { [PATCHED]?: () => void }
// The original _initAudio, kept across hot reloads
const initAudio: () => void = tracked[PATCHED] ?? proto._initAudio
if (!tracked[PATCHED]) {
  tracked[PATCHED] = initAudio
  proto._initAudio = function (this: HydraWithAudio) {
    instances.add(new WeakRef(this))
    initAudio.call(this)
  }
}

/** Stops each Hydra instance's microphone and opens the chosen one in its place. */
function restartAudio(): void {
  for (const ref of instances) {
    const hydra = ref.deref()
    if (!hydra) {
      instances.delete(ref)
      continue
    }
    const audio = hydra.synth.a
    audio?.stream?.getTracks().forEach((track) => track.stop())
    void audio?.context?.close().catch(() => undefined)
    audio?.canvas?.remove()
    // Closed layers are parked with their audio off; they stay silent
    if (hydra.detectAudio) initAudio.call(hydra)
    else instances.delete(ref)
  }
}

/** Re-runs each layer's last evaluated patch, and the patch preview if one is showing. */
async function rerunEvaluated(): Promise<void> {
  const { active, focused } = useSourcesStore.getState()
  const layers = Object.values(active).filter(
    (source) => source.manifest.id === 'hydra'
  ) as ActiveSource<HydraState>[]
  await Promise.all(
    layers.map(async ({ instanceId, name, useStore }) => {
      const { evaluatedShader } = useStore.getState()
      if (evaluatedShader === null) return
      try {
        await evaluateShader(instanceId, evaluatedShader)
      } catch (error) {
        console.error(`[devices] ${name} failed to re-run:`, error)
      }
    })
  )
  const { instanceId, selection } = usePatchPreviewStore.getState()
  if (focused && instanceId === focused) await previewFocused(selection ?? undefined)
}

const WATCHING = Symbol.for('pomegranate.hydraWatchingDevices')
const flags = globalThis as { [WATCHING]?: () => void }
// Replace the subscription on hot reload instead of adding a second one
flags[WATCHING]?.()
flags[WATCHING] = useDevicesStore.subscribe((state, previous) => {
  const microphone = state.microphone !== previous.microphone
  const camera = state.camera !== previous.camera
  if (!microphone && !camera) return
  if (microphone) restartAudio()
  if (camera) stopDefaultCameraStreams()
  void rerunEvaluated()
})
