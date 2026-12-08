import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { masterBus } from '@renderer/graphics/masterBus'
import type { HydraState } from '@renderer/sources/hydra/store'
import type { ErrorAt } from '@renderer/sources/hydra/errorLocation'
import { compilePoem, findCalls, LayerLookup, lineKind } from './lib/compile'
import type { PoiesisState } from './store'

/**
 * Runs a line of the poem. Every line that runs goes into the log in the top right corner, and
 * the master bus runs the whole log as one chain: each line's keywords chain onto the ones before
 * (see lib/compile.ts), so a stanza builds up a line at a time. The bus fades from the old chain
 * to the new one over the layer's `fade` seconds. A line with no keywords leaves the chain as it
 * was. clear() starts the chain over from its line (the log keeps the lines before it, but they no
 * longer run). On a mistake the bus keeps what it was running, nothing is logged, and the store's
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

/**
 * The lines of the log the bus's chain is made of: from the last one with clear() in it (the log
 * keeps the lines before it, to show, but they no longer run).
 */
function chainLines(texts: string[], names: string[]): string[] {
  for (let i = texts.length - 1; i >= 0; i--) {
    try {
      if (lineKind(texts[i], names).clears) return texts.slice(i)
    } catch {
      // A line that can't be read can't have cleared
    }
  }
  return texts
}

/** A mistake running the poem; `at` is null when it isn't on a line of the poem (the log's) */
export type LineError = { message: string; at: ErrorAt | null }

export type RunOptions = {
  /** Where the line starts in the main editor (window px), for its slide into the log */
  from?: { x: number; y: number }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Runs `lines` on the master bus as one chain (no keywords: the bare program). Resolves null if
 * it ran, or the mistake and the index of the line it's on.
 */
async function runChain(
  lines: string[],
  keywords: PoiesisState['keywords'],
  fade = 0
): Promise<{ line: number; message: string; column: number } | null> {
  // The last line comes in over the fade: its keywords read their progress from the bus
  const fading = fade > 0 ? { token: masterBus.progressToken } : null
  const compiled = compilePoem(lines, keywords, findLayer, fading)
  switch (compiled.kind) {
    case 'empty':
      await masterBus.show(null, [], fade)
      return null
    case 'error':
      return { line: compiled.line, message: compiled.error.message, column: compiled.error.from }
    case 'run':
      try {
        await masterBus.show(
          compiled.picture,
          compiled.layers.map(layerCanvas),
          fade,
          compiled.blend
        )
        return null
      } catch (error) {
        const message = errorText(error)
        const line = lines.length - 1
        return { line, message, column: runtimeColumn(lines[line], message) }
      }
  }
}

/**
 * Runs `text`, the poem's line number `line` (from 1), on the end of the log's chain. Resolves
 * true if it ran (and went into the log), false on a mistake.
 */
export async function runLine(
  instanceId: string,
  line: number,
  text: string,
  { from }: RunOptions = {}
): Promise<boolean> {
  const source = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  if (!source) return false
  const { keywords, log, setLineError, logLine, fade } = source.useStore.getState()
  const fail = (message: string, column: number) => {
    setLineError({ message, at: { line, column } })
    return false
  }

  let kind: ReturnType<typeof lineKind>
  try {
    kind = lineKind(text, keywords.names)
  } catch (error) {
    return fail(errorText(error), 0)
  }
  const before = kind.clears
    ? []
    : chainLines(
        log.map((entry) => entry.text),
        keywords.names
      )
  // The change fades in over the layer's fade time
  const mistake = await runChain([...before, text], keywords, fade)
  if (mistake) {
    // A mistake in an older line of the log (say the config changed): this line can't chain on
    const message =
      mistake.line < before.length
        ? `the log's line "${before[mistake.line]}": ${mistake.message}. clear() starts over`
        : mistake.message
    return fail(message, mistake.line < before.length ? 0 : mistake.column)
  }
  setLineError(null)
  // clear() lines go into the log too: the lines before stay in it, but leave the chain
  if (text.trim()) logLine(text.trim(), { line, from })
  // The secret fontsignal(): save the zine (only as the line is entered, never on a rerun)
  if (kind.secret) void saveZine(source)
  return true
}

/**
 * Runs the log again from the start, as after a session opens. Resolves the mistake's message if
 * a line in it can't run (the bus shows the bare program then), or null.
 */
export async function rerunLog(instanceId: string): Promise<string | null> {
  const source = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  if (!source) return null
  const { keywords, log } = source.useStore.getState()
  const lines = chainLines(
    log.map((entry) => entry.text),
    keywords.names
  )
  const mistake = await runChain(lines, keywords)
  if (!mistake) return null
  masterBus.clear()
  return `the log's line "${lines[mistake.line]}": ${mistake.message}. clear() starts over`
}

/** fontsignal(): the zine's save dialog; a missing zine shows as the line's mistake */
async function saveZine(source: ActiveSource<PoiesisState>): Promise<void> {
  const result = await window.api.zine.save()
  if (!result.success && result.error)
    source.useStore.getState().setLineError({ message: result.error, at: null })
}
