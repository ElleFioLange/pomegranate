import { EditorState, Extension, RangeSet, StateEffect, StateField } from '@codemirror/state'
import {
  Decoration,
  DecorationSet,
  EditorView,
  GutterMarker,
  gutterLineClass
} from '@codemirror/view'
import type { ErrorAt } from './errorLocation'

/**
 * Marks where the patch's error is, in red: the line turns red, its number too, and the word at the error a
 * wavy red underline, with the message on hover. Set from the layer's validation result (see
 * validate.ts and the layer store's errorAt); the marks move with edits until the next check.
 */

export const setErrorMark = StateEffect.define<{ at: ErrorAt; message: string } | null>()

const lineMark = Decoration.line({ class: 'cm-errorLine' })

// The error line's number turns red too
class ErrorGutterMarker extends GutterMarker {
  elementClass = 'cm-errorGutter'
}
const gutterMark = new ErrorGutterMarker()

function marksFor(state: EditorState, at: ErrorAt, message: string): DecorationSet {
  if (at.line < 1 || at.line > state.doc.lines) return Decoration.none
  const line = state.doc.line(at.line)
  const from = line.from + Math.min(at.column, line.length)
  // The word or symbol at the error; at the end of a line, the character before it
  let to = from
  const rest = line.text.slice(from - line.from)
  const word = /^[\w$]+/.exec(rest)?.[0] ?? (rest.trim() ? rest[0] : '')
  to = from + word.length
  const ranges = [lineMark.range(line.from)]
  if (to > from) {
    ranges.push(
      Decoration.mark({ class: 'cm-errorMark', attributes: { title: message } }).range(from, to)
    )
  } else if (from > line.from) {
    ranges.push(
      Decoration.mark({ class: 'cm-errorMark', attributes: { title: message } }).range(
        from - 1,
        from
      )
    )
  }
  return Decoration.set(ranges, true)
}

const errorMarks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    marks = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setErrorMark)) {
        marks = effect.value
          ? marksFor(transaction.state, effect.value.at, effect.value.message)
          : Decoration.none
      }
    }
    return marks
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    gutterLineClass.from(field, (marks) => {
      const lines: number[] = []
      marks.between(0, Number.MAX_SAFE_INTEGER, (from, _to, value) => {
        if (value.spec.class === 'cm-errorLine') lines.push(from)
      })
      return RangeSet.of(lines.map((from) => gutterMark.range(from)))
    })
  ]
})

export const hydraErrorMarks: Extension = [
  errorMarks,
  EditorView.theme({
    // Over the editor's own line background and the active line's
    '& .cm-line.cm-errorLine': {
      backgroundColor: '#991b1bc0 !important', // red-800
      boxShadow: 'inset 2px 0 0 #ef4444'
    },
    '.cm-errorMark': {
      backgroundColor: '#ef444466',
      textDecoration: 'underline wavy #ef4444',
      textDecorationSkipInk: 'none',
      textUnderlineOffset: '3px'
    },
    '.cm-errorMark, .cm-errorMark *': { color: '#fecaca !important' }, // red-200
    '.cm-gutterElement.cm-errorGutter': { color: '#f87171' } // red-400
  })
]
