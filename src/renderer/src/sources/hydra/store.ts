import { SourceState } from '@renderer/sources/types'
import type { ErrorAt } from './errorLocation'
import { create } from 'zustand'

type HydraInstance = any

// Layout of the shader text overlay in the performance window.
// x/y are the text box's top-left offset as a percentage of the window.
export type PerformanceText = {
  /** Any font family; only the performance window and preview use it, never the editor */
  font: string
  fontSize: number
  x: number
  y: number
}

export const DEFAULT_PERFORMANCE_TEXT: PerformanceText = {
  font: 'Monaspace Neon',
  fontSize: 14,
  x: 0,
  y: 0
}

export interface HydraState extends SourceState {
  // Hydra objects
  hydra: HydraInstance | null
  canvas: null | HTMLCanvasElement

  // Input objects
  shader: string
  // The patch as last run on the layer (null until it first runs); device changes re-run this,
  // not edits that haven't been run yet
  evaluatedShader: string | null
  // Doc position of the first visible character in the main editor; performance views scroll to it
  scrollPos: number

  // File objects
  shaderPath: string | null
  shaderName: string | null

  // Validation objects
  isValid: boolean
  error: string | null
  /** Where in the patch the error is, marked in red in the editor (errorMarks.ts) */
  errorAt: ErrorAt | null

  // Monitor (synced second hydra instance shown in the bottom panel while focused)
  monitorHydra: HydraInstance | null
  monitorCanvas: HTMLCanvasElement | null

  // Performance window text layout
  performanceText: PerformanceText

  // Multiplier on how fast `time` advances (frame rate is unaffected)
  speed: number

  // Setters
  setHydra: (hydra: HydraInstance) => void
  setCanvas: (canvas: HTMLCanvasElement) => void
  setShader: (shader: string) => void
  setEvaluatedShader: (shader: string) => void
  setScrollPos: (scrollPos: number) => void
  setShaderPath: (path: string | null) => void
  setShaderName: (name: string | null) => void
  setIsValid: (isValid: boolean) => void
  setError: (error: string | null, at?: ErrorAt | null) => void
  setMonitorHydra: (hydra: HydraInstance | null) => void
  setMonitorCanvas: (canvas: HTMLCanvasElement | null) => void
  setPerformanceText: (updates: Partial<PerformanceText>) => void
  setSpeed: (speed: number) => void
  newShader: () => void
  openShader: (content: string, path: string) => void
}

export const createHydraStore = (instanceId: string) => {
  return create<HydraState>((set, get) => ({
    instanceId,
    hydra: null,
    canvas: null,
    shader: '',
    evaluatedShader: null,
    scrollPos: 0,
    shaderPath: null,
    shaderName: 'new-shader',
    isValid: true,
    error: null,
    errorAt: null,
    monitorHydra: null,
    monitorCanvas: null,
    performanceText: DEFAULT_PERFORMANCE_TEXT,
    speed: 1,

    setHydra: (hydra) => set({ hydra }),

    setCanvas: (canvas) => set({ canvas }),

    setShader: (shader) => set({ shader }),

    setEvaluatedShader: (evaluatedShader) => set({ evaluatedShader }),

    setScrollPos: (scrollPos) => set({ scrollPos }),

    setShaderPath: (shaderPath) => set({ shaderPath }),

    setShaderName: (shaderName) => set({ shaderName }),

    setIsValid: (isValid) => set({ isValid }),

    newShader: () => {
      set({
        shader: '',
        shaderPath: null,
        shaderName: 'new-shader',
        isValid: true,
        error: null,
        errorAt: null
      })
    },

    openShader: (content, path) => {
      const name =
        path
          .split('/')
          .at(-1)
          ?.replace(/\.[^.]+$/, '') ?? path
      set({
        shader: content,
        shaderPath: path,
        shaderName: name,
        isValid: true,
        error: null,
        errorAt: null
      })
    },

    setError: (error, at = null) => set({ error, errorAt: error === null ? null : at }),

    setMonitorHydra: (monitorHydra) => set({ monitorHydra }),

    setMonitorCanvas: (monitorCanvas) => set({ monitorCanvas }),

    setPerformanceText: (updates) =>
      set((state) => ({ performanceText: { ...state.performanceText, ...updates } })),

    setSpeed: (speed) => {
      set({ speed })
      const { hydra } = get()
      if (hydra) hydra.synth.speed = speed
    }
  }))
}
