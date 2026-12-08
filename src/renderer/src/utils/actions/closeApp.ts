import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { usePerformanceStore } from '@renderer/stores/usePerformanceStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import { savePatch } from './savePatch'

/**
 * Hydra layers whose patch differs from its file, or that have code and no file yet, in tab
 * order. A file that can't be read counts as unsaved.
 */
export async function unsavedPatches(): Promise<ActiveSource<HydraState>[]> {
  const layers = Object.values(useSourcesStore.getState().active).filter(
    (source) => source.manifest.id === 'hydra'
  ) as ActiveSource<HydraState>[]
  const unsaved = await Promise.all(
    layers.map(async (layer) => {
      const { shader, shaderPath } = layer.useStore.getState()
      if (!shaderPath) return shader.trim() !== ''
      const file = await window.api.hydraFile.read(shaderPath)
      return !file.success || file.content !== shader
    })
  )
  return layers.filter((_, i) => unsaved[i])
}

let busy = false

/**
 * The window's close button, Cmd+Q or Reload (`app:close-requested`). The close button leaves the
 * full preview when it's showing. Otherwise unsaved patches get Save / Don't Save / Cancel; saving goes
 * through each layer in turn (a patch with no file asks where, with its layer showing), and
 * cancelling any save keeps the app open.
 */
export async function requestClose({
  quitting,
  reloading = false
}: {
  quitting: boolean
  reloading?: boolean
}): Promise<void> {
  if (busy) return
  const performance = usePerformanceStore.getState()
  if (!quitting && !reloading && performance.fullPreview) {
    performance.setFullPreview(false)
    return
  }
  busy = true
  try {
    const unsaved = await unsavedPatches()
    if (unsaved.length) {
      const answer = await window.api.appClose.askSave(
        unsaved.map((layer) => layer.name),
        reloading
      )
      if (answer === 'cancel') return
      if (answer === 'save') {
        for (const layer of unsaved) {
          if (!layer.useStore.getState().shaderPath) {
            useSourcesStore.getState().setFocused(layer.instanceId)
          }
          if (!(await savePatch(layer))) return
        }
      }
    }
    if (reloading) window.api.appClose.reload()
    else window.api.appClose.close(quitting)
  } finally {
    busy = false
  }
}
