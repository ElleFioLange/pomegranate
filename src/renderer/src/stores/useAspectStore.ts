import { create } from 'zustand'
import { usePerformanceStore } from './usePerformanceStore'

/** The performance window opens at 1920×1080 */
export const DEFAULT_ASPECT = 16 / 9

/** A shape picked in View > Aspect Ratio, as width:height */
export type AspectRatio = { width: number; height: number }

/** "16:9" */
export const aspectLabel = ({ width, height }: AspectRatio) => `${width}:${height}`

/** Reads "16:9" (or "16x9", "16/9", "2.35:1"); null if it isn't a shape */
export function parseAspect(text: string): AspectRatio | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x×/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(text)
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!(width > 0 && height > 0)) return null
  const ratio = width / height
  // Wider than 10:1 or taller than 1:10 isn't a screen
  if (ratio > 10 || ratio < 0.1) return null
  return { width, height }
}

interface AspectState {
  /**
   * The shape (width / height) the editor area, the monitors, the program monitor and the
   * performance window's picture take, and Hydra draws at. CSS reads it as --aspect.
   */
  aspect: number
  /**
   * View > Aspect Ratio: a shape picked there, or null to match the performance window. A
   * picked shape leaves the panels as they are; the picture letterboxes into them, and into
   * the performance window.
   */
  fixed: AspectRatio | null
  /** View > Aspect Ratio > Custom… is asking for a shape */
  customOpen: boolean
  /** Picks a shape, or null to match the performance window again */
  choose: (fixed: AspectRatio | null) => void
  setCustomOpen: (open: boolean) => void
  /**
   * Takes the performance window's current shape (16:9 while closed), unless a shape is
   * picked. View > Aspect Ratio > Match Performance Window, and after it goes full screen.
   */
  sync: () => void
}

const setCssAspect = (aspect: number) =>
  document.documentElement.style.setProperty('--aspect', String(aspect))

function performanceAspect(): number {
  const win = usePerformanceStore.getState().windowRef
  const width = win && !win.closed ? win.innerWidth : 0
  const height = win && !win.closed ? win.innerHeight : 0
  return width > 0 && height > 0 ? width / height : DEFAULT_ASPECT
}

export const useAspectStore = create<AspectState>((set, get) => ({
  aspect: DEFAULT_ASPECT,
  fixed: null,
  customOpen: false,

  choose: (fixed) => {
    const aspect = fixed ? fixed.width / fixed.height : performanceAspect()
    setCssAspect(aspect)
    set({ fixed, aspect, customOpen: false })
  },

  setCustomOpen: (customOpen) => set({ customOpen }),

  sync: () => {
    if (get().fixed) return
    const aspect = performanceAspect()
    setCssAspect(aspect)
    set({ aspect })
  }
}))

setCssAspect(DEFAULT_ASPECT)

// The View menu ticks the shape in use
useAspectStore.subscribe((state, previous) => {
  if (state.fixed === previous.fixed) return
  window.api?.layout.aspectChosen(state.fixed ? aspectLabel(state.fixed) : null)
})
