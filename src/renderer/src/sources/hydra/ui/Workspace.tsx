import { useRef, useEffect } from 'react'
import { fontStack } from '@renderer/utils/fonts'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, indentWithTab } from '@codemirror/commands'
import { undoKeymap } from '@renderer/utils/editHistory'
import Panel from '@renderer/components/common/Panel'
import { javascript } from '@codemirror/lang-javascript'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { gotoLine } from '@codemirror/search'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '../store'
import { WorkspaceProps } from '@renderer/sources/types'
import run, { formatPatch, previewPatch, runFocused } from '@renderer/utils/actions/run'
import { moveSelectionToLayer } from '@renderer/utils/actions/moveToLayer'
import { registerEditorView } from '../editorViews'
import { endPreview, usePatchPreviewStore } from '../patchPreview'
import { registerHomeEditor } from '@renderer/stores/editorRegistry'
import { scheduleValidation, validateLayer } from '../validate'
import { hydraAutocomplete } from '../completions'
import { cursorKeymap, multipleCursors, vscodeOptionKeys } from '../editorKeys'
import { EDITOR_CTRL } from '@renderer/utils/shortcuts'
import { foldKeymap, hydraFolding } from '../folding'
import { hydraErrorMarks, setErrorMark } from '../errorMarks'
import { useShownText } from '@renderer/stores/previewText'

// Ahead of CodeMirror's defaults, which bind Mod-Enter to "insert blank line"
const runKeymap = [
  {
    key: 'Mod-Enter',
    run: () => {
      previewPatch()
      return true
    }
  },
  {
    key: 'Mod-Shift-Enter',
    run: () => {
      runFocused()
      return true
    }
  },
  {
    key: 'Mod-Alt-Enter',
    run: () => {
      run()
      return true
    }
  },
  // Move to New Layer: the selection, or the cursor's line, goes to a new layer that runs it
  {
    key: 'Mod-Shift-n',
    run: () => {
      moveSelectionToLayer()
      return true
    }
  },
  // Format, in place of find and replace
  {
    key: 'Mod-f',
    run: () => {
      formatPatch()
      return true
    }
  },
  // Escape leaves the patch preview (after the autocomplete list, which takes it first)
  {
    key: 'Escape',
    run: () => {
      const { focused } = useSourcesStore.getState()
      if (!focused || usePatchPreviewStore.getState().instanceId !== focused) return false
      endPreview(focused)
      return true
    }
  },
  // Go to line: a small box under the editor takes a line number (or line:column) and Enter
  // Ctrl+G on the Mac, Alt+G elsewhere (Ctrl+G is Toggle Patch Graphics there)
  { key: `${EDITOR_CTRL}-g`, run: gotoLine }
]

// TODO history cmd+z still not working right
// TODO handle the extra HTMLDivProps from the

const MAIN_FONT_SIZE = 14

// Size, and in the performance window and preview the chosen font (the editor keeps its own)
const textTheme = (fontSize: number, font: string | null) =>
  EditorView.theme({
    '&': { fontSize: `${fontSize}px` },
    ...(font && { '& .cm-content': { fontFamily: `${fontStack(font)} !important` } })
  })

