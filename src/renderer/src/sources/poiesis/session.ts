import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { baseName, isRecord, num, str } from '@renderer/sources/session'
import { PoiesisState, TextStyle } from './store'
import { masterBus } from '@renderer/graphics/masterBus'

const getStore = (instanceId: string) =>
  (useSourcesStore.getState().getInstance(instanceId) as ActiveSource<PoiesisState> | undefined)
    ?.useStore

/** The Poiesis layer in a .pom file: its text, its keyword config and where that config lives. */
export function serialize(instanceId: string) {
  const state = getStore(instanceId)?.getState()
  if (!state) return undefined
  const { poiesis, config, configPath, textStyle } = state
  const log = state.log.map((entry) => entry.text)
  return { poiesis, config, configPath, textStyle, log }
}

export function restore(instanceId: string, data: unknown): void {
  const useStore = getStore(instanceId)
  if (!useStore || !isRecord(data)) return
  // A session opens on the bare program; its poem runs again line by line
  masterBus.clear()
  useStore.getState().setLiveLine(null)
  useStore.getState().setLineError(null)
  const { setPoiesis, setConfig, setConfigPath, setConfigName } = useStore.getState()
  const poiesis = str(data.poiesis)
  if (poiesis !== undefined) setPoiesis(poiesis)
  // A session saved without a config keeps the starter keywords
  const config = str(data.config)
  if (config?.trim()) setConfig(config)
  const configPath = str(data.configPath) ?? null
  setConfigPath(configPath)
  setConfigName(configPath ? baseName(configPath) : 'new-config')
  // The log comes back as it was, with nothing live, since the bus starts clear
  useStore
    .getState()
    .setLog(
      Array.isArray(data.log) ? data.log.filter((t): t is string => typeof t === 'string') : []
    )
  if (isRecord(data.textStyle)) useStore.getState().setTextStyle(readTextStyle(data.textStyle))
}

/** The valid parts of a saved text style */
function readTextStyle(data: Record<string, unknown>): Partial<TextStyle> {
  const style: Partial<TextStyle> = {}
  const font = str(data.font)
  if (font) style.font = font
  const fontSize = num(data.fontSize)
  if (fontSize !== undefined && fontSize > 0) style.fontSize = fontSize
  if (data.align === 'left' || data.align === 'center' || data.align === 'right') {
    style.align = data.align
  }
  if (typeof data.background === 'boolean') style.background = data.background
  return style
}
