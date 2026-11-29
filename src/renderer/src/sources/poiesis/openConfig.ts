import { ActiveSource } from '@renderer/sources/types'
import { useConfigDirectoryStore } from '@renderer/stores/useWorkingDirectoryStore'
import type { PoiesisState } from './store'

/** Reads a .yaml config into the Poiesis layer. Returns whether it opened. */
export async function openConfigFile(
  instance: ActiveSource<PoiesisState>,
  path: string
): Promise<boolean> {
  const { success, content, error } = await window.api.config.read(path)
  if (success && content !== undefined)
    return instance.useStore.getState().loadConfig(content, path)
  console.error(error)
  void useConfigDirectoryStore.getState().refresh()
  return false
}

/**
 * Asks for a config anywhere and opens it. One from outside the config folder is added to the
 * browser's list for this session; the folder stays the same.
 */
export async function openConfigFromAnywhere(
  instance: ActiveSource<PoiesisState>
): Promise<boolean> {
  const path = await instance.useStore.getState().openConfig()
  if (!path) return false
  useConfigDirectoryStore.getState().addExtraFile(path)
  return true
}
