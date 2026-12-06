import { EditorState, Extension } from '@codemirror/state'
import { EditorView, KeyBinding } from '@codemirror/view'
import {
  codeFolding,
  foldAll,
  foldCode,
  foldGutter,
  foldService,
  unfoldAll,
  unfoldCode
} from '@codemirror/language'
import { SHORTCUTS, hint, isMac } from '@renderer/utils/shortcuts'

/**
 * Collapsible blocks in the Hydra editor. Besides what the JavaScript grammar folds ({ } blocks,
 * objects, arrays), a line folds over the lines indented under it, so a chain
 *
 *   osc(10, 0.1)
 *     .rotate(0.2)
 *     .out()
 *
 * collapses to `osc(10, 0.1)…`, and a call whose arguments run over several lines collapses to
 * `osc(…)`. A marker in the gutter folds and unfolds; so do the bracket keys (see foldKeymap).
 */

const indentOf = (text: string): number => text.match(/^\s*/)![0].length
const isBlank = (text: string): boolean => !text.trim()

/** The lines indented under this one, up to the next line back at its level or before it. */
function indentedFold(state: EditorState, lineStart: number): { from: number; to: number } | null {
  const { doc } = state
  const line = doc.lineAt(lineStart)
  if (isBlank(line.text)) return null
  const indent = indentOf(line.text)
  let last = line.number
  for (let n = line.number + 1; n <= doc.lines; n++) {
    const next = doc.line(n).text
    if (isBlank(next)) continue
    if (indentOf(next) <= indent) break
    last = n
  }
  if (last === line.number) return null
  let to = doc.line(last).to
  // A closing bracket back at this line's level joins the fold, so osc(… shows as osc(…)
  const after = last < doc.lines ? doc.line(last + 1) : null
  if (after && indentOf(after.text) === indent && /^\s*[)\]}]/.test(after.text)) {
    to = after.from + indent
  }
  return { from: line.to, to }
}

// Shown on the fold markers when hovered, like the app's other controls
function marker(open: boolean): HTMLElement {
  const span = document.createElement('span')
  span.textContent = open ? '⌄' : '›'
  const props = open
    ? hint('Fold this block', SHORTCUTS.foldBlock, [SHORTCUTS.foldAll, 'fold all'])
    : hint('Unfold this block', SHORTCUTS.unfoldBlock, [SHORTCUTS.unfoldAll, 'unfold all'])
  span.dataset.hint = props['data-hint']
  span.dataset.keys = props['data-keys']
  span.setAttribute('aria-label', props['aria-label'])
  return span
}

/** Folding for the main editor: the indent rule, the gutter and the folded block's look. */
export const hydraFolding: Extension = [
  foldService.of(indentedFold),
  codeFolding({ placeholderText: '…' }),
  foldGutter({ markerDOM: marker }),
  EditorView.theme({
    '.cm-foldGutter .cm-gutterElement': {
      color: '#78716c', // stone-500
      cursor: 'pointer',
      padding: '0 2px'
    },
    '.cm-foldGutter .cm-gutterElement:hover': { color: '#e7e5e4' },
    '.cm-foldPlaceholder': {
      backgroundColor: '#44403c', // stone-700
      border: 'none',
      color: '#e7e5e4',
      padding: '0 4px',
      margin: '0 2px',
      borderRadius: '3px'
    }
  })
]

/**
 * The bracket keys: ⌘⌥[ and ⌘⌥] fold and unfold the block at the cursor on the Mac (VS Code's
 * own), Ctrl+Shift+[ and ] elsewhere; add Shift on the Mac, or Alt elsewhere, for every block.
 */
export const foldKeymap: KeyBinding[] = [
  { key: isMac ? 'Mod-Alt-[' : 'Ctrl-Shift-[', run: foldCode, preventDefault: true },
  { key: isMac ? 'Mod-Alt-]' : 'Ctrl-Shift-]', run: unfoldCode, preventDefault: true },
  { key: isMac ? 'Mod-Alt-Shift-[' : 'Ctrl-Alt-Shift-[', run: foldAll, preventDefault: true },
  { key: isMac ? 'Mod-Alt-Shift-]' : 'Ctrl-Alt-Shift-]', run: unfoldAll, preventDefault: true }
]
