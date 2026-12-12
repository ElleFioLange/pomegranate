import { create } from 'zustand'

interface MixerLayoutState {
  /**
   * The mixer takes the whole right sidebar (Cmd+M, or the button in its header); the beat clock,
   * controls, palette and devices stay mounted, hidden under it
   */
  expanded: boolean
  toggle: () => void
  /**
   * The mixer's height when not expanded, px: its header, the presets and fade (one row of
   * presets) and one layer, measured by Mixer.tsx
   */
  compactHeight: number
  setCompactHeight: (height: number) => void
}

export const useMixerLayoutStore = create<MixerLayoutState>((set) => ({
  expanded: false,
  toggle: () => set((state) => ({ expanded: !state.expanded })),
  compactHeight: 240,
  setCompactHeight: (compactHeight) => set({ compactHeight })
}))
