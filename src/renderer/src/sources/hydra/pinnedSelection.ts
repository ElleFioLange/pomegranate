import { StateEffect, StateField } from '@codemirror/state'
import { EditorView, layer, RectangleMarker } from '@codemirror/view'

/**
 * The selection Preview Patch (Cmd+Enter) last showed on its own, kept so the next Cmd+Enter
 * previews it again without selecting it: a range in the Hydra editor with a red border round it.
 * It follows edits, and an edit at either edge grows it (typing `.scroll()` right after a selected
 * `osc().rotate()` makes it `osc().rotate().scroll()`). Selecting other code and pressing
 * Cmd+Enter pins that instead; leaving the preview (Escape, the corner picture, Run) lets it go.
 * Added to an editor the first time it pins something.
 */

type Pinned = { from: number; to: number } | null

const setPinned = StateEffect.define<Pinned>()

const pinnedField = StateField.define<Pinned>({
  create: () => null,
  update(pinned, tr) {
    for (const effect of tr.effects) if (effect.is(setPinned)) return effect.value
    if (!pinned || !tr.docChanged) return pinned
    // The start keeps text typed just before it, the end keeps text typed just after it
    const from = tr.changes.mapPos(pinned.from, -1)
    const to = tr.changes.mapPos(pinned.to, 1)
    return to > from ? { from, to } : null
  }
})

/**
 * One box round the pinned code: from the leftmost to the rightmost character it covers on any
 * line (leading indentation left out), top of its first line to the bottom of its last. Lines
 * outside the drawn viewport are skipped. In the scroller's coordinates, as the layer wants.
 */
function pinnedBox(view: EditorView, from: number, to: number): RectangleMarker[] {
  const { doc } = view.state
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (let n = doc.lineAt(from).number; n <= doc.lineAt(to).number; n++) {
    const line = doc.line(n)
    let start = Math.max(line.from, from)
    const end = Math.min(line.to, to)
    while (start < end && /\s/.test(doc.sliceString(start, start + 1))) start++
    if (start >= end) continue
    const a = view.coordsAtPos(start, 1)
    const b = view.coordsAtPos(end, -1)
    if (!a || !b) continue
    left = Math.min(left, a.left)
    right = Math.max(right, b.right)
    top = Math.min(top, a.top, b.top)
    bottom = Math.max(bottom, a.bottom, b.bottom)
  }
  if (left === Infinity) return []
  const scroller = view.scrollDOM.getBoundingClientRect()
  const baseLeft = scroller.left - view.scrollDOM.scrollLeft * view.scaleX
  const baseTop = scroller.top - view.scrollDOM.scrollTop * view.scaleY
  const pad = 2
  return [
    new RectangleMarker(
      'cm-pinnedSelection',
      (left - baseLeft) / view.scaleX - pad,
      (top - baseTop) / view.scaleY - pad,
      (right - left) / view.scaleX + pad * 2,
      (bottom - top) / view.scaleY + pad * 2
    )
  ]
}

// Drawn in a layer under the text, like the selection, so it boxes the code rather than every
// highlighted word
const pinnedLayer = layer({
  above: false,
  class: 'cm-pinnedLayer',
  markers(view) {
    const pinned = view.state.field(pinnedField, false)
    return pinned ? pinnedBox(view, pinned.from, pinned.to) : []
  },
  update(update) {
    return (
      update.docChanged ||
      update.viewportChanged ||
      update.geometryChanged ||
      update.transactions.some((tr) => tr.effects.some((e) => e.is(setPinned)))
    )
  }
})

const pinnedTheme = EditorView.theme({
  '.cm-pinnedSelection': {
    outline: '1px solid #b5163e',
    backgroundColor: '#b5163e1a'
  }
})

/** Pins `from`–`to` in the editor (null lets it go) */
export function pinSelection(view: EditorView, range: Pinned): void {
  if (view.state.field(pinnedField, false) === undefined) {
    if (!range) return
    // A field added by a transaction doesn't see that transaction's effects, so it goes in first
    view.dispatch({ effects: StateEffect.appendConfig.of([pinnedField, pinnedLayer, pinnedTheme]) })
  }
  view.dispatch({ effects: setPinned.of(range) })
}

/** The pinned code's range, or null */
export function pinnedRange(view: EditorView): Pinned {
  return view.state.field(pinnedField, false) ?? null
}
