/**
 * Application settings
 */
export interface Settings {
  /** Folder the file browser lists .js patches from; null until one is opened */
  workingDirectory: string | null
  /** Folder the file browser lists Poiesis configs from; null means the working directory */
  configDirectory: string | null
  /** Recording > Clip to Audio: the recording pauses while the audio device is silent */
  recordingClipToAudio: boolean
  /** Recording > Include Audio: the recording takes the selected audio device's sound */
  recordingIncludeAudio: boolean
}

/** The Recording menu's options, as the renderer reads them */
export type RecordingOptions = {
  clipToAudio: boolean
  includeAudio: boolean
}

/** What a file browser lists: Hydra patches or Poiesis configs */
export type FolderKind = 'patches' | 'configs'

/**
 * Default settings
 */
export const DEFAULT_SETTINGS: Settings = {
  workingDirectory: null,
  configDirectory: null,
  recordingClipToAudio: false,
  recordingIncludeAudio: true
}
