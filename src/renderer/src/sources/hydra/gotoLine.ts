import { gotoLine } from '@codemirror/search'
import { EditorView, KeyBinding } from '@codemirror/view'
import { EDITOR_CTRL } from '@renderer/utils/shortcuts'

/**
 * Go to line: a small box under the editor takes a line number (or line:column) and Enter.
 * Ctrl+G on the Mac, Alt+G elsewhere (Ctrl+G is Toggle Patch Graphics there). The Hydra editor
 * and the Poiesis config editor both have it.
 */
export const gotoLineKey: KeyBinding = { key: `${EDITOR_CTRL}-g`, run: gotoLine }

/** The go-to-line box, in the editors' colours */
export const gotoLineTheme = EditorView.theme({
  '.cm-panels': {
    backgroundColor: '#1c1917e0', // stone-900
    color: '#e7e5e4',
    fontFamily: 'Monaspace Neon',
    fontSize: '12px'
  },
  '.cm-panels-bottom': {
    borderTop: '1px solid #44403c' // stone-700
  },
  '.cm-panel.cm-gotoLine': {
    padding: '4px 8px'
  },
  '.cm-panel.cm-gotoLine input': {
    backgroundColor: '#292524', // stone-800
    border: '1px solid #57534e', // stone-600
    color: '#fafaf9',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    margin: '0 6px',
    padding: '1px 4px',
    outline: 'none'
  },
  '.cm-panel.cm-gotoLine button': {
    backgroundColor: '#292524',
    backgroundImage: 'none',
    border: '1px solid #57534e',
    color: '#e7e5e4',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    padding: '1px 6px'
  }
})
