import {
  isReadOnlyExample,
  useWorkingDirectoryStore
} from '@renderer/stores/useWorkingDirectoryStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import { focusedHydra, nameLayerAfterFile } from './openPatch'

/**
 * File > Save Patch (Cmd/Ctrl+S): writes the focused Hydra layer's patch to its file, or asks
 * where to save it if it has none yet (or it's one of a built app's examples).
 */
export async function savePatch(
  instance: ActiveSource<HydraState> | undefined = focusedHydra()
): Promise<boolean> {
  if (!instance) return false
  const { shader, shaderPath } = instance.useStore.getState()
  // An example in a built app is the app's own copy: save yours somewhere else
  if (!shaderPath || isReadOnlyExample(shaderPath)) return savePatchAs(instance)
  const result = await window.api.hydraFile.save(shader, shaderPath)
  if (result.success) nameLayerAfterFile(instance.instanceId, shaderPath)
  else console.error(result.error)
  void useWorkingDirectoryStore.getState().refresh()
  return result.success
}

/** File > Save Patch As (Cmd/Ctrl+Shift+S): saves the focused Hydra layer's patch to a new file. */
export async function savePatchAs(
  instance: ActiveSource<HydraState> | undefined = focusedHydra()
): Promise<boolean> {
  if (!instance) return false
  const result = await window.api.hydraFile.saveAs(instance.useStore.getState().shader)
  if (!result.success || !result.path) return false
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
  return true
}
