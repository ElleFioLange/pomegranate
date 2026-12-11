import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import type { PoiesisState } from './store'
import { focusHome } from '@renderer/utils/editorFocus'
import { toggleMixerChannel } from '@renderer/utils/actions/mixerToggle'

// The Poiesis editors bind Cmd+; themselves, and the app menu may fire for the same key press;
// whichever comes second within this window is skipped.
const SAME_PRESS_MS = 150
let lastToggle = -Infinity

/** Cmd/Ctrl+; and the header button: switch the focused Poiesis layer between text and config. */
export function togglePoiesisSurface(): void {
  const now = performance.now()
  if (now - lastToggle < SAME_PRESS_MS) return
  lastToggle = now
  const { active, focused } = useSourcesStore.getState()
  const source = focused ? active[focused] : undefined
  if (source?.manifest.id !== 'poiesis') return
  const { openSurface, setOpenSurface } = (source as ActiveSource<PoiesisState>).useStore.getState()
  setOpenSurface(openSurface === 'poiesis' ? 'config' : 'poiesis')
  // Typing goes into whichever editor now shows, once it's mounted
  requestAnimationFrame(focusHome)
}

/**
 * For the Poiesis editors' keymaps: Mod-; switches surface, and Mod-l / Mod-Shift-l turn the log
 * channel on and off (cut / fade) instead of CodeMirror selecting the line
 */
export const surfaceKeys = [
  {
    key: 'Mod-;',
    run: () => {
      togglePoiesisSurface()
      return true
    }
  },
  {
    key: 'Mod-l',
    run: () => {
      toggleMixerChannel('log', false)
      return true
    }
  },
  {
    key: 'Mod-Shift-l',
    run: () => {
      toggleMixerChannel('log', true)
      return true
    }
  }
]