export default function Workspace({ instanceId, environment }: WorkspaceProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const fontSizeCompartment = useRef(new Compartment())
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  const {
    shader,
    setShader,
    scrollPos,
    setScrollPos,
    performanceText: liveText,
    error,
    errorAt
  } = instance.useStore()
  // The preview stage draws the preview mix's text settings (see previewText.ts)
  const performanceText = useShownText(instanceId, liveText, environment)
  const isPerformance = environment === 'performance' || environment === 'preview'
  const fontSize = isPerformance ? performanceText.fontSize : MAIN_FONT_SIZE
  const font = isPerformance ? performanceText.font : null

  useEffect(
    () => {
      if (!editorRef.current) return

      // Stone color theme for CodeMirror
      const hydraTheme = EditorView.theme({
        '&': {
          height: '100%'
        },
        '.cm-content': {
          caretColor: '#f5f5f4',
          fontFamily: 'Monaspace Neon',
          padding: '0'
        },
        // Autocomplete list, in the editor's colors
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
        },
        '.cm-completionInfo': {
          fontSize: '11px',
          color: '#a8a29e'
        },
        // A strip above the first line in the main editor for the status indicator
        '.cm-scroller': {
          paddingTop: isPerformance ? '0' : '18px'
        },
        '.cm-gutters': {
          backgroundColor: '#2925245a', // stone-800/35
          color: '#e7e5e4', // stone-400
          border: 'none',
          paddingRight: '8px'
        },
        '.cm-lineNumbers .cm-gutterElement': {
          padding: '0 8px',
          minWidth: '32px'
        },
        '.cm-activeLine': {
          backgroundColor: '#78716cd0 !important' // stone-500/75
        },
        '& .cm-line': {
          width: 'fit-content',
          backgroundColor: '#29252480' // stone-800/50
        },
        '.cm-selectionBackground': {
          backgroundColor: '#b5163e80 !important' // highlight/50
        },
        '&.cm-focused .cm-selectionBackground': {
          backgroundColor: '#b5163eb0 !important' // highlight/70
        },
        '.cm-cursor': {
          borderLeftColor: '#f5f5f4'
        },
        // The Ctrl+G go-to-line box, in the editor's colors
        '.cm-panels': {
          backgroundColor: '#1c1917e0', // stone-900
          color: '#e7e5e4',
          fontFamily: 'Monaspace Neon',
          fontSize: '12px'
        },
        '.cm-panels-bottom': {
          borderTop: '1px solid #44403c' // stone-700
        },
        '.cm-panel.cm-gotoLine': {
          padding: '4px 8px'
        },
        '.cm-panel.cm-gotoLine input': {
          backgroundColor: '#292524', // stone-800
          border: '1px solid #57534e', // stone-600
          color: '#fafaf9',
          fontFamily: 'inherit',
          fontSize: 'inherit',
          margin: '0 6px',
          padding: '1px 4px',
          outline: 'none'
        },
        '.cm-panel.cm-gotoLine button': {
          backgroundColor: '#292524',
          backgroundImage: 'none',
          border: '1px solid #57534e',
          color: '#e7e5e4',
          fontFamily: 'inherit',
          fontSize: 'inherit',
          padding: '1px 6px'
        }
      })

      const highlightStyle = HighlightStyle.define([
        { tag: tags.keyword, color: '#fb7185' }, // rose-400
        { tag: tags.string, color: '#6ee7b7' }, // emerald-300
        { tag: tags.number, color: '#c4b5fd' }, // violet-300
        { tag: tags.bool, color: '#fb7185' }, // rose-400
        { tag: tags.null, color: '#c4b5fd' }, // violet-300
        { tag: tags.operator, color: '#38bdf8' }, // sky-400
        { tag: tags.punctuation, color: '#fcd34d' }, // amber-300
        { tag: tags.function(tags.variableName), color: '#22d3ee' }, // cyan-400
        { tag: tags.function(tags.propertyName), color: '#a3e635' }, // lime-400
        { tag: tags.variableName, color: '#d6d3d1' }, // stone-300
        { tag: tags.comment, color: '#d6d3d1', fontStyle: 'italic' } // stone-300
      ])

      // Create editor state
      const startState = EditorState.create({
        doc: '',
        extensions: [
          // Performance/preview show the bare code without a gutter
          ...(isPerformance ? [] : [lineNumbers(), hydraFolding, hydraErrorMarks]),
          highlightActiveLine(),
          javascript(),
          hydraTheme,
          fontSizeCompartment.current.of(textTheme(fontSize, font)),
          syntaxHighlighting(highlightStyle),
          EditorView.lineWrapping,
          history(),
          multipleCursors,
          vscodeOptionKeys,
          ...(isPerformance ? [] : [hydraAutocomplete]),
          keymap.of([
            ...runKeymap,
            ...(isPerformance ? [] : foldKeymap),
            ...cursorKeymap,
            ...undoKeymap,
            ...defaultKeymap,
            indentWithTab
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const newValue = update.state.doc.toString()
              setShader(newValue)
              // Re-check whether the code would run once typing pauses
              if (!isPerformance) scheduleValidation(instanceId)
              // Keep the synced scroll anchor on the same text when editing above it
              if (!isPerformance) {
                setScrollPos(update.changes.mapPos(instance.useStore.getState().scrollPos))
              }
            }
          })
        ]
      })

      // Create editor view
      const view = new EditorView({
        state: startState,
        parent: editorRef.current
      })
      view.scrollDOM.classList.add('no-scrollbar')

      viewRef.current = view
      const unregister = isPerformance ? undefined : registerEditorView(instanceId, view)
      const unregisterHome = isPerformance ? undefined : registerHomeEditor(instanceId, view)
      if (!isPerformance) void validateLayer(instanceId)

      // Main editor publishes the first visible character so performance views can follow it.
      // Synced by doc position rather than percentage since font size and wrapping differ.
      const handleScroll = () => {
        const scroller = view.scrollDOM.getBoundingClientRect()
        const content = view.contentDOM.getBoundingClientRect()
        setScrollPos(view.posAtCoords({ x: content.left + 1, y: scroller.top + 1 }, false))
      }
      if (!isPerformance) view.scrollDOM.addEventListener('scroll', handleScroll)

      // Cleanup
      return () => {
        view.scrollDOM.removeEventListener('scroll', handleScroll)
        unregister?.()
        unregisterHome?.()
        view.destroy()
        viewRef.current = null
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: fontSizeCompartment.current.reconfigure(textTheme(fontSize, font))
    })
  }, [fontSize, font])

  // The latest check's error, marked in red where it happened (errorMarks.ts)
  useEffect(() => {
    if (isPerformance) return
    viewRef.current?.dispatch({
      effects: setErrorMark.of(error && errorAt ? { at: errorAt, message: error } : null)
    })
  }, [error, errorAt, isPerformance])

  // Update editor content when input changes from outside
  useEffect(() => {
    const view = viewRef.current
    if (!view) return

    const currentValue = view.state.doc.toString()
    if (currentValue !== shader) {
      view.dispatch({
        changes: { from: 0, to: currentValue.length, insert: shader }
      })
    }
  }, [shader])

  // Performance views follow the main editor's scroll. Declared after the content sync so the
  // doc is up to date, and re-run when layout changes (font size, position) rewrap the text.
  useEffect(() => {
    const view = viewRef.current
    if (!view || !isPerformance) return
    view.dispatch({
      effects: EditorView.scrollIntoView(Math.min(scrollPos, view.state.doc.length), { y: 'start' })
    })
  }, [isPerformance, scrollPos, shader, performanceText])

  return (
    <Panel
      title="Live preview"
      className="size-full"
      contentClassName="size-full flex items-center justify-center relative cursor-text"
      onClick={() => viewRef.current?.focus()}
    >
      <div
        ref={editorRef}
        className={`overflow-auto outline-none ${isPerformance ? 'absolute right-0 bottom-0' : 'size-full relative'}`}
        style={
          isPerformance
            ? { left: `${performanceText.x}%`, top: `${performanceText.y}%` }
            : undefined
        }
      />
    </Panel>
  )
}
