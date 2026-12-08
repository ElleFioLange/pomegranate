import {
  autocompletion,
  Completion,
  CompletionContext,
  CompletionResult,
  acceptCompletion,
  moveCompletionSelection,
  pickedCompletion,
  startCompletion
} from '@codemirror/autocomplete'
import { Extension, Prec, RangeSetBuilder } from '@codemirror/state'
import {
  Decoration,
  DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  ViewUpdate
} from '@codemirror/view'
import { EDITOR_CTRL } from '@renderer/utils/shortcuts'
import { rankKeywords } from '../lib/fuzzy'
import { NAME, TAG_CLOSE, TAG_OPEN, TAGGED } from '../lib/tags'

/**
 * Tagging words in the poem with keywords. Typing ( after a word opens a list of every keyword,
 * closest to the word first (lib/fuzzy.ts); typing filters it, Ctrl+N and Ctrl+P (Alt off the Mac)
 * or the arrows move, Enter or Tab picks, Escape closes. Picking tags the word: river( becomes
 * river⟨drift⟩( in the text (lib/tags.ts), which runs as drift(. The tag is hidden here and drawn
 * as the keyword above the word; backspacing into it takes it off.
 */

/** A word, any tag it has, its bracket, and what's typed after the bracket so far */
const BEFORE = new RegExp(`(${NAME})(${TAG_OPEN}${NAME}${TAG_CLOSE})?\\(([\\w$]*)$`)

/** Puts `keyword` on the word whose bracket opens just before `from`, dropping the typed search */
function tagWith(keyword: string) {
  return (view: EditorView, completion: Completion, from: number, to: number) => {
    const open = from - 1
    const before = view.state.sliceDoc(Math.max(0, open - 80), open)
    const old = new RegExp(`${TAG_OPEN}${NAME}${TAG_CLOSE}$`).exec(before)
    const tagFrom = old ? open - old[0].length : open
    const tag = `${TAG_OPEN}${keyword}${TAG_CLOSE}`
    view.dispatch({
      changes: [
        { from: tagFrom, to: open, insert: tag },
        { from, to, insert: '' }
      ],
      selection: { anchor: tagFrom + tag.length + 1 },
      // Tells the list it's done, as its own picks do
      annotations: pickedCompletion.of(completion),
      userEvent: 'input.complete'
    })
  }
}

function keywordList(names: () => string[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos)
    const match = BEFORE.exec(line.text.slice(0, context.pos - line.from))
    if (!match) return null
    const ranked = rankKeywords(match[1], [...names(), 'clear'])
    return {
      from: context.pos - match[3].length,
      // Every keyword, closest first; typing searches it
      options: ranked.map(({ name }, i) => ({
        label: name,
        type: 'function',
        detail: name === 'clear' ? 'start over' : undefined,
        boost: Math.max(-99, 99 - i * 2),
        apply: tagWith(name)
      })),
      validFor: /^[\w$]*$/
    }
  }
}

/** Opens the list whenever ( is typed after a word; typing anywhere else leaves it shut */
const openOnBracket = EditorView.updateListener.of((update) => {
  if (!update.docChanged || !update.transactions.some((tr) => tr.isUserEvent('input.type'))) return
  const { state, view } = update
  const head = state.selection.main.head
  const line = state.doc.lineAt(head)
  if (
    !new RegExp(`${NAME}(${TAG_OPEN}${NAME}${TAG_CLOSE})?\\($`).test(
      line.text.slice(0, head - line.from)
    )
  )
    return
  // Not from inside the update
  queueMicrotask(() => startCompletion(view))
})

/** Hides each tag and draws its keyword above the word it's on */
const tagMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    hidden: DecorationSet
    constructor(view: EditorView) {
      ;[this.decorations, this.hidden] = this.build(view)
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged)
        [this.decorations, this.hidden] = this.build(update.view)
    }
    build(view: EditorView): [DecorationSet, DecorationSet] {
      const all = new RangeSetBuilder<Decoration>()
      const hidden = new RangeSetBuilder<Decoration>()
      for (const { from, to } of view.visibleRanges) {
        for (let pos = from; pos <= to; ) {
          const line = view.state.doc.lineAt(pos)
          let lineMarked = false
          for (const match of line.text.matchAll(TAGGED)) {
            const start = line.from + match.index!
            const wordEnd = start + match[1].length
            const end = start + match[0].length
            if (!lineMarked) {
              all.add(line.from, line.from, Decoration.line({ class: 'cm-poiesis-tagline' }))
              lineMarked = true
            }
            all.add(
              start,
              wordEnd,
              Decoration.mark({
                class: 'cm-poiesis-tagged',
                attributes: { 'data-tag': match[2] }
              })
            )
            const hide = Decoration.replace({})
            all.add(wordEnd, end, hide)
            hidden.add(wordEnd, end, hide)
          }
          pos = line.to + 1
        }
      }
      return [all.finish(), hidden.finish()]
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
    // The cursor steps over a tag, and a backspace into it takes it all off
    provide: (plugin) =>
      EditorView.atomicRanges.of((view) => view.plugin(plugin)?.hidden ?? Decoration.none)
  }
)

const tagTheme = EditorView.theme({
  // Room above a line for its tags
  '.cm-poiesis-tagline': { paddingTop: '0.55em' },
  '.cm-poiesis-tagged': {
    position: 'relative',
    textDecoration: 'underline dotted #b5163e',
    textUnderlineOffset: '0.2em'
  },
  '.cm-poiesis-tagged::before': {
    content: 'attr(data-tag)',
    position: 'absolute',
    left: '0',
    bottom: '100%',
    fontFamily: 'Monaspace Neon',
    fontSize: '10px',
    lineHeight: '1',
    padding: '1px 3px',
    color: '#fafaf9',
    backgroundColor: '#b5163e', // highlight
    whiteSpace: 'nowrap',
    pointerEvents: 'none'
  },
  // The keyword list, in the patch editor's colors
  '.cm-tooltip': {
    backgroundColor: '#1c1917f0', // stone-900
    border: '1px solid #44403c', // stone-700
    color: '#e7e5e4'
  },
  '.cm-tooltip-autocomplete > ul': {
    fontFamily: 'Monaspace Neon',
    fontSize: '12px',
    maxHeight: '12em'
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: '#57534e', // stone-600
    color: '#fafaf9'
  },
  '.cm-completionDetail': {
    color: '#a8a29e', // stone-400
    fontStyle: 'normal',
    marginLeft: '0.75em'
  },
  '.cm-completionMatchedText': {
    textDecoration: 'none',
    color: '#fbbf24' // amber-400
  }
})

/** The keyword list and tags, for the poem editor; `names` reads the config's keywords now */
export function keywordTagging(names: () => string[]): Extension {
  return [
    autocompletion({ override: [keywordList(names)], icons: false, activateOnTyping: false }),
    Prec.highest(
      keymap.of([
        { key: `${EDITOR_CTRL}-n`, run: moveCompletionSelection(true) },
        { key: `${EDITOR_CTRL}-p`, run: moveCompletionSelection(false) },
        { key: 'Tab', run: acceptCompletion }
      ])
    ),
    openOnBracket,
    tagMarks,
    tagTheme
  ]
}
