/**
 * Audio settings for the application
 */
export interface AudioSettings {
  /** Audio device ID to use, or null for the default input */
  deviceId: string | null
}

/**
 * Application settings
 */
export interface Settings {
  audio: AudioSettings
  /** Folder the file browser lists .js patches from; null until one is opened */
  workingDirectory: string | null
}

/**
 * Default settings
 */
export const DEFAULT_SETTINGS: Settings = {
  audio: {
    deviceId: null
  },
  workingDirectory: null
}
