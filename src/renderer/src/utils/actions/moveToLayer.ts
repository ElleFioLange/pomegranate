import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import { editorView } from '@renderer/sources/hydra/editorViews'
import { evaluate, once } from './run'

/**
 * The code a new layer gets from a selection. A chain that draws nowhere, like osc(10).kaleid(),
 * gets .out(). Code that only draws to other outputs, like .out(o1), gets render(o1), since a
 * layer shows o0. Anything that already calls render() is left as it is.
 */
export function layerCode(selection: string): string {
  const code = selection.trim()
  if (/\brender\s*\(/.test(code)) return code + '\n'
  const outputs = [...code.matchAll(/\.out\s*\(\s*(o\d)?\s*\)/g)].map((match) => match[1] ?? 'o0')
  if (!outputs.length) return code.replace(/[;\s]+$/, '') + '\n  .out()\n'
  if (outputs.includes('o0')) return code + '\n'
  return `${code}\nrender(${outputs[0]})\n`
}

/**
 * Move to New Layer (Cmd/Ctrl+Shift+N): the focused patch's selection, or the line the cursor is
 * on, moves into a new Hydra layer, which runs it at once. The original patch loses that text as
 * one edit but isn't run again, so what it draws stays as it was until you run it, and it stays
 * focused. Whole lines take their line break with them. Cmd+Z puts the text back, as it does after
 * Format Patch (the new layer stays; close it with its tab).
 */
export function moveSelectionToLayer(): string | null {
  if (!once('moveToLayer')) return null
  const { focused, active, loadSource, setFocused } = useSourcesStore.getState()
  const source = focused ? active[focused] : undefined
  if (source?.manifest.id !== 'hydra' || !focused) return null
  const view = editorView(focused)
  if (!view) return null

  const { state } = view
  const range = state.selection.main
  let from = range.from
  let to = range.to
  if (range.empty) {
    const line = state.doc.lineAt(range.head)
    from = line.from
    to = line.to
  }
  const text = state.sliceDoc(from, to)
  if (!text.trim()) return null

  // A selection of whole lines takes its line break too, so no blank line is left behind
  const startsLine = from === state.doc.lineAt(from).from
  const endsLine = to === state.doc.lineAt(to).to
  if (startsLine && endsLine) {
    if (to < state.doc.length) to += 1
    else if (from > 0) from -= 1
  }

  const instanceId = loadSource('hydra')
  if (!instanceId) return null
  // A new layer takes the focus; keep the one being edited in front instead
  setFocused(focused)
  const layer = useSourcesStore.getState().active[instanceId] as ActiveSource<HydraState>
  layer.useStore.getState().setShader(layerCode(text))

  view.dispatch({
    changes: { from, to, insert: '' },
    selection: { anchor: from },
    userEvent: 'delete.cut'
  })
  // The original keeps the edited text but isn't run; the new layer runs right away
  void evaluate(layer)
  return instanceId
}
