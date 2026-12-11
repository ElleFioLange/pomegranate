import { useRef, useEffect, useCallback } from 'react'
import { registerHomeEditor } from '@renderer/stores/editorRegistry'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view'
import { defaultKeymap, history, indentWithTab } from '@codemirror/commands'
import { undoKeymap } from '@renderer/utils/editHistory'
import { cursorKeymap, multipleCursors, vscodeOptionKeys } from '@renderer/sources/hydra/editorKeys'
import { javascript } from '@codemirror/lang-javascript'
import { syntaxHighlighting } from '@codemirror/language'
import { hydraHighlightStyle } from '@renderer/sources/hydra/highlight'
import { hydraTypeColors } from '@renderer/sources/hydra/typeColors'
import { foldKeymap, hydraFolding } from '@renderer/sources/hydra/folding'
import { hydraErrorMarks, setErrorMark } from '@renderer/sources/hydra/errorMarks'
import { hydraAutocompleteWith } from '@renderer/sources/hydra/completions'
import {
  builtInWords,
  checkConfig,
  scheduleConfigCheck
} from '@renderer/sources/poiesis/configCheck'
import { gotoLineKey, gotoLineTheme } from '@renderer/sources/hydra/gotoLine'
import { surfaceKeys } from '@renderer/sources/poiesis/surface'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import Navigation from './Navigation'
import { PoiesisState } from '@renderer/sources/poiesis/store'

/** The config's built-in words, first in the autocomplete list */
const BUILT_IN_COMPLETIONS = [
  { label: 'program', type: 'variable', detail: 'the picture the keyword works on' },
  { label: 'progress', type: 'variable', detail: '0 to 1 as the line fades in' }
]

interface ConfigEditorProps {
  instanceId: string
  /** Only the main editor is where typing goes; overlays show the config read-only in spirit */
  environment?: 'main' | 'performance' | 'preview'
}

export default function ConfigEditor({ instanceId, environment }: ConfigEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const { config, setConfig, error: configError, errorAt } = instance.useStore()

  // Stone color theme for CodeMirror
  const configTheme = EditorView.theme({
    '&': {
      height: '100%',
      fontSize: '14px',
      backgroundColor: '#292524f0' // stone-800/50
    },
    '.cm-content': {
      caretColor: '#fafaf9',
      fontFamily: 'Monaspace Neon',
      padding: '0'
    },
    '.cm-gutters': {
      backgroundColor: '#29252464', // stone-800/40
      color: '#f5f5f4', // stone-100
      border: 'none',
      paddingRight: '8px'
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px',
      minWidth: '32px'
    },
    '.cm-activeLine': {
      backgroundColor: '#78716c80' // stone-800/50
    },
    '.cm-foldGutter': {
      padding: '0 4px'
    }
  })

  // Scroll to a specific key in the editor
  const scrollToKey = useCallback((key: string) => {
    const view = viewRef.current
    if (!view) return

    const doc = view.state.doc
    // The export that defines the keyword
    const searchPattern = new RegExp(
      `^\\s*export\\s+(?:function\\s*\\*?|const|let|var)\\s+${key}\\b`
    )

    for (let lineNum = 1; lineNum <= doc.lines; lineNum++) {
      const line = doc.line(lineNum)
      if (searchPattern.test(line.text)) {
        // Found the key, scroll to it
        view.dispatch({
          effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 20 })
        })
        // Set cursor to this position
        view.dispatch({
          selection: { anchor: line.from }
        })
        view.focus()
        break
      }
    }
  }, [])

  const handleKeyClick = scrollToKey

  // Expose scrollToKey method to parent via ref
  // useImperativeHandle(ref, () => ({
  //   scrollToKey
  // }))

  useEffect(() => {
    if (!editorRef.current) return

    // Create editor state
    const startState = EditorState.create({
      doc: config,
      extensions: [
        // The Hydra editor's look and help: colours, folding, error marks and autocomplete,
        // with program and progress in colours of their own and listed first
        lineNumbers(),
        hydraFolding,
        hydraErrorMarks,
        highlightActiveLine(),
        javascript(),
        configTheme,
        gotoLineTheme,
        syntaxHighlighting(hydraHighlightStyle),
        hydraTypeColors,
        builtInWords,
        hydraAutocompleteWith(BUILT_IN_COMPLETIONS),
        EditorView.lineWrapping,
        history(),
        // The same VS Code keys as the Hydra editor (keybindings.json), ahead of CodeMirror's
        // defaults, so on a Mac its Emacs-style Ctrl keys (Ctrl+K deleting a line) give way
        multipleCursors,
        vscodeOptionKeys,
        keymap.of([
          ...surfaceKeys,
          // Go to line (Ctrl+G on the Mac, Alt+G elsewhere), as in the Hydra editor
          gotoLineKey,
          ...cursorKeymap,
          ...undoKeymap,
          ...defaultKeymap,
          ...foldKeymap,
          indentWithTab
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const newValue = update.state.doc.toString()
            setConfig(newValue)
            // Run the keywords once typing pauses, to mark one that won't run
            scheduleConfigCheck(instanceId)
          }
        })
      ]
    })

    // Create editor view
    const view = new EditorView({
      state: startState,
      parent: editorRef.current
    })

    viewRef.current = view
    const unregisterHome = environment === 'main' ? registerHomeEditor(instanceId, view) : undefined
    if (environment === 'main') void checkConfig(instanceId)

    // Cleanup
    return () => {
      unregisterHome?.()
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount

  // Update editor content when value prop changes from outside
  useEffect(() => {
    const view = viewRef.current
    if (!view) return

    const currentValue = view.state.doc.toString()
    if (currentValue !== config) {
      view.dispatch({
        changes: { from: 0, to: currentValue.length, insert: config }
      })
    }
  }, [config])

  // The mistake's red mark, like the Hydra editor's
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: setErrorMark.of(
        configError && errorAt ? { at: errorAt, message: configError } : null
      )
    })
  }, [configError, errorAt])

  return (
    <div className="size-full flex flex-col">
      {/* Error Display */}
      {configError && (
        <div className="px-4 py-2 bg-red-900/20 border-b border-red-800 text-red-200 text-sm shrink-0">
          Error: {configError}
        </div>
      )}
      {/* Editor Container */}{' '}
      <div className="relative flex-1 overflow-hidden flex">
        <div ref={editorRef} className="h-full w-full overflow-hidden" />
        <Navigation keys={[]} onKeyClick={handleKeyClick} />
      </div>
    </div>
  )
}
