import { useEffect, useRef, useState } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { registerSnippetsEditor, useSnippetsStore } from '@renderer/stores/useSnippetsStore'
import { setSnippetsText } from '@renderer/sources/hydra/snippets'

/** How long typing pauses before the snippets file is saved */
const SAVE_DELAY = 400

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px' },
  '.cm-content': { caretColor: '#f5f5f4', fontFamily: 'Monaspace Neon', padding: '6px 0' },
  '.cm-scroller': { fontFamily: 'Monaspace Neon' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: '#78716c', // stone-500
    border: 'none',
    paddingRight: '8px'
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px', minWidth: '32px' },
  '.cm-activeLine': { backgroundColor: '#29252499' }, // stone-800/60
  '.cm-selectionBackground': { backgroundColor: '#b5163e80 !important' },
  '&.cm-focused .cm-selectionBackground': { backgroundColor: '#b5163eb0 !important' },
  '.cm-cursor': { borderLeftColor: '#f5f5f4' },
  '&.cm-focused': { outline: 'none' }
})

const highlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#fcd34d' }, // amber-300
  { tag: tags.string, color: '#6ee7b7' }, // emerald-300
  { tag: tags.number, color: '#c4b5fd' }, // violet-300
  { tag: [tags.bool, tags.null], color: '#fb7185' }, // rose-400
  { tag: tags.punctuation, color: '#a8a29e' }, // stone-400
  { tag: tags.comment, color: '#a8a29e', fontStyle: 'italic' }
])

type Status = { kind: 'loading' } | { kind: 'saved' } | { kind: 'mistake'; text: string }

/**
 * The app-wide snippets file, edited in place over the editor area. It saves as typing pauses
 * and on close, and the Hydra editors pick the change up at once; a mistake shows here and
 * leaves the snippets from before working. Esc or × closes it.
 */
export default function SnippetsEditor() {
  const parentRef = useRef<HTMLDivElement>(null)
  const setOpen = useSnippetsStore((state) => state.setOpen)
  const [status, setStatus] = useState<Status>({ kind: 'loading' })

  useEffect(() => {
    if (!parentRef.current) return
    let view: EditorView | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let unsaved = false
    let unregister: (() => void) | undefined
    let gone = false

    const save = () => {
      clearTimeout(timer)
      if (!view || !unsaved) return
      unsaved = false
      const text = view.state.doc.toString()
      const mistake = setSnippetsText(text)
      setStatus(mistake ? { kind: 'mistake', text: mistake } : { kind: 'saved' })
      window.api.snippets.write(text).catch((error) => {
        setStatus({ kind: 'mistake', text: `Not saved: ${(error as Error).message}` })
      })
    }
    const close = () => {
      save()
      setOpen(false)
      return true
    }

    void window.api.snippets.read().then((text) => {
      if (gone || !parentRef.current) return
      const mistake = setSnippetsText(text)
      setStatus(mistake ? { kind: 'mistake', text: mistake } : { kind: 'saved' })
      view = new EditorView({
        parent: parentRef.current,
        state: EditorState.create({
          doc: text,
          extensions: [
            lineNumbers(),
            highlightActiveLine(),
            history(),
            javascript(),
            theme,
            syntaxHighlighting(highlight),
            EditorView.lineWrapping,
            keymap.of([
              { key: 'Escape', run: close },
              ...historyKeymap,
              ...defaultKeymap,
              indentWithTab
            ]),
            EditorView.updateListener.of((update) => {
              if (!update.docChanged) return
              unsaved = true
              clearTimeout(timer)
              timer = setTimeout(save, SAVE_DELAY)
            })
          ]
        })
      })
      view.focus()
      unregister = registerSnippetsEditor(view, save)
    })

    return () => {
      gone = true
      save()
      unregister?.()
      view?.destroy()
    }
  }, [setOpen])

  return (
    <div
      data-snippets-editor
      className="absolute inset-0 z-30 flex flex-col bg-stone-950/95 border border-stone-700"
    >
      <div className="flex items-center gap-3 px-3 h-7 shrink-0 border-b border-stone-800 text-xs">
        <span className="text-stone-200">snippets.json</span>
        <span
          className={`grow min-w-0 truncate ${status.kind === 'mistake' ? 'text-amber-400' : 'text-stone-500'}`}
          title={status.kind === 'mistake' ? status.text : undefined}
        >
          {status.kind === 'mistake'
            ? status.text
            : status.kind === 'saved'
              ? 'Saves as you type, for every patch. Esc closes.'
              : ''}
        </span>
        <button
          className="h-5 px-2 py-0 text-xs border-stone-600"
          onClick={() => {
            // The editor saves as it unmounts
            setOpen(false)
          }}
          aria-label="Close the snippets file"
        >
          ×
        </button>
      </div>
      <div ref={parentRef} className="grow min-h-0" />
    </div>
  )
}
