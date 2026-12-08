import {
  ConfigError,
  Keywords,
  readKeywords,
  STARTER_CONFIG
} from '@renderer/sources/poiesis/lib/keywords'
import type { ErrorAt } from '@renderer/sources/hydra/errorLocation'
import type { LineError } from './runLine'
import { SourceState } from '@renderer/sources/types'
import { create } from 'zustand'
import {
  isReadOnlyExample,
  useConfigDirectoryStore
} from '@renderer/stores/useWorkingDirectoryStore'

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

/** A line of the poem after it ran, kept in the log in the top right corner */
export type LogEntry = {
  /** Counts up with every line logged, so each entry is told apart */
  n: number
  text: string
  /** The poem line it ran from (from 1), for the slide into the log */
  line?: number
  /** Where it started on screen in the main editor (window px), for the slide */
  from?: { x: number; y: number }
}

/** The most lines the log keeps */
export const LOG_LIMIT = 100

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'Monaspace Xenon',
  fontSize: 48,
  align: 'center',
  background: true
}

/** Seconds a line's change takes to fade in, at first */
export const DEFAULT_FADE = 2
/** The longest fade the controls offer, seconds */
export const MAX_FADE = 10

export interface PoiesisState extends SourceState {
  // Poiesis
  poiesis: string
  triggerAnimationFlag: boolean
  lastRunValue: string
  scrollPercentage: number
  setPoiesis: (input: string) => void
  setTriggerAnimationFlag: (triggerAnimationFlag: boolean) => void
  setScrollPercentage: (scrollPercentage: number) => void
  /** Where the main editor's cursor is in `poiesis` (its head), for the overlays' caret */
  cursor: number | null
  setCursor: (cursor: number | null) => void

  // Running lines (see runLine.ts)
  /** Seconds a line's change takes to fade in on the master bus (0: at once) */
  fade: number
  setFade: (fade: number) => void
  /** The last line run's mistake, for the editor to mark in red */
  lineError: LineError | null
  setLineError: (lineError: LineError | null) => void

  // Text style
  /**
   * Lines that ran, oldest first. From the last line with clear() on, they are the master bus's
   * chain: every line's keywords chain onto the program in order (the lines before it only show).
   */
  log: LogEntry[]
  /** The next entry's n; only counts up, so every new line slides in */
  logCount: number
  /** Adds a line that ran to the log, after emptying it if `fresh` (its line had clear()) */
  logLine: (text: string, where?: Pick<LogEntry, 'line' | 'from'>, fresh?: boolean) => void
  /** Empties the log */
  clearLog: () => void
  /** Replaces the log, as from a session */
  setLog: (texts: string[]) => void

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
  /** Where the config's mistake is, for the config editor's red mark */
  errorAt: ErrorAt | null
  /** The config check's result (configCheck.ts): a keyword that won't run, or null */
  setCheckError: (error: { message: string; at: ErrorAt | null } | null) => void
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
    cursor: null,
    setCursor: (cursor) => set({ cursor }),

    // Running lines
    fade: DEFAULT_FADE,
    setFade: (fade) => set({ fade }),
    lineError: null,
    setLineError: (lineError) => set({ lineError }),

    // Text style
    log: [],
    logCount: 0,
    logLine: (text, where = {}, fresh = false) =>
      set((state) => {
        const n = state.logCount + 1
        const before = fresh ? [] : state.log
        return { log: [...before, { n, text, ...where }].slice(-LOG_LIMIT), logCount: n }
      }),
    clearLog: () => set({ log: [] }),
    setLog: (texts) =>
      set((state) => ({
        log: texts.slice(-LOG_LIMIT).map((text, i) => ({ n: state.logCount + i + 1, text })),
        logCount: state.logCount + texts.length
      })),

    textStyle: DEFAULT_TEXT_STYLE,

    setTextStyle: (updates) => set((state) => ({ textStyle: { ...state.textStyle, ...updates } })),

    // Config: a new Poiesis layer starts with a few keywords to play with
    config: STARTER_CONFIG,
    keywords: readKeywords(STARTER_CONFIG),
    configPath: null,
    configName: 'new-config',
    isValid: true,
    error: null,
    errorAt: null,

    setCheckError: (error) => set({ error: error?.message ?? null, errorAt: error?.at ?? null }),

    setConfig: (config: string) => {
      try {
        set({ config, keywords: readKeywords(config), isValid: true, error: null, errorAt: null })
      } catch (err) {
        set({
          config,
          isValid: false,
          error: err instanceof Error ? err.message : 'Invalid config',
          errorAt: err instanceof ConfigError ? err.at : null
        })
      }
    },

    saveConfig: async () => {
      const state = get()
      if (!state.isValid) {
        set({ error: 'Fix the config before saving it' })
        return
      }
      // A built app's own example configs can't be saved in place
      if (state.configPath === null || isReadOnlyExample(state.configPath)) {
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
        set({ error: 'Fix the config before saving it' })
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
          error: null,
          errorAt: null
        })
        return true
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : 'Failed to open config file',
          errorAt: err instanceof ConfigError ? err.at : null,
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
        error: null,
        errorAt: null
      })
    },

    setConfigPath: (configPath) => set({ configPath }),

    setConfigName: (configName) => set({ configName }),

    // Workspace open surface
    openSurface: 'poiesis' as 'poiesis', // Holy shit what the hell

    setOpenSurface: (openSurface) => set({ openSurface })
  }))
}
