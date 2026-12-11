import Hydra from 'hydra-synth'
import { create } from 'zustand'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from './store'
import { evalPatch } from './process'
import { isContextLost } from '@renderer/utils/webgl'
import { MAX_OUTPUTS, registerHydra } from './outputs'
import { currentResolution, followAspect } from './resolution'
import { followBeatClock } from '@renderer/graphics/beatClock'
import { editorView } from './editorViews'
import { pinSelection } from './pinnedSelection'

type HydraInstance = HydraState['hydra']

interface PatchPreviewState {
  /** The hidden Hydra instance that previews patches. Created with the first Hydra layer. */
  hydra: HydraInstance | null
  canvas: HTMLCanvasElement | null
  /** The layer whose edited patch the preview is showing, if any */
  instanceId: string | null
  /** Error from the last preview evaluation, shown in the editor */
  error: string | null
  /** The selected code the preview shows on its own, or null for the whole patch */
  selection: string | null
  setPreviewing: (instanceId: string | null, selection?: string | null) => void
  setError: (error: string | null) => void
}

export const usePatchPreviewStore = create<PatchPreviewState>((set) => ({
  hydra: null,
  canvas: null,
  instanceId: null,
  error: null,
  selection: null,
  setPreviewing: (instanceId, selection = null) => set({ instanceId, error: null, selection }),
  setError: (error) => set({ error })
}))

function hydraLayer(instanceId: string | null): ActiveSource<HydraState> | undefined {
  if (!instanceId) return undefined
  const source = useSourcesStore.getState().active[instanceId]
  return source?.manifest.id === 'hydra' ? (source as ActiveSource<HydraState>) : undefined
}

let looping = false

/**
 * Creates the hidden preview instance once, or again if its WebGL context was lost (see
 * utils/webgl). It is never added to the compositor, so it stays out of the mixer, the monitors
 * and the performance output. While a layer is being previewed, a rAF loop drives it on the
 * layer's own clock (time and speed), so the preview lines up with what the layer is playing.
 */
export function ensurePatchPreview(): void {
  const current = usePatchPreviewStore.getState()
  if (current.hydra && !isContextLost(current.canvas)) return

  const canvas = document.createElement('canvas')
  const { width, height } = currentResolution()
  canvas.width = width
  canvas.height = height
  canvas.getContext('webgl', { preserveDrawingBuffer: true })

  // Required for hydra's audio detection to work
  const parent = document.createElement('div')
  parent.appendChild(canvas)

  const hydra = new Hydra({
    detectAudio: true,
    canvas,
    makeGlobal: false,
    precision: 'highp',
    autoLoop: false
  })
  registerHydra(hydra)
  followBeatClock(hydra)
  followAspect(hydra)
  usePatchPreviewStore.setState({ hydra, canvas })

  if (looping) return
  looping = true
  const loop = () => {
    const { hydra, instanceId, setPreviewing } = usePatchPreviewStore.getState()
    if (hydra && instanceId) {
      const layer = hydraLayer(instanceId)
      const layerHydra = layer?.useStore.getState().hydra
      if (!layer || !layerHydra) {
        // The layer was closed
        setPreviewing(null)
      } else if (useSourcesStore.getState().focused === instanceId) {
        hydra.synth.time = layerHydra.synth.time
        hydra.tick(0)
      }
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

/**
 * A patch that shows only `selection`: the whole patch runs first, so the variables, sources and
 * outputs the selection uses are there, then the selection runs again in a block of its own and
 * its output is rendered. A chain that draws nowhere, like noise(3).scale(2), is sent to a spare
 * output (the highest of o4–o7 the patch doesn't use); code with .out() shows the first output
 * it draws to; code that calls render() decides for itself.
 */
export function selectionPatch(patch: string, selection: string): string {
  const code = selection.trim().replace(/;+$/, '')
  if (/\brender\s*\(/.test(code)) return `${patch}\n{\n${code}\n}\n`
  const out = /\.out\s*\(\s*(o\d)?\s*\)/.exec(code)
  if (out) return `${patch}\n{\n${code}\n}\nrender(${out[1] ?? 'o0'})\n`
  const spare =
    Array.from({ length: MAX_OUTPUTS - 4 }, (_, i) => `o${MAX_OUTPUTS - 1 - i}`).find(
      (name) => !new RegExp(`\\b${name}\\b`).test(patch)
    ) ?? 'o0'
  return `${patch}\n{\n(${code})\n  .out(${spare})\n}\nrender(${spare})\n`
}

/**
 * Cmd+Enter: load the focused layer's edited patch into the preview instance and show it. With
 * `selection`, only what that code draws is shown (see selectionPatch). If the rest of the patch
 * doesn't run, the selection is tried on its own.
 */
export async function previewFocused(selection?: string): Promise<void> {
  const { focused } = useSourcesStore.getState()
  const layer = hydraLayer(focused)
  if (!layer || !focused) return
  ensurePatchPreview()
  const { hydra, setPreviewing, setError, instanceId: before } = usePatchPreviewStore.getState()
  // Another layer's preview ends here: its pinned selection goes with it
  const beforeView = before && before !== focused ? editorView(before) : undefined
  if (beforeView) pinSelection(beforeView, null)
  const { shader, speed } = layer.useStore.getState()
  setPreviewing(focused, selection || null)
  const attempts = selection
    ? [selectionPatch(shader, selection), selectionPatch('', selection)]
    : [shader]
  for (const [index, code] of attempts.entries()) {
    try {
      // Start each preview from a clean slate (hush also renders o0 again), so outputs a previous
      // preview set up, maybe for another layer, don't leak in: the patch shows as it would run
      // from scratch.
      hydra.synth.hush()
      await evalPatch(hydra.synth, code)
      // The layer's speed control wins over any `speed = ...` in the patch, as on the layer
      hydra.synth.speed = speed
      return
    } catch (error) {
      if (index < attempts.length - 1) continue
      console.error('[patch preview] evaluation failed:', error)
      setError(error instanceof Error ? error.message : String(error))
    }
  }
}

/** Back to the layer's live output, without running anything; a pinned selection goes too. */
export function endPreview(instanceId?: string): void {
  const { instanceId: previewing, setPreviewing } = usePatchPreviewStore.getState()
  if (previewing && (instanceId === undefined || previewing === instanceId)) {
    const view = editorView(previewing)
    if (view) pinSelection(view, null)
    setPreviewing(null)
  }
}
