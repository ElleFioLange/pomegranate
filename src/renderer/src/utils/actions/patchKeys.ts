import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useConfirmCloseStore } from '@renderer/stores/useConfirmCloseStore'
import { useMixerPresetsStore } from '@renderer/stores/useMixerPresetsStore'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'

const isMac = navigator.platform.toUpperCase().includes('MAC')

/**
 * Cmd/Ctrl+1–9 focus the first to ninth patch (in tab order); Cmd/Ctrl+[ and ] step to the
 * previous and next patch, wrapping, and work from Poiesis too. Caught on the window before
 * anything else, so the editors' own Cmd+[ / Cmd+] (indent) never see them.
 * Cmd/Ctrl+Alt (Option on a Mac)+1–9 recall the first to ninth mixer preset: a fade on the live
 * mix, or straight into the preview mix while preview mode is on (as clicking it does). Matched
 * on the key's code, since Option changes the character a digit key types on a Mac.
 */
export function installPatchKeys(): () => void {
  const onKey = (event: KeyboardEvent) => {
    const mod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
    if (!mod) return
    // The close confirmation has the keyboard while it's open, and so do the preset dialogs
    if (useConfirmCloseStore.getState().pending) return
    const presets = useMixerPresetsStore.getState()
    if (presets.naming) return

    const digit = /^Digit([1-9])$/.exec(event.code)
    if (event.altKey) {
      if (!digit || event.shiftKey) return
      event.preventDefault()
      event.stopPropagation()
      const preset = presets.presets[Number(digit[1]) - 1]
      if (!preset) return
      const preview = usePreviewStore.getState()
      if (preview.active) preview.applyMix(preset)
      else presets.fadeLiveTo(preset)
      return
    }
    if (event.shiftKey) return

    const { selectLayer, cycleLayer } = useSourcesStore.getState()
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
