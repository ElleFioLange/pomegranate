import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { ActiveSource } from '@renderer/sources/types'
import type { PoiesisState } from './store'

/** Whether the Poiesis layer has a config to work with (a file, or text typed in) */
export function hasConfig(state: PoiesisState): boolean {
  return state.configPath !== null || state.config.trim() !== ''
}

/**
 * Switching to Poiesis puts you somewhere you can type straight away: the text editor (the
 * browser hides; the editor takes the focus, see ui/components/poiesis/Editor.tsx), or, with no
 * config open yet, the config browser's search.
 */
const WATCHING = Symbol.for('pomegranate.poiesisWatchingFocus')
const flags = globalThis as { [WATCHING]?: () => void }
// Replace the subscription on hot reload instead of adding a second one
flags[WATCHING]?.()
flags[WATCHING] = useSourcesStore.subscribe((state, previous) => {
  if (state.focused === previous.focused || !state.focused) return
  const source = state.active[state.focused]
  if (source?.manifest.id !== 'poiesis') return
  const poiesis = (source as ActiveSource<PoiesisState>).useStore.getState()
  useBrowserStore.getState().setOpen(!hasConfig(poiesis))
})
