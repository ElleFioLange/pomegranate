import { redo, undo } from '@codemirror/commands'
import { EditorView, KeyBinding } from '@codemirror/view'

/**
 * Undo and redo for the code editors. CodeMirror keeps its own history, so these keys go to it
 * directly rather than to the browser's undo, which Edit > Redo never reached (the browser has
 * nothing of its own to redo). Mod+Shift+Z and Mod+Y both redo, on every system.
 */
export const undoKeymap: readonly KeyBinding[] = [
  { key: 'Mod-z', run: undo, preventDefault: true },
  { key: 'Mod-Shift-z', run: redo, preventDefault: true },
  { key: 'Mod-y', run: redo, preventDefault: true }
]

/**
 * Edit > Undo and Edit > Redo (the `edit:history` IPC): the focused editor's history, or the
 * browser's for a text box.
 */
export function runEditHistory(which: 'undo' | 'redo'): void {
  const active = document.activeElement
  const editor = active instanceof HTMLElement ? active.closest<HTMLElement>('.cm-editor') : null
  const view = editor ? EditorView.findFromDOM(editor) : null
  if (view) (which === 'undo' ? undo : redo)(view)
  else document.execCommand(which)
}
