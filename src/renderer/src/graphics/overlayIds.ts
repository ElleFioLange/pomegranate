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
