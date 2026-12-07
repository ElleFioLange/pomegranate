import { Keywords, readKeywords, STARTER_CONFIG } from '@renderer/sources/poiesis/lib/keywords'
import type { LineError } from './runLine'
import { SourceState } from '@renderer/sources/types'
import { create } from 'zustand'
import { useConfigDirectoryStore } from '@renderer/stores/useWorkingDirectoryStore'

export type TextAlign = 'left' | 'center' | 'right'

/** How the Poiesis text looks, set from the POIESIS controls */
export type TextStyle = {
  /** Any font family: one of Pomegranate's or one installed on the system */
  font: string
  /** px, in the performance window and preview (the main editor stays at 24px) */
  fontSize: number
  align: TextAlign
  /** A dark band behind the text */
  background: boolean
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'Monaspace Xenon',
  fontSize: 48,
  align: 'center',
  background: true
}

export interface PoiesisState extends SourceState {
  // Poiesis
  poiesis: string
  triggerAnimationFlag: boolean
  lastRunValue: string
  scrollPercentage: number
  setPoiesis: (input: string) => void
  setTriggerAnimationFlag: (triggerAnimationFlag: boolean) => void
  setScrollPercentage: (scrollPercentage: number) => void

  // Running lines (see runLine.ts)
  /** The last line run's mistake, for the editor to mark in red */
  lineError: LineError | null
  setLineError: (lineError: LineError | null) => void
  /** The line the master bus is running, numbered from 1; n counts runs so a re-run shows */
  liveLine: { line: number; n: number } | null
  setLiveLine: (line: number | null) => void

  // Text style
  textStyle: TextStyle
  /** Merges partial updates; pass DEFAULT_TEXT_STYLE to reset */
  setTextStyle: (updates: Partial<TextStyle>) => void

  // Config
  config: string
  /** The config's keywords, as last read without a mistake (a typo keeps the ones before it) */
  keywords: Keywords
  configPath: string | null
  configName: string | null
  isValid: boolean
  error: string | null
  setConfig: (rawConfig: string) => void
  saveConfig: () => Promise<void>
  saveConfigAs: () => Promise<void>
  /** Asks for a config file; returns its path if one opened */
  openConfig: () => Promise<string | null>
  /** Uses a config file's text; returns whether it parsed */
  loadConfig: (content: string, path: string) => boolean
  newConfig: () => void
  setConfigPath: (path: string | null) => void
  setConfigName: (name: string | null) => void

  // Workspace open surface
  openSurface: 'poiesis' | 'config'
  setOpenSurface: (openSurface: 'poiesis' | 'config') => void
}

export const createPoiesisStore = (instanceId: string) => {
  return create<PoiesisState>((set, get) => ({
    // Plugin UIProps
    instanceId,

    // Poiesis
    poiesis: '',
    triggerAnimationFlag: false,
    lastRunValue: '',
    scrollPercentage: 0,

    setPoiesis: (poiesis) => set({ poiesis }),

    setTriggerAnimationFlag: (triggerAnimationFlag) => set({ triggerAnimationFlag }),

    setScrollPercentage: (scrollPercentage) => set({ scrollPercentage }),

    // Running lines
    lineError: null,
    setLineError: (lineError) => set({ lineError }),
    liveLine: null,
    setLiveLine: (line) =>
      set((state) => ({
        liveLine: line === null ? null : { line, n: (state.liveLine?.n ?? 0) + 1 }
      })),

    // Text style
    textStyle: DEFAULT_TEXT_STYLE,

    setTextStyle: (updates) => set((state) => ({ textStyle: { ...state.textStyle, ...updates } })),

    // Config: a new Poiesis layer starts with a few keywords to play with
    config: STARTER_CONFIG,
    keywords: readKeywords(STARTER_CONFIG),
    configPath: null,
    configName: 'new-config',
    isValid: true,
    error: null,

    setConfig: (config: string) => {
      try {
        set({ config, keywords: readKeywords(config), isValid: true, error: null })
      } catch (err) {
        set({ config, isValid: false, error: err instanceof Error ? err.message : 'Invalid YAML' })
      }
    },

    saveConfig: async () => {
      const state = get()
      if (!state.isValid) {
        set({ error: 'Cannot save invalid YAML' })
        return
      }
      if (state.configPath === null) {
        return get().saveConfigAs()
      }
      try {
        const result = await window.api.config.save(state.config, state.configPath)
        if (result.success) {
          set({ configPath: result.path ?? null, error: null })
        } else if (result.error) {
          set({ error: result.error })
        }
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to save configuration' })
      }
    },

    saveConfigAs: async () => {
      const state = get()
      if (!state.isValid) {
        set({ error: 'Cannot save invalid YAML' })
        return
      }
      try {
        const result = await window.api.config.saveAs(state.config)
        if (result.success) {
          const name =
            result.path
              ?.split('/')
              .at(-1)
              ?.replace(/\.[^.]+$/, '') ?? null
          set({ configPath: result.path ?? null, configName: name, error: null })
          void useConfigDirectoryStore.getState().refresh()
        } else if (result.error && result.error !== 'No file selected') {
          set({ error: result.error })
        }
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to save file' })
      }
    },

    openConfig: async () => {
      try {
        const result = await window.api.config.open()
        if (!result.success || result.content === undefined || !result.path) return null
        return get().loadConfig(result.content, result.path) ? result.path : null
      } catch (err) {
        set({ error: err instanceof Error ? err.message : 'Failed to open config file' })
        return null
      }
    },

    loadConfig: (content, path) => {
      const name =
        path
          .split(/[\\/]/)
          .at(-1)
          ?.replace(/\.[^.]+$/, '') ?? null
      try {
        set({
          config: content,
          keywords: readKeywords(content),
          configPath: path,
          configName: name,
          isValid: true,
          error: null
        })
        return true
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : 'Failed to open config file',
          isValid: false
        })
        return false
      }
    },

    newConfig: () => {
      set({
        config: STARTER_CONFIG,
        keywords: readKeywords(STARTER_CONFIG),
        configPath: null,
        configName: 'new-config',
        isValid: true,
        error: null
      })
    },

    setConfigPath: (configPath) => set({ configPath }),

    setConfigName: (configName) => set({ configName }),

    // Workspace open surface
    openSurface: 'poiesis' as 'poiesis', // Holy shit what the hell

    setOpenSurface: (openSurface) => set({ openSurface })
  }))
}
