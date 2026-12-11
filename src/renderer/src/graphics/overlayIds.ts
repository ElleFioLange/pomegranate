/**
 * A source can put more than one editor overlay in the mixer: its main one is keyed by its
 * instance id, and each extra one by `${instanceId}/${channel}` (Poiesis: `/config`, `/log`).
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

/** The mixer keys: Cmd+G, Cmd+E and Cmd+Shift+E (Poiesis's log) */
export type ToggleKey = 'graphics' | 'editors' | 'log'

/**
 * The mixer channel Cmd+G (`graphics`) or Cmd+E (`editors`) turns on and off for a layer: its
 * graphics and its code. A layer with no graphics (Poiesis) has Cmd+G on its main overlay (the
 * text), Cmd+E on its config and Cmd+Shift+E (`log`) on its log. Null when the layer has no such
 * channel (so Cmd+Shift+E does nothing unless Poiesis is focused).
 */
export function toggleTarget(
  instanceId: string,
  key: ToggleKey,
  mix: Mix
): { id: string; channel: 'graphics' | 'editors' } | null {
  if (key === 'log') {
    const log = overlayId(instanceId, 'log')
    return mix.editors[log] ? { id: log, channel: 'editors' } : null
  }
  if (mix.graphics[instanceId]) {
    if (key === 'graphics') return { id: instanceId, channel: 'graphics' }
    return mix.editors[instanceId] ? { id: instanceId, channel: 'editors' } : null
  }
  if (key === 'graphics')
    return mix.editors[instanceId] ? { id: instanceId, channel: 'editors' } : null
  const config = overlayId(instanceId, 'config')
  if (mix.editors[config]) return { id: config, channel: 'editors' }
  const extra = extraOverlays(instanceId, mix.editorsOrder).find((id) => mix.editors[id])
  return extra ? { id: extra, channel: 'editors' } : null
}
