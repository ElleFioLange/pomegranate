import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { endPreview, previewFocused } from '@renderer/sources/hydra/patchPreview'
import { formatFocused, formatLayer } from '@renderer/sources/hydra/format'
import { flagIfInvalid } from '@renderer/sources/hydra/validate'
import { editorView } from '@renderer/sources/hydra/editorViews'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'
import { pinnedRange, pinSelection } from '@renderer/sources/hydra/pinnedSelection'

// The editor handles these shortcuts itself (so CodeMirror doesn't also act on them, e.g.
// Cmd+Enter inserting a blank line), and the app menu may fire for the same key press.
// Whichever comes second within this window is skipped.
const SAME_PRESS_MS = 150
const lastCall: Record<string, number> = {}
export function once(action: string): boolean {
  const now = performance.now()
  if (now - (lastCall[action] ?? -Infinity) < SAME_PRESS_MS) return false
  lastCall[action] = now
  return true
}

// Hydra patches are formatted on evaluation, then run as formatted. `all`: as part of Run All
// Layers, which a source can handle its own way (`runAll`)
export async function evaluate(source: ActiveSource, all = false) {
  try {
    await formatLayer(source.instanceId)
    await flagIfInvalid(source.instanceId)
    const runIt = (all && source.runAll) || source.process
    await runIt(source.instanceId)
  } catch (error) {
    console.error(`[run] ${source.name} failed:`, error)
  }
}

/** Run All Layers (Cmd/Ctrl+Alt+Enter): re-evaluate every active source, e.g. each Hydra layer's patch. */
export default function run() {
  if (!once('runAll')) return
  const { active } = useSourcesStore.getState()
  for (const source of Object.values(active)) void evaluate(source, true)
  endPreview()
}

/**
 * Run (Cmd/Ctrl+Shift+Enter and the play button): re-evaluate only the focused layer's patch.
 * In preview mode it switches the live mix to the preview mix at once instead.
 */
export function runFocused() {
  if (!once('runFocused')) return
  const preview = usePreviewStore.getState()
  if (preview.active) return preview.fadeToLive()
  const { active, focused } = useSourcesStore.getState()
  const source = focused ? active[focused] : undefined
  if (!source) return
  void evaluate(source)
  endPreview(source.instanceId)
}

/**
 * The code to preview on its own: the focused editor's selection, which it pins (a border round
 * it, pinnedSelection.ts), or with nothing selected the code pinned before, as edited since.
 * '' for the whole patch.
 */
function selectedText(instanceId: string | null): string {
  const view = instanceId ? editorView(instanceId) : undefined
  if (!view) return ''
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to).trim()
  if (selected) {
    pinSelection(view, { from, to })
    return selected
  }
  const pinned = pinnedRange(view)
  return pinned ? view.state.sliceDoc(pinned.from, pinned.to).trim() : ''
}

/**
 * Preview (Cmd/Ctrl+Enter): show the focused Hydra layer's edits without running them on the
 * layer. With code selected, only what that code draws is shown, and the patch isn't formatted,
 * so the selection stays put for the next try. The selection stays pinned, so the next Cmd+Enter
 * shows it again, edits and all, until the preview ends.
 */
export function previewPatch() {
  if (!once('preview')) return
  // In preview mode it fades the live mix to the preview mix instead, over the fade setting
  const preview = usePreviewStore.getState()
  if (preview.active) return preview.cutToLive()
  const { focused } = useSourcesStore.getState()
  const selection = selectedText(focused)
  if (selection) {
    void previewFocused(selection)
    return
  }
  void formatFocused()
    .then(() => (focused ? flagIfInvalid(focused) : undefined))
    .then(() => previewFocused())
}

/** Format Patch (Cmd/Ctrl+F): format the focused layer's patch without running it. */
export function formatPatch() {
  if (!once('format')) return
  void formatFocused()
}
