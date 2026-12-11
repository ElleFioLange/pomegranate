import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'
import { createPoiesisStore } from './store'
import { overlayId } from '@renderer/graphics/overlayIds'

export default function init(instanceId) {
  const usePoiesisStore = createPoiesisStore(instanceId)
  const { addEditorSource } = useGraphicsStore.getState()

  addEditorSource({ id: instanceId, initParams: { enabled: true } })
  // The config is a second overlay with its own mixer channel, off until you turn it on
  addEditorSource({ id: overlayId(instanceId, 'config'), initParams: { enabled: false } })
  // The log of lines that ran is a third, on like the text (Cmd+Shift+E while Poiesis is focused)
  addEditorSource({ id: overlayId(instanceId, 'log'), initParams: { enabled: true } })

  return usePoiesisStore
}
