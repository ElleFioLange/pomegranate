import { useWorkingDirectoryStore } from '@renderer/stores/useWorkingDirectoryStore'
import { focusedHydra, nameLayerAfterFile } from './openPatch'

/**
 * File > Save Patch (Cmd/Ctrl+S): writes the focused Hydra layer's patch to its file, or asks
 * where to save it if it has none yet.
 */
export async function savePatch(): Promise<void> {
  const instance = focusedHydra()
  if (!instance) return
  const { shader, shaderPath } = instance.useStore.getState()
  if (!shaderPath) return savePatchAs()
  const result = await window.api.hydraFile.save(shader, shaderPath)
  if (result.success) nameLayerAfterFile(instance.instanceId, shaderPath)
  else console.error(result.error)
  void useWorkingDirectoryStore.getState().refresh()
}

/** File > Save Patch As (Cmd/Ctrl+Shift+S): saves the focused Hydra layer's patch to a new file. */
export async function savePatchAs(): Promise<void> {
  const instance = focusedHydra()
  if (!instance) return
  const result = await window.api.hydraFile.saveAs(instance.useStore.getState().shader)
  if (!result.success || !result.path) return
  const { setShaderPath, setShaderName } = instance.useStore.getState()
  setShaderPath(result.path)
  setShaderName(
    result.path
      .split(/[\\/]/)
      .at(-1)
      ?.replace(/\.[^.]+$/, '') ?? result.path
  )
  nameLayerAfterFile(instance.instanceId, result.path)
  void useWorkingDirectoryStore.getState().refresh()
}
