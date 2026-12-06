import { create } from 'zustand'
import { usePerformanceStore } from './usePerformanceStore'

/** The performance window opens at 1920×1080 */
export const DEFAULT_ASPECT = 16 / 9

interface AspectState {
  /**
   * The shape (width / height) the editor area, the monitors and the program monitor take, so
   * they show the graphics as the performance window does. CSS reads it as --aspect.
   */
  aspect: number
  /** View > Sync Aspect Ratios: take the performance window's current shape (16:9 while closed) */
  sync: () => void
}

const setCssAspect = (aspect: number) =>
  document.documentElement.style.setProperty('--aspect', String(aspect))

export const useAspectStore = create<AspectState>((set) => ({
  aspect: DEFAULT_ASPECT,
  sync: () => {
    const win = usePerformanceStore.getState().windowRef
    const width = win && !win.closed ? win.innerWidth : 0
    const height = win && !win.closed ? win.innerHeight : 0
    const aspect = width > 0 && height > 0 ? width / height : DEFAULT_ASPECT
    setCssAspect(aspect)
    set({ aspect })
  }
}))

setCssAspect(DEFAULT_ASPECT)
