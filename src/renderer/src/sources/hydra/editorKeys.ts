import { EditorState, Extension, StateEffect, StateField } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  KeyBinding,
  WidgetType,
  crosshairCursor,
  drawSelection,
  rectangularSelection
} from '@codemirror/view'
import { addCursorAbove, addCursorBelow } from '@codemirror/commands'
import { vscodeKeymap } from './vscodeKeys'
export { vscodeOptionKeys } from './vscodeKeys'

/**
 * The editor's VS Code keys: everything keybindings.json maps (cursor movement, selection,
 * lines, multiple cursors; see vscodeKeys.ts), then VS Code's default add-cursor keys. Placed
 * ahead of CodeMirror's defaults, so on a Mac they replace its Emacs-style Ctrl keys they reuse.
 * Cmd+D (add the next match) comes from keybindings.json too. Cmd+B sets a mark, and pressed
 * again selects from the mark to the cursor (markOrSelect).
 */
export const cursorKeymap: KeyBinding[] = [
  { key: 'Mod-b', run: markOrSelect, preventDefault: true },
  ...vscodeKeymap,
  { key: 'Mod-Alt-ArrowUp', run: addCursorAbove, preventDefault: true },
  { key: 'Mod-Alt-ArrowDown', run: addCursorBelow, preventDefault: true }
]

/**
 * Multiple cursors, as in VS Code: Alt+click adds a cursor, Alt+Shift+drag selects a column,
 * Escape goes back to one cursor. drawSelection draws every cursor and selection.
 */
export const multipleCursors: Extension = [
  EditorState.allowMultipleSelections.of(true),
  drawSelection(),
  EditorView.clickAddsSelectionRange.of((event) => event.altKey && !event.shiftKey),
  rectangularSelection({ eventFilter: (event) => event.altKey && event.shiftKey }),
  crosshairCursor({ key: 'Alt' })
]

/** Sets (a position) or takes away (null) the Cmd+B mark */
const setMark = StateEffect.define<number | null>()

/** The Cmd+B mark: where the selection will start. It moves with edits around it. */
const markField = StateField.define<number | null>({
  create: () => null,
  update(mark, transaction) {
    for (const effect of transaction.effects) if (effect.is(setMark)) return effect.value
    return mark === null ? null : transaction.changes.mapPos(mark)
  },
  // A thin red bar where the mark is
  provide: (field) =>
    EditorView.decorations.from(field, (mark) =>
      mark === null
        ? Decoration.none
        : Decoration.set(Decoration.widget({ widget: new MarkWidget(), side: -1 }).range(mark))
    )
})

class MarkWidget extends WidgetType {
  eq(): boolean {
    return true
  }
  toDOM(): HTMLElement {
    const bar = document.createElement('span')
    bar.className = 'cm-selection-mark'
    bar.setAttribute('aria-label', 'Selection mark')
    return bar
  }
  ignoreEvent(): boolean {
    return true
  }
}

const markTheme = EditorView.baseTheme({
  '.cm-selection-mark': {
    display: 'inline-block',
    width: '0',
    height: '1.1em',
    verticalAlign: 'text-bottom',
    borderLeft: '2px solid var(--color-highlight, #b5163e)',
    marginRight: '-2px'
  }
})

/**
 * Cmd+B: the first press sets a mark at the cursor; the second selects from the mark to the
 * cursor and takes the mark away. The mark's state joins the editor the first time it's used.
 */
export function markOrSelect(view: EditorView): boolean {
  if (view.state.field(markField, false) === undefined)
    view.dispatch({ effects: StateEffect.appendConfig.of([markField, markTheme]) })
  const mark = view.state.field(markField)
  const head = view.state.selection.main.head
  if (mark === null) {
    view.dispatch({ effects: setMark.of(head) })
    return true
  }
  view.dispatch({
    selection: { anchor: mark, head },
    effects: setMark.of(null),
    scrollIntoView: true
  })
  return true
}
