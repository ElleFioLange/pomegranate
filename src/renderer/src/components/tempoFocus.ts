import { useDocsStore } from '@renderer/stores/useDocsStore'

/** The beat clock's tempo box's element id, so Cmd+Shift+T can focus it (focusTempo) */
export const TEMPO_INPUT_ID = 'beat-clock-tempo'

/** Cmd+Shift+T: put the cursor in the tempo box (closing the docs, which cover it) */
export function focusTempo(): void {
  useDocsStore.getState().close()
  requestAnimationFrame(() => document.getElementById(TEMPO_INPUT_ID)?.focus())
}
