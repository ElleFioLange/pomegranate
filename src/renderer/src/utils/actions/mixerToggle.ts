import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'
import { snapshotMix, useMixerPresetsStore } from '@renderer/stores/useMixerPresetsStore'
import { toggleTarget, ToggleKey } from '@renderer/graphics/overlayIds'

// The Poiesis editors bind Cmd+L and Cmd+Shift+L themselves (CodeMirror would select the line),
// and the app menu may fire for the same key press; whichever comes second is skipped
const SAME_PRESS_MS = 150
const lastPress: Record<string, number> = {}

// The mix the last of these fades is going to, while it runs: pressing a key again mid-fade
// (the same channel turns back, another joins) starts from there, not from the alphas partway
let fadingTo: ReturnType<typeof snapshotMix> | null = null

/**
 * Cmd+G / Cmd+E / Cmd+L (Poiesis's log): turn the focused layer's channel on or off at once. With
 * `fade` (the same keys with Shift) it fades in or out over the mixer's fade time instead, through
 * the mixer's crossfade (`fadeLiveTo`). In preview mode it acts on the preview mix, at once.
 */
export function toggleMixerChannel(key: ToggleKey, fade: boolean): void {
  const press = `${key}:${fade}`
  const now = performance.now()
  if (now - (lastPress[press] ?? -Infinity) < SAME_PRESS_MS) return
  lastPress[press] = now

  const { focused } = useSourcesStore.getState()
  const preview = usePreviewStore.getState()
  const mix = preview.active ? preview : useGraphicsStore.getState()
  const target = focused ? toggleTarget(focused, key, mix) : null
  const current = target ? mix[target.channel][target.id] : undefined
  if (!target || !current) return

  const presets = useMixerPresetsStore.getState()
  if (!presets.fading) fadingTo = null

  if (!fade || preview.active) {
    // A cut mid-fade lands where the fade was going, with this channel switched
    const from = preview.active ? undefined : fadingTo?.[target.channel][target.id]
    if (from) {
      presets.cancelFade()
      const end = fadingTo!
      fadingTo = null
      end[target.channel][target.id] = { ...from, enabled: !from.enabled }
      presets.fadeLiveTo(end, 0)
      return
    }
    mix.updateParams(target.id, target.channel, { enabled: !current.enabled })
    return
  }
  const end = fadingTo ?? snapshotMix(useGraphicsStore.getState())
  const was = end[target.channel][target.id] ?? current
  end[target.channel][target.id] = { ...was, enabled: !was.enabled }
  fadingTo = end
  // fadeLiveTo takes its own copy's values as it goes; ours stays the target
  presets.fadeLiveTo(structuredClone(end))
}
