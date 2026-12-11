import Header from './common/Header'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useMemo } from 'react'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'
import PreviewStage from './PreviewStage'
import { runFocused } from '@renderer/utils/actions/run'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { ConfigBrowser, PatchBrowser } from './FileSystem'
import PreviewPip from '@renderer/sources/hydra/ui/PreviewPip'
import ValidityIndicator from '@renderer/sources/hydra/ui/ValidityIndicator'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'
import Stage from './Stage'
import type { PoiesisState } from '@renderer/sources/poiesis/store'
import { togglePoiesisSurface } from '@renderer/sources/poiesis/surface'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'
import { useSnippetsStore } from '@renderer/stores/useSnippetsStore'
import RecordingBadge from '@renderer/recording/RecordingBadge'
import LensBadge from './LensBadge'
import SnippetsEditor from './SnippetsEditor'

const NO_EDITORS = {}
const NO_EDITORS_ORDER: string[] = []

/** The program's graphics, without text overlays, behind the Poiesis editor */
function ProgramBackground() {
  const compositor = useGraphicsStore((state) => state.compositorRef)
  return (
    <div className="absolute inset-0 pointer-events-none">
      <Stage
        compositor={compositor}
        outputId="poiesis-background"
        editors={NO_EDITORS}
        editorsOrder={NO_EDITORS_ORDER}
        environment="preview"
      />
    </div>
  )
}

function AddLayer() {
  const addLayer = useSourcesStore((state) => state.addLayer)
  return (
    <button
      className="size-4.5 shrink-0 p-0 mt-1 flex justify-center items-center place-self-center my-auto"
      onClick={addLayer}
      {...hint('New Hydra layer', SHORTCUTS.newLayer)}
    >
      +
    </button>
  )
}

function BrowserButton() {
  const { open, toggle } = useBrowserStore()
  return (
    <button
      className={`h-5 px-2 py-0 text-xs border-stone-600 ${open ? 'bg-highlight border-highlight text-stone-50' : ''}`}
      onClick={toggle}
      {...hint(`${open ? 'Hide' : 'Show'} the file browser`, SHORTCUTS.toggleBrowser)}
      aria-pressed={open}
    >
      files
    </button>
  )
}

/** Always there on the Poiesis layer, top right: Cmd+L does the same */
function SurfaceButton({ instance }: { instance: ActiveSource<PoiesisState> }) {
  const openSurface = instance.useStore((state) => state.openSurface)
  return (
    <button
      className="h-5 px-2 py-0 text-xs border-stone-600"
      onClick={togglePoiesisSurface}
      {...hint('Switch between the text and its config', SHORTCUTS.poiesisSurface)}
    >
      {openSurface === 'poiesis' ? 'switch to config' : 'switch to poiesis'}
    </button>
  )
}

function PlayButton() {
  return (
    <button
      className="h-5 px-2 py-0 flex items-center gap-1 text-xs border-stone-600"
      onClick={runFocused}
      {...hint('Run this patch', SHORTCUTS.runPatch, [SHORTCUTS.previewPatch, 'preview'])}
    >
      <svg width="8" height="9" viewBox="0 0 8 9" aria-hidden="true">
        <path d="M0 0L8 4.5L0 9Z" fill="currentColor" />
      </svg>
      run
    </button>
  )
}

export default function Workspace() {
  const { active, focused } = useSourcesStore()
  const previewActive = usePreviewStore((state) => state.active)
  const browserOpen = useBrowserStore((state) => state.open)
  const snippetsOpen = useSnippetsStore((state) => state.open)

  const focusedSurface = useMemo(
    () => Object.values(active).find(({ instanceId }) => instanceId === focused),
    [active, focused]
  )

  const isHydra = focusedSurface?.manifest.id === 'hydra'
  const isPoiesis = focusedSurface?.manifest.id === 'poiesis'

  return (
    <div className="size-full flex flex-col">
      <Header
        title="POMEGRANATE"
        showTabs
        status={<RecordingBadge />}
        actions={
          focusedSurface && !previewActive ? (
            <>
              {(isHydra || isPoiesis) && <BrowserButton />}
              {isPoiesis && (
                <SurfaceButton instance={focusedSurface as ActiveSource<PoiesisState>} />
              )}
              <PlayButton />
            </>
          ) : null
        }
      >
        <AddLayer />
      </Header>
      {/* The editor fills the panel; the graphics behind it take the picture's shape (--aspect) */}
      <div className="grow min-h-0 bg-stone-950">
        <div className="relative size-full">
          {previewActive ? (
            <PreviewStage />
          ) : focusedSurface === undefined ? (
            <div className="grid place-items-center">No surface selected</div>
          ) : (
            <>
              {focusedSurface.manifest.id === 'poiesis' ? <ProgramBackground /> : null}

              {/* Renderer layers (no interaction) */}
              {focusedSurface && focused && focusedSurface.Renderer ? (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none @container-[size]">
                  <div className="w-[min(100cqw,calc(100cqh*var(--aspect)))] aspect-(--aspect) bg-black">
                    <focusedSurface.Renderer instanceId={focused} />
                  </div>
                </div>
              ) : null}

              {/* Source main layers (interactable) */}
              {focusedSurface.Workspace ? (
                <div className="absolute size-full overflow-hidden">
                  <focusedSurface.Workspace
                    key={focusedSurface.instanceId}
                    instanceId={focusedSurface.instanceId}
                    environment="main"
                  />
                </div>
              ) : null}

              {isHydra ? <ValidityIndicator instanceId={focusedSurface.instanceId} /> : null}
              {isHydra ? <PreviewPip instanceId={focusedSurface.instanceId} /> : null}

              {isHydra && browserOpen ? (
                <PatchBrowser instance={focusedSurface as ActiveSource<HydraState>} />
              ) : null}
              {/* Cmd+Shift+I's indicator, over the editor's top right corner */}
              {isHydra ? <LensBadge /> : null}
              {isPoiesis && browserOpen ? (
                <ConfigBrowser instance={focusedSurface as ActiveSource<PoiesisState>} />
              ) : null}
            </>
          )}
          {snippetsOpen ? <SnippetsEditor /> : null}
        </div>
      </div>
    </div>
  )
}
