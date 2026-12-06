import { create } from 'zustand'

/** A monitor tile the pointer is over: the program monitor shows it while it's hovered */
export type HoveredMonitor = { label: string; canvas: HTMLCanvasElement }

interface MonitorHoverState {
  hovered: HoveredMonitor | null
  setHovered: (hovered: HoveredMonitor | null) => void
}

export const useMonitorHoverStore = create<MonitorHoverState>((set) => ({
  hovered: null,
  setHovered: (hovered) => set({ hovered })
}))
