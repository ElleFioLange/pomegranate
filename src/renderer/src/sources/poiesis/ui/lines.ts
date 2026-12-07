import { EditorSelection, Line, StateEffect, StateField } from '@codemirror/state'
import { Decoration, DecorationSet, EditorView, KeyBinding } from '@codemirror/view'
import { insertNewline } from '@codemirror/commands'

/**
 * The Poiesis editor as a command line: Enter runs the line you're on, which leaves the poem
 * for the log in the top right corner; Shift+Enter is a plain new line, and Cmd+Enter (Ctrl+Enter
 * elsewhere) runs the line and leaves it where it is. A line run in place that the master bus is
 * running gets a mark at its left edge.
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

/** Where a line's text starts on screen (window px), for its slide into the log */
export function lineStart(view: EditorView, line: Line): { x: number; y: number } | undefined {
  const at = view.coordsAtPos(line.from, 1)
  return at ? { x: at.left, y: at.top } : undefined
}

/**
 * How a key runs a line: `run` gets the line's number (from 1), its text, whether the line
 * leaves the poem once it runs, and where it starts on screen. It resolves true if it ran.
 */
export type RunLine = (
  line: number,
  text: string,
  removesLine: boolean,
  from: { x: number; y: number } | undefined
) => Promise<boolean>

/** Takes a line that ran out of the poem; the cursor goes where the next line now starts */
function removeLine(view: EditorView, from: number, text: string): void {
  const doc = view.state.doc
  if (from > doc.length) return
  const line = doc.lineAt(from)
  // Typed over while it ran: leave it
  if (line.from !== from || line.text !== text) return
  // The line and its break, or just its text when it's the last line
  const to = line.number < doc.lines ? line.to + 1 : line.to
  view.dispatch({
    changes: { from: line.from, to },
    selection: EditorSelection.cursor(line.from),
    scrollIntoView: true,
    userEvent: 'delete'
  })
}

/** Keys that run lines */
export function runKeymap(run: RunLine): KeyBinding[] {
  return [
    {
      // Like a command line: the line runs and slides into the log, and the next line (if
      // there's one below) moves up to take its place
      key: 'Enter',
      run: (view) => {
        const line = view.state.doc.lineAt(view.state.selection.main.head)
        if (!line.text.trim()) return insertNewline(view)
        void run(line.number, line.text, true, lineStart(view, line)).then((ran) => {
          if (ran) removeLine(view, line.from, line.text)
        })
        return true
      }
    },
    { key: 'Shift-Enter', run: insertNewline },
    {
      // Runs the line and leaves it where it is; a copy slides into the log
      key: 'Mod-Enter',
      run: (view) => {
        const line = view.state.doc.lineAt(view.state.selection.main.head)
        void run(line.number, line.text, false, lineStart(view, line))
        return true
      },
      preventDefault: true
    }
  ]
}
