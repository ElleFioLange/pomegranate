import { create } from 'zustand'
import { usePanelsStore } from './usePanelsStore'
import { usePreviewStore } from './usePreviewStore'

interface MixerLayoutState {
  /**
   * The mixer takes the whole right sidebar (Cmd+M, the button in its header, or preview mode);
   * the beat clock, controls, palette and devices stay mounted, hidden under it
   */
  expanded: boolean
  toggle: () => void
  setExpanded: (expanded: boolean) => void
  /**
   * The mixer's height when not expanded, px: its header, the presets and fade (one row of
   * presets) and one layer, measured by Mixer.tsx
   */
  compactHeight: number
  setCompactHeight: (height: number) => void
}

export const useMixerLayoutStore = create<MixerLayoutState>((set, get) => ({
  expanded: false,
  toggle: () => get().setExpanded(!get().expanded),
  setExpanded: (expanded) => {
    // Expanding opens a folded mixer
    if (expanded) usePanelsStore.getState().setCollapsed('mixer', false)
    set({ expanded })
  },
  compactHeight: 240,
  setCompactHeight: (compactHeight) => set({ compactHeight })
}))

/**
 * Preview mode (Cmd+U) gives the mixer the whole sidebar; leaving it puts the mixer back as it
 * was before (expanded or not, folded or not), whatever was toggled meanwhile. Called once by App.
 */
export function setupPreviewExpand(): () => void {
  let before: { expanded: boolean; collapsed: boolean } | null = null
  return usePreviewStore.subscribe((state, previous) => {
    if (state.active === previous.active) return
    const layout = useMixerLayoutStore.getState()
    const panels = usePanelsStore.getState()
    if (state.active) {
      before = { expanded: layout.expanded, collapsed: panels.collapsed.mixer }
      layout.setExpanded(true)
    } else if (before) {
      layout.setExpanded(before.expanded)
      panels.setCollapsed('mixer', before.collapsed)
      before = null
    }
  })
}
