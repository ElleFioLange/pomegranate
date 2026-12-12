import { create } from 'zustand'

/** The right sidebar's panels, top to bottom */
export type SidePanel = 'mixer' | 'clock' | 'controls' | 'palette' | 'devices'

interface PanelsState {
  /** Which panels are folded down to their header (Devices starts that way) */
  collapsed: Record<SidePanel, boolean>
  setCollapsed: (panel: SidePanel, collapsed: boolean) => void
  /** How each panel folds and unfolds, set by Layout.tsx, which owns the panels' sizes */
  handlers: Partial<Record<SidePanel, () => void>>
  setHandler: (panel: SidePanel, handler: (() => void) | undefined) => void
  /** Folds a panel down to its header, or opens it again (the arrow in its header) */
  toggle: (panel: SidePanel) => void
}

export const usePanelsStore = create<PanelsState>((set, get) => ({
  collapsed: { mixer: false, clock: false, controls: false, palette: false, devices: true },
  setCollapsed: (panel, collapsed) => {
    if (get().collapsed[panel] === collapsed) return
    set({ collapsed: { ...get().collapsed, [panel]: collapsed } })
  },
  handlers: {},
  setHandler: (panel, handler) => set({ handlers: { ...get().handlers, [panel]: handler } }),
  toggle: (panel) => get().handlers[panel]?.()
}))
