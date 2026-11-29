/**
 * Application settings
 */
export interface Settings {
  /** Folder the file browser lists .js patches from; null until one is opened */
  workingDirectory: string | null
}

/**
 * Default settings
 */
export const DEFAULT_SETTINGS: Settings = {
  workingDirectory: null
}
