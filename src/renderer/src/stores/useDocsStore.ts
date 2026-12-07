import { create } from 'zustand'

export type DocsSection = 'hydra' | 'pomegranate'

interface DocsState {
  /** The docs cover the whole right sidebar (mixer, controls and devices stay mounted under) */
  open: boolean
  toggle: () => void
  close: () => void
  section: DocsSection
  setSection: (section: DocsSection) => void
  /** The search box's text; kept while the docs are closed */
  query: string
  setQuery: (query: string) => void
}

export const useDocsStore = create<DocsState>((set) => ({
  open: false,
  toggle: () => set((state) => ({ open: !state.open })),
  close: () => set({ open: false }),
  section: 'hydra',
  setSection: (section) => set({ section }),
  query: '',
  setQuery: (query) => set({ query })
}))
