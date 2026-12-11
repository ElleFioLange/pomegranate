import { useRef, useEffect } from 'react'
import PoemLog from './PoemLog'
import KeywordList from './KeywordList'
import { inParent, LOG_SCALE } from '../../logPlace'
import type { LogEntry } from '../../../store'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { defaultKeymap, history } from '@codemirror/commands'
import { undoKeymap } from '@renderer/utils/editHistory'
import { cursorKeymap, vscodeOptionKeys } from '@renderer/sources/hydra/editorKeys'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from '../../../store'
import { fontStack } from '@renderer/utils/fonts'
import { editorRegistry, registerHomeEditor } from '@renderer/stores/editorRegistry'
import TextOverlay from './TextOverlay'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { surfaceKeys } from '@renderer/sources/poiesis/surface'
import { hydraErrorMarks, setErrorMark } from '@renderer/sources/hydra/errorMarks'
import { runKeymap } from '../../lines'
import { keywordTagging } from '../../tagging'
import { poemLook } from '../../highlight'
import { runLine } from '@renderer/sources/poiesis/runLine'
import PoiesisStatus from './PoiesisStatus'

/** The main editor's text size, px (the overlays use the text style's) */
const MAIN_SIZE = 24

/** A line that ran in the main editor slides from where the keys saw it */
const startInEditor = (entry: LogEntry, parent: HTMLElement) =>
  entry.from ? inParent(entry.from.x, entry.from.y, parent) : null

// Where each line sits in the editor for each alignment
const ITEMS = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

type PoiesisEditorProps = {
  instanceId: string
  environment: 'main' | 'performance' | 'preview'
}

export default function PoiesisEditor({ instanceId, environment }: PoiesisEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const { poiesis, setPoiesis, setCursor, setScrollPercentage, textStyle, lineError } =
    instance.useStore()

  useEffect(() => {
    if (!editorRef.current) return

    // Custom theme for centered, minimal text editor
    const poiesisTheme = EditorView.theme({
      '&': {
        backgroundColor: 'transparent',
        height: '100%'
      },
      '.cm-scroller': {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'auto'
      },
      '.cm-content': {
        // Font, alignment and background come from the text style (variables set below)
        fontFamily: 'var(--poiesis-font)',
        color: '#fafaf9',
        fontSize: environment === 'main' ? `${MAIN_SIZE}px !important` : '48px !important',
        padding: '2rem',
        whiteSpace: 'pre-wrap',
        display: 'flex !important',
        flexDirection: 'column',
        alignItems: 'var(--poiesis-items)'
      },
      '.cm-line': {
        textAlign: 'var(--poiesis-align)',
        width: 'fit-content',
        backgroundColor: 'var(--poiesis-background)'
      },
      '.cm-selectionBackground': {
        backgroundColor: '#b5163e80 !important' // highlight/50
      },
      '&.cm-focused .cm-selectionBackground': {
        backgroundColor: '#b5163eb0 !important' // highlight/70
      },
      '&.cm-focused': {
        outline: 'none'
      }
    })

    // Create editor state
    const startState = EditorState.create({
      doc: poiesis,
      extensions: [
        poiesisTheme,
        EditorView.lineWrapping,
        history(),
        hydraErrorMarks,
        // ( after a word lists the keywords to tag it with; tags show above their words
        keywordTagging(() => instance.useStore.getState().keywords.names),
        // Keywords in red and a blinking red block for the cursor, as on the release page
        poemLook(() => instance.useStore.getState().keywords.names),
        // The Hydra editor's VS Code keys (keybindings.json) ahead of CodeMirror's defaults
        vscodeOptionKeys,
        keymap.of([
          ...surfaceKeys,
          // Enter runs the line on the master bus
          ...runKeymap((line, text, from) => runLine(instanceId, line, text, { from })),
          ...cursorKeymap,
          ...undoKeymap,
          ...defaultKeymap
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const newValue = update.state.doc.toString()
            setPoiesis(newValue)
          }
          // The overlays draw the caret where the cursor is while this has the focus
          if (update.docChanged || update.selectionSet || update.focusChanged) {
            setCursor(update.view.hasFocus ? update.state.selection.main.head : null)
          }
        }),
        EditorView.domEventHandlers({
          focus: (_event, view) => {
            editorRegistry.set(view)
            return false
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
    editorRegistry.set(view)
    // Only the main editor makes a view (the others show TextOverlay)
    const unregisterHome = registerHomeEditor(instanceId, view)
    // Start with the cursor at the end of the text, ready to type
    view.dispatch({ selection: { anchor: view.state.doc.length } })

    // Cleanup
    return () => {
      instance.useStore.getState().setCursor(null)
      if (editorRegistry.get() === view) editorRegistry.set(null)
      unregisterHome()
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount

  // In the main editor, take the focus whenever it shows and the file browser isn't over it
  // (switching to Poiesis or to the text, or after picking a config), so typing goes straight in
  const browserOpen = useBrowserStore((state) => state.open)
  useEffect(() => {
    if (environment !== 'main' || browserOpen) return
    // After whatever had the focus (the previous editor, the browser) has gone
    const frame = requestAnimationFrame(() => viewRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [environment, browserOpen])

  // Update editor content when poiesis changes from outside
  useEffect(() => {
    const view = viewRef.current
    if (!view) return

    const currentValue = view.state.doc.toString()
    if (currentValue !== poiesis) {
      view.dispatch({
        changes: { from: 0, to: currentValue.length, insert: poiesis }
      })
    }
  }, [poiesis])

  // The last run's mistake in red
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: setErrorMark.of(
        lineError?.at ? { at: lineError.at, message: lineError.message } : null
      )
    })
  }, [lineError])

  const handleScroll = () => {
    const editor = editorRef.current
    if (editor) {
      const { clientHeight, scrollTop } = editor

      const container = editor.children[0]
      const containerHeight = container.clientHeight

      const maxScroll = containerHeight - clientHeight

      // From 0 to 1
      const scrollPercentage = scrollTop / maxScroll

      setScrollPercentage(scrollPercentage)
    }
  }

  if (environment === 'main')
    return (
      <div
        className="size-full flex items-center relative cursor-text"
        onClick={() => viewRef.current?.focus()}
        style={
          {
            '--poiesis-font': fontStack(textStyle.font),
            '--poiesis-align': textStyle.align,
            '--poiesis-items': ITEMS[textStyle.align],
            '--poiesis-background': textStyle.background ? '#292524' : 'transparent' // stone-800/50
          } as React.CSSProperties
        }
      >
        <PoiesisStatus instanceId={instanceId} />
        <KeywordList instanceId={instanceId} size={MAIN_SIZE * LOG_SCALE} />
        <PoemLog instanceId={instanceId} poemSize={MAIN_SIZE} startOf={startInEditor} />
        <div
          ref={editorRef}
          onWheel={handleScroll}
          onScroll={handleScroll}
          className="w-full h-min max-h-full overflow-auto outline-none relative text-2xl"
        />
      </div>
    )
  else return <TextOverlay instanceId={instanceId} environment={environment} />
}
