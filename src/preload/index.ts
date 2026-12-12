import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { FolderKind, RecordingOptions } from '../types/settings'

/**
 * Preload Script: exposes Pomegranate's IPC API to the renderer via contextBridge.
 */

// Custom APIs for renderer
const api = {
  // ============================================================================
  // File System API
  // ============================================================================
  files: {
    open: (): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('files:open'),
    save: (
      content: string,
      path: string
    ): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('files:save', content, path),
    saveAs: (content: string): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('files:saveAs', content)
  },
  // ============================================================================
  // Configuration File API (Poiesis keyword configs)
  // ============================================================================
  layout: {
    /** View > Sync Aspect Ratios, and after the performance window enters or leaves full screen */
    onSyncAspect: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('layout:sync-aspect', handler)
      return () => ipcRenderer.removeListener('layout:sync-aspect', handler)
    },
    /**
     * View > Aspect Ratio: 'match' (the performance window's shape), a shape like '9:16', or
     * 'custom' to ask for one
     */
    onAspect: (callback: (choice: string) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, choice: string): void =>
        callback(String(choice))
      ipcRenderer.on('layout:aspect', handler)
      return () => ipcRenderer.removeListener('layout:aspect', handler)
    },
    /** The shape in use ('16:9'), or null when it matches the performance window, for the menu */
    aspectChosen: (label: string | null): void => ipcRenderer.send('layout:aspect-chosen', label)
  },
  snippets: {
    /** The snippets file's text (made with the starting snippets the first time) */
    read: (): Promise<string> => ipcRenderer.invoke('snippets:read'),
    /** Each saved change of the snippets file */
    onChanged: (callback: (text: string) => void): (() => void) => {
      const handler = (_: unknown, text: string): void => callback(text)
      ipcRenderer.on('snippets:changed', handler)
      return () => ipcRenderer.removeListener('snippets:changed', handler)
    },
    /** Saves the snippets editor's text to the file */
    write: (text: string): Promise<void> => ipcRenderer.invoke('snippets:write', text),
    /** Edit > Open Snippets File */
    onOpen: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('snippets:open', handler)
      return () => ipcRenderer.removeListener('snippets:open', handler)
    }
  },
  config: {
    save: (
      content: string,
      path: string
    ): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('config:save', content, path),
    saveAs: (content: string): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('config:saveAs', content),
    open: (): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('config:open'),
    read: (
      path: string
    ): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('config:read', path)
  },

  // ============================================================================
  // Closing the app
  // ============================================================================
  appClose: {
    /** The window's close button, Cmd+Q (`quitting`) or Reload (`reloading`) */
    onRequested: (
      callback: (request: { quitting: boolean; reloading?: boolean }) => void
    ): (() => void) => {
      const handler = (_: unknown, request: { quitting: boolean; reloading?: boolean }): void =>
        callback(request)
      ipcRenderer.on('app:close-requested', handler)
      return () => ipcRenderer.removeListener('app:close-requested', handler)
    },
    /** Asks Save / Don't Save / Cancel for these unsaved patches */
    askSave: (names: string[], reloading = false): Promise<'save' | 'discard' | 'cancel'> =>
      ipcRenderer.invoke('app:ask-save', names, reloading),
    /** Closes the window (or quits) for good */
    close: (quit: boolean): void => ipcRenderer.send('app:close', quit),
    /** Reloads the app (closing the performance window first) */
    reload: (): void => ipcRenderer.send('app:reload')
  },

  // ============================================================================
  // Hydra File API
  // ============================================================================
  hydraFile: {
    /** File menu: Save Patch (Cmd+S) and Save Patch As (Cmd+Shift+S), for the focused layer */
    onSaveMenu: (callback: (action: 'save' | 'saveAs') => void): (() => void) => {
      const handler = (_: unknown, action: 'save' | 'saveAs'): void => callback(action)
      ipcRenderer.on('patch:save', handler)
      return () => ipcRenderer.removeListener('patch:save', handler)
    },
    save: (
      content: string,
      path: string
    ): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('hydra:save', content, path),
    saveAs: (content: string): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('hydra:saveAs', content),
    open: (): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('hydra:open'),
    read: (
      path: string
    ): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('hydra:read', path)
  },

  // ============================================================================
  // Session File API (.pom)
  // ============================================================================
  session: {
    /** File menu: Open Session (Cmd+Alt+O), Save Session (Cmd+Alt+S), Save Session As (Cmd+Alt+Shift+S) */
    onMenu: (callback: (action: 'open' | 'save' | 'saveAs') => void): (() => void) => {
      const handler = (_: unknown, action: 'open' | 'save' | 'saveAs'): void => callback(action)
      ipcRenderer.on('session:menu', handler)
      return () => ipcRenderer.removeListener('session:menu', handler)
    },
    write: (
      content: string,
      path: string
    ): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('session:write', content, path),
    saveAs: (
      content: string,
      suggestedName?: string
    ): Promise<{ success: boolean; path?: string; error?: string }> =>
      ipcRenderer.invoke('session:saveAs', content, suggestedName),
    open: (): Promise<{ success: boolean; content?: string; path?: string; error?: string }> =>
      ipcRenderer.invoke('session:open')
  },

  // ============================================================================
  // Working Directory API (file browser)
  // ============================================================================
  // `kind` picks the patch folder (default) or the Poiesis config folder
  workingDirectory: {
    /** The saved folder (configs: else the working directory; patches: else where a built Pomegranate was launched from, else the examples), or null */
    get: (kind?: FolderKind): Promise<string | null> => ipcRenderer.invoke('workdir:get', kind),
    /** Pick a folder; returns it, or null if cancelled */
    open: (kind?: FolderKind): Promise<string | null> => ipcRenderer.invoke('workdir:open', kind),
    /** Switch to a known folder; returns it, or null if it no longer exists */
    set: (directory: string, kind?: FolderKind): Promise<string | null> =>
      ipcRenderer.invoke('workdir:set', directory, kind),
    /** Patches: .js files; configs: .mjs files */
    list: (
      directory: string,
      kind?: FolderKind
    ): Promise<{
      files: { name: string; path: string; relativePath: string }[]
      truncated: boolean
    }> => ipcRenderer.invoke('workdir:list', directory, kind)
  },

  /** Poiesis's secret fontsignal(): a save dialog for resources/zine.pdf (error null: cancelled) */
  /** Help > Search Commands (Windows and Linux): the menu bar's commands */
  menu: {
    /** Every command in the menu bar that can run now, in menu order */
    commands: (): Promise<
      {
        path: number[]
        label: string
        where: string[]
        accelerator?: string
        checked?: boolean
      }[]
    > => ipcRenderer.invoke('menu:commands'),
    /** Runs a command from commands(), as if its menu item were clicked */
    run: (path: number[]): Promise<boolean> => ipcRenderer.invoke('menu:run', path),
    /** Help > Search Commands (Ctrl+Shift+/) */
    onSearch: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('help:search', handler)
      return () => ipcRenderer.removeListener('help:search', handler)
    }
  },

  zine: {
    save: (): Promise<{ success: true; path: string } | { success: false; error: string | null }> =>
      ipcRenderer.invoke('zine:save')
  },

  /**
   * The example patches (resources/examples) and the configs (resources/configs, with the default
   * config) that ship with Pomegranate; writable only in dev
   */
  examples: ipcRenderer.sendSync('examples:folder') as {
    folder: string
    configs: string
    defaultConfig: string
    writable: boolean
  },

  // ============================================================================
  // File server: linked files and folders, and the working folder, served to patches by name
  // ============================================================================
  fileServer: {
    /** The server's address, ending in / */
    url: ipcRenderer.sendSync('fileServer:url') as string
  },

  // ============================================================================
  // Performance Window API
  // ============================================================================
  performance: {
    /**
     * Register callback for performance window toggle event (from menu)
     * @param callback - Function called when toggle is requested
     * @returns Unsubscribe function
     */
    onToggle: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('performance:toggle', handler)
      return () => ipcRenderer.removeListener('performance:toggle', handler)
    }
  },

  // ============================================================================
  // Recording API (the Recording menu; see src/main/recording.ts)
  // ============================================================================
  recording: {
    /** Recording > Start Recording */
    onStart: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('recording:start', handler)
      return () => ipcRenderer.removeListener('recording:start', handler)
    },
    /** Recording > Stop Recording */
    onStop: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('recording:stop', handler)
      return () => ipcRenderer.removeListener('recording:stop', handler)
    },
    /** The Recording menu's options (saved in the settings) */
    options: (): Promise<RecordingOptions> => ipcRenderer.invoke('recording:options'),
    /** An option changed in the Recording menu */
    onOptions: (callback: (options: RecordingOptions) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, options: RecordingOptions): void =>
        callback(options)
      ipcRenderer.on('recording:options', handler)
      return () => ipcRenderer.removeListener('recording:options', handler)
    },
    /** Lets the next getDisplayMedia() capture the performance window */
    arm: (): Promise<void> => ipcRenderer.invoke('recording:arm'),
    /** The recorder is set up; what it records goes to a new file of this type */
    begin: (extension: 'mp4' | 'webm'): Promise<void> =>
      ipcRenderer.invoke('recording:begin', extension),
    /** Part of the recording, in order */
    chunk: (data: ArrayBuffer): void => ipcRenderer.send('recording:chunk', data),
    /** The recorder has stopped: asks where to save the file. Resolves to its path, or null */
    finish: (): Promise<{ saved: string | null }> => ipcRenderer.invoke('recording:finish'),
    /** Says something went wrong without stopping the recording */
    notice: (message: string): Promise<void> => ipcRenderer.invoke('recording:notice', message),
    /** Recording couldn't start or broke off; says so and throws the file away */
    failed: (message: string): Promise<void> => ipcRenderer.invoke('recording:failed', message)
  },

  // ============================================================================
  // Actions API
  // ============================================================================
  actions: {
    onPreview: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('actions:preview', handler)
      return () => ipcRenderer.removeListener('actions:preview', handler)
    },
    onRunAll: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('actions:run-all', handler)
      return () => ipcRenderer.removeListener('actions:run-all', handler)
    },
    onFormat: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('actions:format', handler)
      return () => ipcRenderer.removeListener('actions:format', handler)
    },
    onMoveToLayer: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('actions:move-to-layer', handler)
      return () => ipcRenderer.removeListener('actions:move-to-layer', handler)
    },
    onRun: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('actions:run', handler)
      return () => ipcRenderer.removeListener('actions:run', handler)
    },
    onToggleFullPreview: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('performance:full-preview', handler)
      return () => ipcRenderer.removeListener('performance:full-preview', handler)
    },
    onCloseLayer: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('layer:close', handler)
      return () => ipcRenderer.removeListener('layer:close', handler)
    },
    onCycleLayer: (callback: (step: number) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, step: number): void => callback(step)
      ipcRenderer.on('layer:cycle', handler)
      return () => ipcRenderer.removeListener('layer:cycle', handler)
    },
    onNewLayer: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('layer:new', handler)
      return () => ipcRenderer.removeListener('layer:new', handler)
    },
    onToggleBrowser: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('browser:toggle', handler)
      return () => ipcRenderer.removeListener('browser:toggle', handler)
    },
    onTogglePoiesis: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('poiesis:toggle', handler)
      return () => ipcRenderer.removeListener('poiesis:toggle', handler)
    },
    /** Cmd+L: the Poiesis layer between its text and its config */
    onTogglePoiesisSurface: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('poiesis:surface', handler)
      return () => ipcRenderer.removeListener('poiesis:surface', handler)
    },
    /** Edit > Undo and Edit > Redo (Cmd+Z, Cmd+Shift+Z): see utils/editHistory.ts */
    onEditHistory: (callback: (which: 'undo' | 'redo') => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, which: 'undo' | 'redo'): void =>
        callback(which)
      ipcRenderer.on('edit:history', handler)
      return () => ipcRenderer.removeListener('edit:history', handler)
    },
    /** Cmd+T: tap tempo on the beat clock */
    onTapTempo: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('clock:tap', handler)
      return () => ipcRenderer.removeListener('clock:tap', handler)
    },
    /** Cmd+Shift+I: the lens, the editor's graphics through Poiesis and the palette */
    onToggleLens: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('lens:toggle', handler)
      return () => ipcRenderer.removeListener('lens:toggle', handler)
    },
    /** Cmd+Shift+T: the beat clock's tempo box takes the focus, to type a tempo */
    onTypeTempo: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('clock:type-tempo', handler)
      return () => ipcRenderer.removeListener('clock:type-tempo', handler)
    },
    /** Cmd+D: the beat clock's downbeat (beat one) is now */
    onDownbeat: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('clock:downbeat', handler)
      return () => ipcRenderer.removeListener('clock:downbeat', handler)
    },
    /** Cmd+Shift+D: the built-in docs over the right sidebar */
    onToggleDocs: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('docs:toggle', handler)
      return () => ipcRenderer.removeListener('docs:toggle', handler)
    },
    /** Cmd+M: the mixer takes the whole right sidebar, or goes back */
    onToggleMixerExpand: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('mixer:expand', handler)
      return () => ipcRenderer.removeListener('mixer:expand', handler)
    },
    onTogglePreview: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('preview:toggle', handler)
      return () => ipcRenderer.removeListener('preview:toggle', handler)
    },
    /**
     * Cmd+G (graphics), Cmd+E (code) and Cmd+L (Poiesis's log): turn a mixer channel of the
     * focused layer on or off; with Shift (`fade`) it fades
     */
    onToggleMixerChannel: (
      callback: (channel: 'graphics' | 'editors' | 'log', fade: boolean) => void
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        channel: 'graphics' | 'editors' | 'log',
        fade = false
      ): void => callback(channel, fade)
      ipcRenderer.on('mixer:toggle', handler)
      return () => ipcRenderer.removeListener('mixer:toggle', handler)
    }
  }
}

export type PomegranateAPI = typeof api

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
