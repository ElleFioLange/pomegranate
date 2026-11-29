import type { EditorView } from '@codemirror/view'

let activeView: EditorView | null = null

export const editorRegistry = {
  set: (view: EditorView | null) => {
    activeView = view
  },
  get: (): EditorView | null => activeView
}

// Each layer's main editor (the Hydra patch, or the Poiesis text or config, whichever shows):
// where typing goes when nothing else needs it (utils/editorFocus.ts)
const homeEditors = new Map<string, EditorView>()

/** Registers a layer's main editor; returns a function that unregisters it */
export function registerHomeEditor(instanceId: string, view: EditorView): () => void {
  homeEditors.set(instanceId, view)
  return () => {
    if (homeEditors.get(instanceId) === view) homeEditors.delete(instanceId)
  }
}

export const homeEditor = (instanceId: string): EditorView | undefined =>
  homeEditors.get(instanceId)
