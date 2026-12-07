import { useSourcesStore } from './useSourcesStore'
import { usePreviewStore } from './usePreviewStore'
import type { HydraState, PerformanceText } from '@renderer/sources/hydra/store'
import type { PoiesisState, TextStyle } from '@renderer/sources/poiesis/store'
import type { ActiveSource } from '@renderer/sources/types'

/**
 * The text settings in Controls (a patch's code text, Poiesis's text style). While preview mode
 * is on they're set on the preview mix only (`usePreviewStore.text`, by instance id) and drawn
 * on the preview stage; sending the preview to live moves them to the layers, numbers
 * interpolating over the fade.
 */
export type TextSettings = PerformanceText | TextStyle

/** A layer's own (live) text settings; undefined for a source without any */
export function liveText(instanceId: string): TextSettings | undefined {
  const source = useSourcesStore.getState().active[instanceId]
  if (!source) return undefined
  if (source.manifest.id === 'hydra')
    return (source as ActiveSource<HydraState>).useStore.getState().performanceText
  if (source.manifest.id === 'poiesis')
    return (source as ActiveSource<PoiesisState>).useStore.getState().textStyle
  return undefined
}

function setLiveText(instanceId: string, settings: Partial<TextSettings>) {
  const source = useSourcesStore.getState().active[instanceId]
  if (!source) return
  if (source.manifest.id === 'hydra')
    (source as ActiveSource<HydraState>).useStore
      .getState()
      .setPerformanceText(settings as Partial<PerformanceText>)
  else if (source.manifest.id === 'poiesis')
    (source as ActiveSource<PoiesisState>).useStore
      .getState()
      .setTextStyle(settings as Partial<TextStyle>)
}

/** The text settings the preview mix shows for a layer: its own until changed in preview */
export function previewText<T extends TextSettings>(instanceId: string): T | undefined {
  return (usePreviewStore.getState().text[instanceId] ?? liveText(instanceId)) as T | undefined
}

/**
 * Text settings to draw: the preview mix's on the preview stage, the layer's own elsewhere.
 * `live` is the layer's own, read from its store by the caller (so it re-renders on changes).
 */
export function useShownText<T extends TextSettings>(
  instanceId: string,
  live: T,
  environment: string | undefined
): T {
  const override = usePreviewStore((state) =>
    environment === 'preview' ? state.text[instanceId] : undefined
  )
  return (override as T | undefined) ?? live
}

/**
 * Moves the preview mix's text settings onto the layers. Returns a step for the mix's fade:
 * called with 0…1, it switches fonts, alignment and the like at the start and interpolates the
 * numbers (sizes, positions); 1 lands exactly on the preview's settings.
 */
export function textTween(): (t: number) => void {
  const { text } = usePreviewStore.getState()
  const tweens = Object.entries(text).flatMap(([instanceId, to]) => {
    const from = liveText(instanceId)
    if (!from) return []
    const fixed: Record<string, unknown> = {}
    const numbers: [key: string, from: number, to: number][] = []
    for (const [key, value] of Object.entries(to)) {
      const start = (from as Record<string, unknown>)[key]
      if (typeof value === 'number' && typeof start === 'number') numbers.push([key, start, value])
      else fixed[key] = value
    }
    return [{ instanceId, to, fixed, numbers, started: false }]
  })
  return (t) => {
    for (const tween of tweens) {
      if (t >= 1) {
        setLiveText(tween.instanceId, tween.to)
        continue
      }
      const updates: Record<string, unknown> = tween.started ? {} : { ...tween.fixed }
      tween.started = true
      for (const [key, from, to] of tween.numbers) updates[key] = from + (to - from) * t
      setLiveText(tween.instanceId, updates as Partial<TextSettings>)
    }
  }
}
