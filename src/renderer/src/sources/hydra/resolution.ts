import { useAspectStore } from '@renderer/stores/useAspectStore'
import { isContextLost } from '@renderer/utils/webgl'

/**
 * Hydra draws at the performance window's shape (View > Sync Aspect Ratios), so a circle stays
 * round on a 4:3 projector or a portrait screen instead of being stretched from 16:9. Every
 * shape gets about as many pixels as 1920×1080, so the GPU does the same work whatever the
 * shape: 16:9 is 1920×1080, 4:3 is about 1662×1246, 9:16 is 1080×1920.
 */
const PIXELS = 1920 * 1080

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

export function resolutionFor(aspect: number): { width: number; height: number } {
  const width = even(Math.sqrt(PIXELS * aspect))
  return { width, height: even(width / aspect) }
}

export const currentResolution = () => resolutionFor(useAspectStore.getState().aspect)

type Resizable = {
  width: number
  height: number
  canvas: HTMLCanvasElement
  setResolution: (width: number, height: number) => void
}

// Held weakly, so a closed layer's instances aren't kept alive here
const followers = new Set<WeakRef<Resizable>>()

/** Resizes one instance to the current shape. False if it's gone and should be dropped. */
function fit(hydra: Resizable): boolean {
  if (isContextLost(hydra.canvas)) return false
  const { width, height } = currentResolution()
  if (hydra.width === width && hydra.height === height) return true
  try {
    hydra.setResolution(width, height)
    return true
  } catch (e) {
    console.error('Hydra resize failed:', e)
    return false
  }
}

/**
 * Keeps a Hydra instance at the performance window's shape: resizes it now, and again each time
 * the aspect ratios are synced. Its canvas, outputs (o0–o7) and sources (s0–s3) all follow.
 */
export function followAspect(hydra: unknown): void {
  const instance = hydra as Resizable
  if (fit(instance)) followers.add(new WeakRef(instance))
}

useAspectStore.subscribe((state, previous) => {
  if (state.aspect === previous.aspect) return
  for (const ref of followers) {
    const hydra = ref.deref()
    if (!hydra || !fit(hydra)) followers.delete(ref)
  }
})
