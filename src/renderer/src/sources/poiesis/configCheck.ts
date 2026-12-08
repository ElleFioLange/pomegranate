import { syntaxTree } from '@codemirror/language'
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view'
import { checkPatch } from '@renderer/sources/hydra/validate'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from './store'

/**
 * The Poiesis config editor's own checks and colours, beside the Hydra editor's (see
 * config/Editor.tsx): `program` and `progress` in colours of their own, and a check that runs
 * each keyword once typing pauses, so a keyword that won't run is marked like a Hydra mistake.
 */

/** Colours of their own for the config's two built-in words */
export const PROGRAM_COLOR = '#fb923c' // orange-400
export const PROGRESS_COLOR = '#e879f9' // fuchsia-400

const programMark = Decoration.mark({ class: 'cm-poiesis-program' })
const progressMark = Decoration.mark({ class: 'cm-poiesis-progress' })

function builtInMarks(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== 'VariableName') return
        const word = view.state.sliceDoc(node.from, node.to)
        if (word === 'program') builder.add(node.from, node.to, programMark)
        else if (word === 'progress') builder.add(node.from, node.to, progressMark)
      }
    })
  }
  return builder.finish()
}

/** program and progress in their own colours (bold, so they stand out from other names) */
export const builtInWords = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = builtInMarks(view)
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.transactions.length)
          this.decorations = builtInMarks(update.view)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  ),
  EditorView.theme({
    '.cm-poiesis-program, .cm-poiesis-program *': {
      color: `${PROGRAM_COLOR} !important`,
      fontWeight: 'bold'
    },
    '.cm-poiesis-progress, .cm-poiesis-progress *': {
      color: `${PROGRESS_COLOR} !important`,
      fontWeight: 'bold'
    }
  })
]

const DEBOUNCE_MS = 500
const timers = new Map<string, number>()
const tokens = new Map<string, number>()

/** The line (from 1) a keyword is declared on, for its mark */
function declaredOn(config: string, name: string): number {
  const pattern = new RegExp(
    `export\\s+(?:async\\s+)?(?:function\\s*\\*?\\s*${name}\\b|(?:const|let|var)\\s+[^;]*?\\b${name}\\s*=)`
  )
  const match = pattern.exec(config)
  return match ? config.slice(0, match.index).split('\n').length : 1
}

/**
 * Runs each keyword of a Poiesis layer's config once (on a stand-in picture, with its defaults)
 * and records the first that won't run on the layer, or clears it. A config that doesn't read is
 * already marked (readKeywords).
 */
export async function checkConfig(instanceId: string): Promise<void> {
  window.clearTimeout(timers.get(instanceId))
  const layer = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  if (!layer || layer.manifest.id !== 'poiesis') return
  const token = (tokens.get(instanceId) ?? 0) + 1
  tokens.set(instanceId, token)
  const { config, keywords, isValid } = layer.useStore.getState()
  if (!isValid) return
  let problem: { message: string; at: { line: number; column: number } | null } | null = null
  for (const name of keywords.names) {
    const error = await checkPatch(`${keywords.code}\n__kw.${name}(() => src(s0), () => 1).out(o0)`)
    if (error) {
      problem = {
        // In the config's own words, not the code it was rewritten to
        message: `${name}: ${error.message.replace(/__input\([^)]*\)/g, 'program').replace(/__progress\([^)]*\)/g, 'progress')}`,
        at: { line: declaredOn(config, name), column: 0 }
      }
      break
    }
  }
  // A newer check has started, or the config changed meanwhile
  const now = layer.useStore.getState()
  if (tokens.get(instanceId) !== token || now.config !== config || !now.isValid) return
  now.setCheckError(problem)
}

/** checkConfig once typing pauses */
export function scheduleConfigCheck(instanceId: string): void {
  window.clearTimeout(timers.get(instanceId))
  timers.set(
    instanceId,
    window.setTimeout(() => void checkConfig(instanceId), DEBOUNCE_MS)
  )
}
