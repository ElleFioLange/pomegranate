import { useEffect, useState } from 'react'
import Layout from './components/Layout'
import FullPreview from './components/FullPreview'
import ConfirmClose from './components/ConfirmClose'
import CommandSearch from './components/CommandSearch'
import CustomAspect from './components/CustomAspect'
import PresetName from './components/PresetName'
import { useBrowserStore } from './stores/useBrowserStore'
import { PerformanceWindow } from './windows/performance/PerformanceWindow'
import { usePerformanceStore } from './stores/usePerformanceStore'
import { useGraphicsStore } from './stores/useGraphicsStore'
import { Compositor } from './graphics/Compositor'
import { useSourcesStore } from './stores/useSourcesStore'
import { setupPreviewSync, usePreviewStore } from './stores/usePreviewStore'
import { setupLayerOrderSync } from './stores/layerOrderSync'
import { useMixerPresetsStore } from './stores/useMixerPresetsStore'
import { setupPreviewExpand, useMixerLayoutStore } from './stores/useMixerLayoutStore'
import { useDocsStore } from './stores/useDocsStore'
import { useBeatClock } from './graphics/beatClock'
import { focusTempo } from './components/tempoFocus'
import { installBeatFollow } from './graphics/beatFollow'
import { loadSources } from './sources'
import run, { formatPatch, previewPatch, runFocused } from './utils/actions/run'
import { moveSelectionToLayer } from './utils/actions/moveToLayer'
import {
  useConfigDirectoryStore,
  useWorkingDirectoryStore
} from './stores/useWorkingDirectoryStore'
import { useSessionStore } from './stores/useSessionStore'
import { savePatch, savePatchAs } from './utils/actions/savePatch'
import { requestClose } from './utils/actions/closeApp'
import { togglePoiesisSurface } from './sources/poiesis/surface'
import { installPatchKeys } from './utils/actions/patchKeys'
import { installEditorFocus } from './utils/editorFocus'
import { installDeviceDefaults, useDevicesStore } from './stores/useDevicesStore'
import ShortcutHints from './components/common/ShortcutHints'
import { loadSnippets } from './sources/hydra/snippets'
import { saveSnippetsEditor, useSnippetsStore } from './stores/useSnippetsStore'
import { parseAspect, useAspectStore } from './stores/useAspectStore'
import { masterBus } from './graphics/masterBus'
import { paletteMap } from './graphics/paletteMap'
import { useLensStore } from './graphics/lens'
import { toggleMixerChannel } from './utils/actions/mixerToggle'
import { runEditHistory } from './utils/editHistory'
import { installRecording } from './recording/recorder'

