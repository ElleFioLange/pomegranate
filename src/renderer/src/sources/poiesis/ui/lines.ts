import { EditorSelection, Line } from '@codemirror/state'
import { EditorView, KeyBinding } from '@codemirror/view'
import { insertNewline } from '@codemirror/commands'

/**
 * The Poiesis editor as a command line: Enter runs the line you're on, which leaves the poem
 * for the log in the top right corner, and the next line (if there's one below) moves up to take
 * its place. Shift+Enter is a plain new line.
 */

/** Where a line's text starts on screen (window px), for its slide into the log */
export function lineStart(view: EditorView, line: Line): { x: number; y: number } | undefined {
  const at = view.coordsAtPos(line.from, 1)
  return at ? { x: at.left, y: at.top } : undefined
}

/**
 * How Enter runs a line: `run` gets the line's number (from 1), its text and where it starts
 * on screen. It resolves true if it ran.
 */
export type RunLine = (
  line: number,
  text: string,
  from: { x: number; y: number } | undefined
) => Promise<boolean>

/** Takes a line that ran out of the poem; the cursor goes where the next line now starts */
export function removeLine(view: EditorView, from: number, text: string): void {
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

/** Runs the cursor's line and, if it ran, takes it out of the poem */
export function enterLine(view: EditorView, run: RunLine): boolean {
  const line = view.state.doc.lineAt(view.state.selection.main.head)
  if (!line.text.trim()) return insertNewline(view)
  void run(line.number, line.text, lineStart(view, line)).then((ran) => {
    if (ran) removeLine(view, line.from, line.text)
  })
  return true
}

/** Keys that run lines */
export function runKeymap(run: RunLine): KeyBinding[] {
  return [
    { key: 'Enter', run: (view) => enterLine(view, run) },
    { key: 'Shift-Enter', run: insertNewline }
  ]
}
