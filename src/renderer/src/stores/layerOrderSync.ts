import { useGraphicsStore } from './useGraphicsStore'
import { useSourcesStore } from './useSourcesStore'

/**
 * Keeps the layer tabs in the live mixer's order (top of the mixer = first tab), so Cmd+1–9,
 * Cmd+[ / ], Ctrl+Tab and the Controls' patch numbers line up with the mixer. Tab order is the
 * order of `useSourcesStore`'s `active`, so this rebuilds it whenever the live `graphicsOrder`
 * changes (dragging a layer, a preset, a preview sent to live, a session opening). Pinned layers
 * (Poiesis) and layers the mixer doesn't list keep their places after the ordered ones.
 */
export function syncLayerOrder(): void {
  const { graphicsOrder } = useGraphicsStore.getState()
  const { active } = useSourcesStore.getState()
  const ids = Object.keys(active)
  const ordered = graphicsOrder.filter((id) => active[id] && !active[id].manifest.pinned)
  const rest = ids.filter((id) => !ordered.includes(id))
  const next = [...ordered, ...rest]
  if (next.every((id, i) => id === ids[i])) return
  useSourcesStore.setState({ active: Object.fromEntries(next.map((id) => [id, active[id]])) })
}

/** Follows the live mixer's order from now on; returns the unsubscribe */
export function setupLayerOrderSync(): () => void {
  syncLayerOrder()
  return useGraphicsStore.subscribe((state, previous) => {
    if (state.graphicsOrder !== previous.graphicsOrder) syncLayerOrder()
  })
}