function App(): React.JSX.Element {
  const openPerformanceWindow = usePerformanceStore((state) => state.openWindow)
  const { setCompositorRef } = useGraphicsStore()
  const { registerSource } = useSourcesStore()
  const [sourcesLoaded, setSourcesLoaded] = useState(false)

  useEffect(() => {
    // Patches' microphone and camera follow the Devices panel (before any Hydra starts its audio)
    installDeviceDefaults()
    // The beat clock's auto beat matching listens to the microphone while it's on
    installBeatFollow()
    void useDevicesStore.getState().refresh()
    const refreshDevices = () => void useDevicesStore.getState().refresh()
    navigator.mediaDevices?.addEventListener('devicechange', refreshDevices)

    // Initialize the compositor
    const compositor = new Compositor()
    // The program goes out through the master bus Poiesis drives
    compositor.setBus(masterBus)
    compositor.setPalette(paletteMap)
    setCompositorRef(compositor)

    // Mirror live sources into the preview mix (preview mode, Cmd+U)
    const unsubPreviewSync = setupPreviewSync()
    // Preview mode gives the mixer the whole sidebar, and leaving it puts the mixer back
    const unsubPreviewExpand = setupPreviewExpand()
    // The layer tabs (and Cmd+1–9) follow the live mixer's order
    const unsubLayerOrder = setupLayerOrderSync()

    // List the working directory's .js files for the file browser
    void useWorkingDirectoryStore.getState().load()
    // and the Poiesis config folder's .mjs files
    void useConfigDirectoryStore.getState().load()

    // Register the mixer's sources (Hydra, plus Poiesis when enabled)
    loadSources()
      .then((sources) => {
        sources.forEach(registerSource)
        useSourcesStore.getState().startSession()
        setSourcesLoaded(true)
      })
      .catch((error) => {
        console.error('[App] Source loading failed:', error)
        setSourcesLoaded(true)
      })

    // Cmd+Shift+P opens the performance window (or brings it forward; it never closes it)
    const unsubPerformance = window.api.performance.onToggle(() => {
      openPerformanceWindow()
    })

    // Cmd+Enter previews the focused patch, Cmd+Shift+Enter runs it, Cmd+Alt+Enter runs every layer
    const unsubPreview = window.api.actions.onPreview(previewPatch)
    const unsubActions = window.api.actions.onRun(runFocused)
    const unsubRunAll = window.api.actions.onRunAll(run)
    // Cmd+F formats the focused patch (Hydra patches are also formatted whenever they're evaluated)
    const unsubFormat = window.api.actions.onFormat(formatPatch)

    // File menu: the focused patch (Cmd+S, Cmd+Shift+S)
    // Cmd+S in the open snippets file saves that instead
    const unsubSavePatch = window.api.hydraFile.onSaveMenu((action) => {
      if (action === 'save' && saveSnippetsEditor()) return
      // In preview mode Cmd+S saves the preview mix as a mixer preset, asking for its name
      const preview = usePreviewStore.getState()
      if (action === 'save' && preview.active) {
        useMixerPresetsStore.getState().askToSave(preview)
        return
      }
      void (action === 'save' ? savePatch() : savePatchAs())
    })

    // File menu: .pom sessions (Cmd+Alt+O, Cmd+Alt+S, Cmd+Alt+Shift+S)
    const unsubSession = window.api.session.onMenu((action) => {
      void useSessionStore.getState()[action]()
    })

    const unsubToggleDocs = window.api.actions.onToggleDocs(() => useDocsStore.getState().toggle())
    // Cmd+M: only the panel changes; the focus stays where it is
    const unsubMixerExpand = window.api.actions.onToggleMixerExpand(() =>
      useMixerLayoutStore.getState().toggle()
    )
    const unsubTapTempo = window.api.actions.onTapTempo(() => useBeatClock.getState().tapByHand())
    const unsubDownbeat = window.api.actions.onDownbeat(() => useBeatClock.getState().downbeat())
    const unsubTypeTempo = window.api.actions.onTypeTempo(focusTempo)
    // Cmd+Shift+I: the patch's graphics through Poiesis and the palette (graphics/lens.ts)
    const unsubLens = window.api.actions.onToggleLens(() => useLensStore.getState().toggle())
    const unsubEditHistory = window.api.actions.onEditHistory(runEditHistory)
    const unsubTogglePreview = window.api.actions.onTogglePreview(() =>
      usePreviewStore.getState().toggle()
    )

    // Cmd+Shift+O: the whole window shows the performance output
    const unsubFullPreview = window.api.actions.onToggleFullPreview(() =>
      usePerformanceStore.getState().toggleFullPreview()
    )

    // Cmd+Shift+N: the selection, or the cursor's line, moves into a new layer that runs it
    const unsubMoveToLayer = window.api.actions.onMoveToLayer(() => void moveSelectionToLayer())
    // The app-wide snippets file for the snippet key, followed as it's saved
    const unsubSnippets = loadSnippets()
    // Toggle Performance Full Screen once the window has resized (unless a shape is picked)
    const unsubSyncAspect = window.api.layout.onSyncAspect(() => useAspectStore.getState().sync())
    // View > Aspect Ratio: match the performance window, a preset, or Custom…
    const unsubAspect = window.api.layout.onAspect((choice) => {
      const aspect = useAspectStore.getState()
      if (choice === 'match') aspect.choose(null)
      else if (choice === 'custom') aspect.setCustomOpen(true)
      else {
        const shape = parseAspect(choice)
        if (shape) aspect.choose(shape)
      }
    })
    // Recording > Start Recording / Stop Recording: a video of the performance window
    const uninstallRecording = installRecording()
    // Edit > Open Snippets File: the file opens in its own editor over the editor area
    const unsubOpenSnippets = window.api.snippets.onOpen(() =>
      useSnippetsStore.getState().setOpen(true)
    )

    // Cmd+N: a new Hydra layer, same as the + tab
    const unsubNewLayer = window.api.actions.onNewLayer(() => {
      useSourcesStore.getState().addLayer()
    })

    // Cmd+W closes the focused layer once confirmed (ConfirmClose); Ctrl+Tab and Ctrl+Shift+Tab cycle through the Hydra layers
    const unsubCloseLayer = window.api.actions.onCloseLayer(() =>
      useSourcesStore.getState().closeFocused()
    )
    const unsubCycleLayer = window.api.actions.onCycleLayer((step) =>
      useSourcesStore.getState().cycleLayer(step)
    )

    // Cmd+O: show or hide the file browser over the patch
    const unsubToggleBrowser = window.api.actions.onToggleBrowser(() =>
      useBrowserStore.getState().toggle()
    )

    // Cmd+P: in and out of the Poiesis layer, leaving the mixer preview if it's on (it hides the
    // editors)
    const unsubTogglePoiesis = window.api.actions.onTogglePoiesis(() => {
      const preview = usePreviewStore.getState()
      const sources = useSourcesStore.getState()
      if (preview.active) {
        preview.toggle()
        // Out of the preview, Cmd+P lands on Poiesis rather than leaving it
        const poiesis = Object.values(sources.active).find(({ manifest }) => manifest.pinned)
        if (poiesis && sources.focused === poiesis.instanceId) return
      }
      sources.togglePoiesis()
    })

    // Typing goes to the editor (or the file browser's search) whenever nothing else needs it
    const uninstallEditorFocus = installEditorFocus()

    // Cmd+1–9 pick a patch, Cmd+[ and Cmd+] step through them
    const uninstallPatchKeys = installPatchKeys()

    // Cmd+;: the Poiesis layer between its text and its config
    const unsubPoiesisSurface = window.api.actions.onTogglePoiesisSurface(togglePoiesisSurface)

    // The close button leaves the full preview; closing or quitting asks about unsaved patches
    const unsubClose = window.api.appClose.onRequested((request) => void requestClose(request))

    // Cmd+G and Cmd+E: the focused patch's graphics and code on or off in the mixer (Poiesis:
    // its text and its config; in the preview mix while preview mode is on, leaving the live mix
    // alone)
    // (Cmd+L: Poiesis's log; with Shift they fade over the mixer's fade time)
    const unsubMixerToggle = window.api.actions.onToggleMixerChannel(toggleMixerChannel)

    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices)
      unsubMixerToggle()
      unsubClose()
      unsubPoiesisSurface()
      uninstallPatchKeys()
      uninstallEditorFocus()
      unsubPerformance()
      unsubActions()
      unsubPreview()
      unsubRunAll()
      unsubFormat()
      unsubSession()
      unsubSavePatch()
      unsubToggleDocs()
      unsubMixerExpand()
      unsubTapTempo()
      unsubDownbeat()
      unsubTypeTempo()
      unsubLens()
      unsubEditHistory()
      unsubTogglePreview()
      unsubTogglePoiesis()
      unsubFullPreview()
      unsubToggleBrowser()
      unsubNewLayer()
      unsubMoveToLayer()
      unsubSnippets()
      unsubOpenSnippets()
      uninstallRecording()
      unsubSyncAspect()
      unsubAspect()
      unsubCloseLayer()
      unsubCycleLayer()
      unsubPreviewSync()
      unsubPreviewExpand()
      unsubLayerOrder()
      setCompositorRef(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPerformanceWindow])

  if (!sourcesLoaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-stone-950 text-stone-100">
        Loading...
      </div>
    )
  }

  return (
    <>
      <Layout />
      <FullPreview />
      <ConfirmClose />
      <CommandSearch />
      <CustomAspect />
      <PresetName />
      <ShortcutHints />
      <PerformanceWindow />
    </>
  )
}

export default App
