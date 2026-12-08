/**
 * A source can put more than one editor overlay in the mixer: its main one is keyed by its
 * instance id, and each extra one by `${instanceId}/${channel}` (Poiesis: `/config`).
 */
export const overlayId = (instanceId: string, channel: string): string => `${instanceId}/${channel}`

/** The layer an overlay belongs to, and its channel (undefined for the main overlay) */
export function splitOverlayId(id: string): { instanceId: string; channel?: string } {
  const slash = id.indexOf('/')
  return slash === -1
    ? { instanceId: id }
    : { instanceId: id.slice(0, slash), channel: id.slice(slash + 1) }
}

/** A layer's extra overlays, in mixer order */
export const extraOverlays = (instanceId: string, editorsOrder: string[]): string[] =>
  editorsOrder.filter((id) => id.startsWith(`${instanceId}/`))

type Mix = {
  graphics: Record<string, unknown>
  editors: Record<string, unknown>
  editorsOrder: string[]
}

/**
 * The mixer channel Cmd+G (`graphics`) or Cmd+E (`editors`) turns on and off for a layer: its
 * graphics and its code. A layer with no graphics (Poiesis) has Cmd+G on its main overlay (the
 * text) and Cmd+E on its first extra one (the config). Null when the layer has no such channel.
 */
export function toggleTarget(
  instanceId: string,
  key: 'graphics' | 'editors',
  mix: Mix
): { id: string; channel: 'graphics' | 'editors' } | null {
  if (mix.graphics[instanceId]) {
    if (key === 'graphics') return { id: instanceId, channel: 'graphics' }
    return mix.editors[instanceId] ? { id: instanceId, channel: 'editors' } : null
  }
  if (key === 'graphics')
    return mix.editors[instanceId] ? { id: instanceId, channel: 'editors' } : null
  const extra = extraOverlays(instanceId, mix.editorsOrder).find((id) => mix.editors[id])
  return extra ? { id: extra, channel: 'editors' } : null
}
