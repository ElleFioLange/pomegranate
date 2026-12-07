import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { masterBus } from '@renderer/graphics/masterBus'
import type { HydraState } from '@renderer/sources/hydra/store'
import type { ErrorAt } from '@renderer/sources/hydra/errorLocation'
import { compileLine, findCalls, LayerLookup } from './lib/compile'
import type { PoiesisState } from './store'

/**
 * Runs a line of the poem: its keywords go to the master bus (see lib/compile.ts). A line with
 * no keywords changes nothing. On a mistake the bus keeps what it was running, and the store's
 * lineError says where, for the editor to mark in red.
 */

const hydraLayers = () =>
  Object.values(useSourcesStore.getState().active).filter(
    (source) => source.manifest.id === 'hydra'
  ) as ActiveSource<HydraState>[]

/** An open Hydra layer by name: as written first, then ignoring case */
const findLayer: LayerLookup = (name) => {
  const layers = hydraLayers()
  const wanted = name.trim()
  const layer =
    layers.find((l) => l.name === wanted) ??
    layers.find((l) => l.name.toLowerCase() === wanted.toLowerCase())
  return layer?.instanceId ?? null
}

const layerCanvas = (instanceId: string): HTMLCanvasElement | null =>
  (
    useSourcesStore.getState().active[instanceId] as ActiveSource<HydraState> | undefined
  )?.useStore.getState().canvas ?? null

/** Where on the line a failure while running points: the name it gives, or the first keyword */
function runtimeColumn(text: string, message: string): number {
  const name =
    /^([\w$]+) is not defined/.exec(message)?.[1] ?? /([\w$]+) is not a function/.exec(message)?.[1]
  if (name) {
    const at = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).exec(text)?.index
    if (at !== undefined) return at
  }
  try {
    return findCalls(text)[0]?.from ?? 0
  } catch {
    return 0
  }
}

export type LineError = { message: string; at: ErrorAt }

/** Runs `text`, the poem's line number `line` (from 1). */
export async function runLine(instanceId: string, line: number, text: string): Promise<void> {
  const source = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  if (!source) return
  const { keywords, setLineError, setLiveLine } = source.useStore.getState()
  const compiled = compileLine(text, keywords, findLayer)

  switch (compiled.kind) {
    case 'none':
      return
    case 'clear':
      masterBus.clear()
      setLineError(null)
      setLiveLine(null)
      return
    case 'error':
      setLineError({ message: compiled.error.message, at: { line, column: compiled.error.from } })
      return
    case 'run': {
      const inputs = compiled.layers.map(layerCanvas)
      try {
        await masterBus.run(
          compiled.code,
          inputs.filter((canvas): canvas is HTMLCanvasElement => canvas !== null)
        )
        setLineError(null)
        setLiveLine(line)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        setLineError({ message, at: { line, column: runtimeColumn(text, message) } })
      }
    }
  }
}
