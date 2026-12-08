import { formatWithCursor, format } from 'prettier/standalone'
import type { Options } from 'prettier'
import { EditorView } from '@codemirror/view'
import babel from 'prettier/plugins/babel'
import estree from 'prettier/plugins/estree'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from './store'
import { editorView } from './editorViews'
import { homeEditor } from '@renderer/stores/editorRegistry'
import type { PoiesisState } from '@renderer/sources/poiesis/store'
import { fillEmptyArgs } from './emptyArgs'
import { withChainsSplit } from './chains'
import { ErrorAt, syntaxErrorAt } from './errorLocation'

// Stands in for an empty argument, like the first two in osc(, , 0.5), while Prettier reads the
// code, since JavaScript has no empty arguments; it's taken out again afterwards.
const EMPTY = '__emptyArgument__'

// The repo's own Prettier style, so patches in the working folder read like the code around them
const OPTIONS: Options = {
  parser: 'babel',
  plugins: [babel, estree],
  singleQuote: true,
  semi: false,
  printWidth: 80,
  trailingComma: 'none'
}

/**
 * Formats patch code with Prettier, then puts each command of a chain on its own line (see
 * chains.ts). Returns null when it can't be parsed, so it's left as is.
 */
export async function formatCode(
  code: string,
  cursorOffset = 0
): Promise<{ formatted: string; cursorOffset: number } | null> {
  if (!code.trim()) return null
  const { code: filled, inserted } = fillEmptyArgs(code, EMPTY)
  const before = inserted.filter((at) => at < cursorOffset).length
  let result: { formatted: string; cursorOffset: number }
  try {
    result = await formatWithCursor(filled, {
      ...OPTIONS,
      cursorOffset: cursorOffset + before * EMPTY.length
    })
  } catch {
    return null
  }
  result = withChainsSplit(result.formatted, result.cursorOffset)
  if (!inserted.length) return result
  // Take the stand-ins out again, moving the cursor back past those before it
  const parts = result.formatted.split(EMPTY)
  let cursor = result.cursorOffset
  let at = 0
  for (const part of parts.slice(0, -1)) {
    at += part.length
    if (at >= result.cursorOffset) break
    cursor -= Math.min(EMPTY.length, result.cursorOffset - at)
    at += EMPTY.length
  }
  return { formatted: parts.join(''), cursorOffset: Math.max(0, cursor) }
}

/** The parser's message for code that doesn't parse, with where it stopped, or null. */
export async function syntaxError(
  code: string
): Promise<{ message: string; at: ErrorAt | null } | null> {
  const { code: filled, inserted } = fillEmptyArgs(code)
  try {
    await format(filled, OPTIONS)
    return null
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { message: message.split('\n')[0], at: syntaxErrorAt(error, code, inserted) }
  }
}

/**
 * The position to keep at the same height through a format, and how far below the editor's top
 * edge it shows: the cursor when it's on screen, otherwise the start of the top line showing.
 */
function screenAnchor(view: EditorView, head: number): { pos: number; offset: number } {
  const box = view.scrollDOM.getBoundingClientRect()
  const cursor = view.coordsAtPos(head)
  if (cursor && cursor.top >= box.top && cursor.bottom <= box.bottom) {
    const line = view.lineBlockAt(head)
    return { pos: head, offset: Math.max(0, line.top + view.documentTop - box.top) }
  }
  const top = view.lineBlockAtHeight(box.top - view.documentTop)
  return { pos: top.from, offset: Math.max(0, top.top + view.documentTop - box.top) }
}

/**
 * Formats a Hydra layer's patch in place. In its open editor the change is one undoable step and
 * the cursor stays on the same code, at the same height on screen; otherwise the layer's stored text is replaced. Code with a
 * syntax error is left alone.
 */
export async function formatLayer(instanceId: string): Promise<void> {
  const layer = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<HydraState>
    | undefined
  if (layer?.manifest.id !== 'hydra') return

  const view = editorView(instanceId)
  if (view) {
    await formatView(view)
    return
  }

  const { shader, setShader } = layer.useStore.getState()
  const result = await formatCode(shader)
  if (result && result.formatted !== shader && layer.useStore.getState().shader === shader) {
    setShader(result.formatted)
  }
}

/**
 * Formats an editor's code in place, as one undoable step, keeping the cursor on the same code at
 * the same height on screen. Code with a syntax error is left alone.
 */
export async function formatView(view: EditorView): Promise<void> {
  const before = view.state.doc.toString()
  const head = view.state.selection.main.head
  // What stays put on screen: the cursor's line if it shows, else the top line showing
  const anchor = screenAnchor(view, head)
  const result = await formatCode(before, head)
  const moved = anchor.pos === head ? result : await formatCode(before, anchor.pos)
  // Skip if it didn't parse, changed nothing, or was edited while formatting
  if (!result || !moved || result.formatted === before || view.state.doc.toString() !== before)
    return
  const length = result.formatted.length
  view.dispatch({
    changes: { from: 0, to: before.length, insert: result.formatted },
    selection: { anchor: Math.min(result.cursorOffset, length) },
    // Replacing the whole text would scroll to the top; keep that line where it was instead
    effects: EditorView.scrollIntoView(Math.min(moved.cursorOffset, length), {
      y: 'start',
      yMargin: anchor.offset
    }),
    userEvent: 'input.format'
  })
}

/**
 * Format Patch (Cmd/Ctrl+F): formats the focused layer's patch, or a Poiesis layer's config while
 * it shows (its main editor then).
 */
export function formatFocused(): Promise<void> {
  const { focused, active } = useSourcesStore.getState()
  if (!focused) return Promise.resolve()
  const layer = active[focused]
  if (layer?.manifest.id === 'poiesis') {
    const state = (layer as unknown as ActiveSource<PoiesisState>).useStore.getState()
    const view = homeEditor(focused)
    return state.openSurface === 'config' && view ? formatView(view) : Promise.resolve()
  }
  return formatLayer(focused)
}
