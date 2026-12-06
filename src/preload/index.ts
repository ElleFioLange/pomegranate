import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { FolderKind } from '../types/settings'
import type { AudioDevice, AudioCaptureStatus, AudioBufferData } from '../types/audio'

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
    }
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
    /** The window's close button or Cmd+Q; `quitting` is true for a quit */
    onRequested: (callback: (request: { quitting: boolean }) => void): (() => void) => {
      const handler = (_: unknown, request: { quitting: boolean }): void => callback(request)
      ipcRenderer.on('app:close-requested', handler)
      return () => ipcRenderer.removeListener('app:close-requested', handler)
    },
    /** Asks Save / Don't Save / Cancel for these unsaved patches */
    askSave: (names: string[]): Promise<'save' | 'discard' | 'cancel'> =>
      ipcRenderer.invoke('app:ask-save', names),
    /** Closes the window (or quits) for good */
    close: (quit: boolean): void => ipcRenderer.send('app:close', quit)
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
    /** The saved folder (configs: else the working directory; patches: else where Pomegranate was launched from), or null */
    get: (kind?: FolderKind): Promise<string | null> => ipcRenderer.invoke('workdir:get', kind),
    /** Pick a folder; returns it, or null if cancelled */
    open: (kind?: FolderKind): Promise<string | null> => ipcRenderer.invoke('workdir:open', kind),
    /** Switch to a known folder; returns it, or null if it no longer exists */
    set: (directory: string, kind?: FolderKind): Promise<string | null> =>
      ipcRenderer.invoke('workdir:set', directory, kind),
    /** Patches: .js files; configs: .yaml and .yml */
    list: (
      directory: string,
      kind?: FolderKind
    ): Promise<{
      files: { name: string; path: string; relativePath: string }[]
      truncated: boolean
    }> => ipcRenderer.invoke('workdir:list', directory, kind)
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
    onTogglePreview: (callback: () => void): (() => void) => {
      const handler = (): void => callback()
      ipcRenderer.on('preview:toggle', handler)
      return () => ipcRenderer.removeListener('preview:toggle', handler)
    },
    /** Cmd+G (graphics) and Cmd+E (code): turn a mixer channel of the focused patch on or off */
    onToggleMixerChannel: (callback: (channel: 'graphics' | 'editors') => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, channel: 'graphics' | 'editors'): void =>
        callback(channel)
      ipcRenderer.on('mixer:toggle', handler)
      return () => ipcRenderer.removeListener('mixer:toggle', handler)
    }
  },

  // ============================================================================
  // Audio Capture API (Poiesis audio-reactive keywords)
  // ============================================================================
  audio: {
    /**
     * List available audio input devices
     * @returns Promise resolving to array of audio devices
     */
    listDevices: (): Promise<AudioDevice[]> => ipcRenderer.invoke('audio:list-devices'),

    /**
     * Start audio capture from specified device
     * @param deviceId - Optional device ID. If not provided, uses the default input
     * @returns Promise resolving to result with success/error
     */
    start: (deviceId?: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('audio:start', deviceId),

    /**
     * Stop audio capture
     * @returns Promise resolving to success status
     */
    stop: (): Promise<{ success: boolean }> => ipcRenderer.invoke('audio:stop'),

    /**
     * Get current audio capture status
     * @returns Promise resolving to capture status
     */
    getStatus: (): Promise<AudioCaptureStatus> => ipcRenderer.invoke('audio:get-status'),

    /**
     * Register callback for incoming audio buffers
     * @param callback - Function called with audio buffer data
     */
    onBuffer: (callback: (data: AudioBufferData) => void) => {
      ipcRenderer.on('audio:buffer', (_, data) => callback(data))
    },

    /**
     * Remove audio buffer listener
     * @param callback - The callback function to remove
     */
    offBuffer: (callback: (data: AudioBufferData) => void) => {
      ipcRenderer.removeListener('audio:buffer', (_, data) => callback(data))
    },

    /**
     * Register callback for audio capture errors
     * @param callback - Function called with error message
     */
    onError: (callback: (error: string) => void) => {
      ipcRenderer.on('audio:error', (_, error) => callback(error))
    },

    /**
     * Register callback for capture started event
     * @param callback - Function called when capture starts
     */
    onStarted: (callback: () => void) => {
      ipcRenderer.on('audio:started', callback)
    },

    /**
     * Register callback for capture stopped event
     * @param callback - Function called when capture stops
     */
    onStopped: (callback: () => void) => {
      ipcRenderer.on('audio:stopped', callback)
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
