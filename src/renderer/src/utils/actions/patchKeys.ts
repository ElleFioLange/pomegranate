import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useConfirmCloseStore } from '@renderer/stores/useConfirmCloseStore'

const isMac = navigator.platform.toUpperCase().includes('MAC')

/**
 * Cmd/Ctrl+1–9 focus the first to ninth patch (in tab order); Cmd/Ctrl+[ and ] step to the
 * previous and next patch, wrapping, and work from Poiesis too. Caught on the window before
 * anything else, so the editors' own Cmd+[ / Cmd+] (indent) never see them.
 */
export function installPatchKeys(): () => void {
  const onKey = (event: KeyboardEvent) => {
    const mod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
    if (!mod || event.altKey || event.shiftKey) return
    // The close confirmation has the keyboard while it's open
    if (useConfirmCloseStore.getState().pending) return

    const { selectLayer, cycleLayer } = useSourcesStore.getState()
    const digit = /^Digit([1-9])$/.exec(event.code)
    if (digit) selectLayer(Number(digit[1]) - 1)
    else if (event.key === '[' || event.code === 'BracketLeft') cycleLayer(-1)
    else if (event.key === ']' || event.code === 'BracketRight') cycleLayer(1)
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('keydown', onKey, true)
  return () => window.removeEventListener('keydown', onKey, true)
}
