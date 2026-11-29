/**
 * Application settings
 */
export interface Settings {
  /** Folder the file browser lists .js patches from; null until one is opened */
  workingDirectory: string | null
  /** Folder the file browser lists Poiesis configs from; null means the working directory */
  configDirectory: string | null
}

/** What a file browser lists: Hydra patches or Poiesis configs */
export type FolderKind = 'patches' | 'configs'

/**
 * Default settings
 */
export const DEFAULT_SETTINGS: Settings = {
  workingDirectory: null,
  configDirectory: null
}
