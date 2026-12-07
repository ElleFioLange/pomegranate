import { EditorSelection, StateEffect, StateField } from '@codemirror/state'
import { Decoration, DecorationSet, EditorView, KeyBinding } from '@codemirror/view'
import { insertNewline } from '@codemirror/commands'

/**
 * The Poiesis editor as a command line: Enter runs the line you're on and starts a new one
 * below it, Shift+Enter is a plain new line, and Cmd+Enter (Ctrl+Enter elsewhere) runs the line
 * again where it is. The line the master bus is running gets a mark at its left edge.
 */

export const setLiveLine = StateEffect.define<number | null>()

const liveMark = Decoration.line({ class: 'cm-liveLine' })

const liveLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    marks = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setLiveLine)) continue
      const line = effect.value
      marks =
        line === null || line < 1 || line > transaction.state.doc.lines
          ? Decoration.none
          : Decoration.set([liveMark.range(transaction.state.doc.line(line).from)])
    }
    return marks
  },
  provide: (field) => EditorView.decorations.from(field)
})

export const poiesisLines = [
  liveLine,
  EditorView.theme({
    '.cm-line.cm-liveLine': { boxShadow: 'inset 3px 0 0 #e11d48' } // rose-600
  })
]

/** Keys that run lines; `run` gets the line's number (from 1) and text */
export function runKeymap(run: (line: number, text: string) => void): KeyBinding[] {
  const runHere = (view: EditorView) => {
    const line = view.state.doc.lineAt(view.state.selection.main.head)
    run(line.number, line.text)
    return line
  }
  return [
    {
      key: 'Enter',
      run: (view) => {
        const line = runHere(view)
        // Like a terminal: the next line starts below, wherever the cursor was on this one
        view.dispatch({
          changes: { from: line.to, insert: '\n' },
          selection: EditorSelection.cursor(line.to + 1),
          scrollIntoView: true,
          userEvent: 'input'
        })
        return true
      }
    },
    { key: 'Shift-Enter', run: insertNewline },
    {
      key: 'Mod-Enter',
      run: (view) => {
        runHere(view)
        return true
      },
      preventDefault: true
    }
  ]
}
