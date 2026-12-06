import { create } from 'zustand'
import type { EditorView } from '@codemirror/view'

interface SnippetsState {
  /** The snippets editor shows over the editor area (Edit > Open Snippets File) */
  open: boolean
  setOpen: (open: boolean) => void
}

export const useSnippetsStore = create<SnippetsState>((set) => ({
  open: false,
  setOpen: (open) => set({ open })
}))

// The open snippets editor, so the focus can go back to it and Cmd+S can save it
let view: EditorView | null = null
let save: (() => void) | null = null

export function registerSnippetsEditor(editor: EditorView, saveNow: () => void): () => void {
  view = editor
  save = saveNow
  return () => {
    if (view === editor) {
      view = null
      save = null
    }
  }
}

export const snippetsEditor = (): EditorView | null => view

/** Saves the snippets editor now; false when it isn't open */
export function saveSnippetsEditor(): boolean {
  if (!save) return false
  save()
  return true
}
