import { useRef, useEffect } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { defaultKeymap, history } from '@codemirror/commands'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from '../../../store'
import { fontStack } from '@renderer/utils/fonts'
import { AudioManager } from '@renderer/sources/poiesis/audio/AudioManager'
import { chosenAudifyDevice } from '@renderer/sources/poiesis/audio/devices'
import { KeywordShaderManager } from '@renderer/sources/poiesis/lib/KeywordShaderManager'
import { editorRegistry, registerHomeEditor } from '@renderer/stores/editorRegistry'
import TextOverlay from './TextOverlay'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { surfaceKey } from '@renderer/sources/poiesis/surface'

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
  const { poiesis, setPoiesis, setScrollPercentage, setAudioManager, setShaderManager, textStyle } =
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
        caretColor: '#fafaf9',
        // Font, alignment and background come from the text style (variables set below)
        fontFamily: 'var(--poiesis-font)',
        color: '#fafaf9',
        fontSize: environment === 'main' ? '24px !important' : '48px !important',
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
      '.cm-cursor': {
        borderLeftColor: '#fafaf9'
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
        keymap.of([surfaceKey, ...defaultKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const newValue = update.state.doc.toString()
            setPoiesis(newValue)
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

  // Initialize audio keyword shader system
  useEffect(() => {
    if (environment === 'performance') {
      let audioManager: AudioManager | null = null
      let shaderManager: KeywordShaderManager | null = null

      async function initializeSystems() {
        // Initialize audio system
        try {
          // The microphone chosen in the Devices panel
          const deviceId = await chosenAudifyDevice()

          audioManager = new AudioManager()
          await audioManager.initialize(deviceId)
          setAudioManager(audioManager)
          console.log('Audio system initialized')
        } catch (err) {
          console.error('Failed to initialize audio:', err)
          console.warn('Continuing without audio - shaders will receive zero values')
        }

        // Initialize shader manager (depends on audio)
        if (audioManager) {
          shaderManager = new KeywordShaderManager(audioManager)
          shaderManager.startRenderLoop()
          setShaderManager(shaderManager)
          console.log('Shader manager initialized')
        } else {
          console.warn('Shader manager not initialized due to audio failure')
        }
      }

      initializeSystems()

      // Cleanup on unmount
      return () => {
        setAudioManager(null)
        setShaderManager(null)
      }
    } else return () => {}
  }, [environment, setAudioManager, setShaderManager])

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
            '--poiesis-background': textStyle.background ? '#29252440' : 'transparent' // stone-800/25
          } as React.CSSProperties
        }
      >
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
