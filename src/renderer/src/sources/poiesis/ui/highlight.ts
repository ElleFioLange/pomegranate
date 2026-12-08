import { RangeSetBuilder, type Extension } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from '@codemirror/view'
import { keywordSpans } from '../lib/compile'
import { TAG_OPEN } from '../lib/tags'

/**
 * How the poem looks in the Poiesis editor, as on the release page: the words that run as
 * keywords in pomegranate red (numbers stay plain), and a blinking red block for the cursor.
 */

/** The pomegranate red (`--color-highlight` in main.css) */
export const KEYWORD_COLOR = 'var(--color-highlight)'
/** The caret's blink, as on the release page */
export const BLINK_MS = 1100

const keywordMark = Decoration.mark({ class: 'cm-poiesis-keyword' })

/** Colours the visible lines' keywords; `names` gives the config's keywords as they are now */
function keywordColours(names: () => string[]): Extension {
  const build = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>()
    const keywords = names()
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to; ) {
        const line = view.state.doc.lineAt(pos)
        const spans = keywordSpans(line.text, keywords).sort((a, b) => a.from - b.from)
        let last = -1
        for (const span of spans) {
          if (span.from < last || span.to <= span.from) continue
          builder.add(line.from + span.from, line.from + span.to, keywordMark)
          last = span.to
        }
        pos = line.to + 1
      }
    }
    return builder.finish()
  }
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = build(view)
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) this.decorations = build(update.view)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
}

/** The caret at the end of a line (or before a hidden tag), where there's no letter to sit on */
class CaretWidget extends WidgetType {
  constructor(readonly phase: string) {
    super()
  }
  eq(other: CaretWidget) {
    return other.phase === this.phase
  }
  toDOM() {
    const span = document.createElement('span')
    span.className = `cm-poiesis-caret cm-poiesis-caret-end ${this.phase}`
    span.setAttribute('aria-hidden', 'true')
    return span
  }
}

/**
 * A block caret on the letter after the cursor, blinking, while the editor has the focus. Each
 * move starts the blink again (the two phases swap animations), so it shows while you type.
 */
function blockCaret(): Extension {
  let phase = 'cm-poiesis-blink-a'
  const build = (view: EditorView): DecorationSet => {
    if (!view.hasFocus) return Decoration.none
    const head = view.state.selection.main.head
    const line = view.state.doc.lineAt(head)
    const next = view.state.sliceDoc(head, Math.min(head + 2, line.to))
    if (head >= line.to || next.startsWith(TAG_OPEN)) {
      return Decoration.set([
        Decoration.widget({ widget: new CaretWidget(phase), side: 1 }).range(head)
      ])
    }
    // One letter (two code units for a surrogate pair)
    const length = /[\uD800-\uDBFF]/.test(next[0]) ? 2 : 1
    return Decoration.set([
      Decoration.mark({ class: `cm-poiesis-caret ${phase}` }).range(head, head + length)
    ])
  }
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = build(view)
      }
      update(update: ViewUpdate) {
        if (update.selectionSet || update.docChanged) {
          phase = phase === 'cm-poiesis-blink-a' ? 'cm-poiesis-blink-b' : 'cm-poiesis-blink-a'
        }
        if (update.selectionSet || update.docChanged || update.focusChanged) {
          this.decorations = build(update.view)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
}

const theme = EditorView.baseTheme({
  '.cm-content': { caretColor: 'transparent' },
  '.cm-poiesis-keyword': { color: KEYWORD_COLOR },
  // The letter under the block shows light, a keyword's too
  '.cm-poiesis-caret, .cm-poiesis-caret .cm-poiesis-keyword, .cm-poiesis-keyword .cm-poiesis-caret':
    { backgroundColor: KEYWORD_COLOR, color: '#fafaf9' },
  '.cm-poiesis-caret-end': {
    display: 'inline-block',
    width: '0.55em',
    height: '1.05em',
    verticalAlign: '-0.15em'
  },
  '.cm-poiesis-blink-a': { animation: `cm-poiesis-blink-a ${BLINK_MS}ms steps(1) infinite` },
  '.cm-poiesis-blink-b': { animation: `cm-poiesis-blink-b ${BLINK_MS}ms steps(1) infinite` },
  '@keyframes cm-poiesis-blink-a': { '50%': { backgroundColor: 'transparent' } },
  '@keyframes cm-poiesis-blink-b': { '50%': { backgroundColor: 'transparent' } }
})

/** Keyword colours and the block caret, for the Poiesis editor */
export function poemLook(names: () => string[]): Extension {
  return [keywordColours(names), blockCaret(), theme]
}
