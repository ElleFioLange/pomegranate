import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { masterBus } from '@renderer/graphics/masterBus'
import type { HydraState } from '@renderer/sources/hydra/store'
import type { ErrorAt } from '@renderer/sources/hydra/errorLocation'
import { compileLine, findCalls, LayerLookup } from './lib/compile'
import type { PoiesisState } from './store'

/**
 * Runs a line of the poem: its keywords go to the master bus (see lib/compile.ts). A line with
 * no keywords changes nothing. Every line that runs goes into the log in the top right corner.
 * On a mistake the bus keeps what it was running, nothing is logged, and the store's lineError
 * says where, for the editor to mark in red.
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

export type RunOptions = {
  /** The line leaves the poem once it runs (Enter), so no line in the editor is marked live */
  removesLine?: boolean
  /** Where the line starts in the main editor (window px), for its slide into the log */
  from?: { x: number; y: number }
}

/**
 * Runs `text`, the poem's line number `line` (from 1). Resolves true if it ran (and went into
 * the log), false on a mistake.
 */
export async function runLine(
  instanceId: string,
  line: number,
  text: string,
  { removesLine = false, from }: RunOptions = {}
): Promise<boolean> {
  const source = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  if (!source) return false
  const { keywords, setLineError, setLiveLine, logLine } = source.useStore.getState()
  const compiled = compileLine(text, keywords, findLayer)
  const log = (effect: 'run' | 'clear' | 'none') => {
    if (text.trim()) logLine(text.trim(), effect, { line, from })
  }

  switch (compiled.kind) {
    case 'none':
      log('none')
      return true
    case 'clear':
      masterBus.clear()
      setLineError(null)
      setLiveLine(null)
      log('clear')
      return true
    case 'error':
      setLineError({ message: compiled.error.message, at: { line, column: compiled.error.from } })
      return false
    case 'run': {
      const inputs = compiled.layers.map(layerCanvas)
      try {
        await masterBus.run(
          compiled.code,
          inputs.filter((canvas): canvas is HTMLCanvasElement => canvas !== null)
        )
        setLineError(null)
        setLiveLine(removesLine ? null : line)
        log('run')
        return true
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        setLineError({ message, at: { line, column: runtimeColumn(text, message) } })
        return false
      }
    }
  }
}
