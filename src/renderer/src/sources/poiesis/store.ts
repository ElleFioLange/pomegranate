import { AudioManager } from '@renderer/sources/poiesis/audio/AudioManager'
import parseConfig from '@renderer/sources/poiesis/lib/parseConfig'
import jsyaml from 'js-yaml'
import { ConfigFlags, ConfigurationJSON } from '@renderer/sources/poiesis/lib/config'
import { SourceState } from '@renderer/sources/types'
import { create } from 'zustand'
import { useConfigDirectoryStore } from '@renderer/stores/useWorkingDirectoryStore'
import { KeywordShaderManager } from './lib/KeywordShaderManager'
// import { useHydraStore } from './useHydraStore'
// import parseInput, { ParseAbletonResult } from '@renderer/sources/poiesis/lib/keyRegex'

export type TextAlign = 'left' | 'center' | 'right'

/** How the Poiesis text looks, set from the POIESIS controls */
export type TextStyle = {
  font: string
  /** px, in the performance window and preview (the main editor stays at 24px) */
  fontSize: number
  align: TextAlign
  /** A dark band behind the text */
  background: boolean
}

export const POIESIS_FONTS = [
  'Monaspace Xenon',
  'Monaspace Argon',
  'Monaspace Krypton',
  'Monaspace Neon',
  'Monaspace Radon',
  'sans-serif',
  'serif'
]

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'Monaspace Xenon',
  fontSize: 48,
  align: 'center',
  background: true
}

/** The CSS for a text style's font: the chosen face, falling back to the app's */
export const fontStack = (font: string): string =>
  POIESIS_FONTS.includes(font) && font.includes(' ') ? `'${font}', sans-serif` : font

export interface PoiesisState extends SourceState {
  // Poiesis
  poiesis: string
  triggerAnimationFlag: boolean
  lastRunValue: string
  scrollPercentage: number
  audioManager: AudioManager | null
  shaderManager: KeywordShaderManager | null
  setPoiesis: (input: string) => void
  setTriggerAnimationFlag: (triggerAnimationFlag: boolean) => void
  setScrollPercentage: (scrollPercentage: number) => void
  setAudioManager: (audioManager: AudioManager | null) => void
  setShaderManager: (shaderManager: KeywordShaderManager | null) => void

  // Text style
  textStyle: TextStyle
  /** Merges partial updates; pass DEFAULT_TEXT_STYLE to reset */
  setTextStyle: (updates: Partial<TextStyle>) => void

  // Config
  config: string
  parsedConfig: ConfigurationJSON | null
  configPath: string | null
  configName: string | null
  configFlags: ConfigFlags
  isValid: boolean
  error: string | null
  setConfig: (rawConfig: string) => void
  setParsedConfig: (parsedConfig: ConfigurationJSON) => void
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
    audioManager: null,
    shaderManager: null,

    setPoiesis: (poiesis) => set({ poiesis }),

    setTriggerAnimationFlag: (triggerAnimationFlag) => set({ triggerAnimationFlag }),

    setScrollPercentage: (scrollPercentage) => set({ scrollPercentage }),

    setAudioManager: (audioManager) => set({ audioManager }),

    setShaderManager: (shaderManager) => set({ shaderManager }),

    // Text style
    textStyle: DEFAULT_TEXT_STYLE,

    setTextStyle: (updates) => set((state) => ({ textStyle: { ...state.textStyle, ...updates } })),

    // Config
    config: '',
    parsedConfig: {},
    configPath: null,
    configName: 'new-config',
    configFlags: {},
    isValid: true,
    error: null,

    setConfig: (config: string) => {
      // Validate YAML
      try {
        jsyaml.load(config)
        const { parsedConfig, flags, err } = parseConfig(config)
        if (err) throw err
        set({ config, parsedConfig, configFlags: flags, isValid: true, error: null })
      } catch (err) {
        // TODO Make error handling more forgiving (don't set parsedConfig to null over a typo)
        set({
          config,
          parsedConfig: null,
          isValid: false,
          error: err instanceof Error ? err.message : 'Invalid YAML'
        })
      }
    },

    setParsedConfig: (parsedConfig: ConfigurationJSON) => {
      set({ parsedConfig })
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
        const { parsedConfig, flags, err } = parseConfig(content)
        if (err) throw err
        set({
          config: content,
          parsedConfig,
          configFlags: flags,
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
        config: '',
        parsedConfig: {},
        configFlags: {},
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
