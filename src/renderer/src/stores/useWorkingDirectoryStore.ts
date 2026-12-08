import { create } from 'zustand'
import type { FolderKind } from '../../../types/settings'

export type WorkingFile = { name: string; path: string; relativePath: string }

/**
 * The example patches and configs that ship with Pomegranate (resources/examples and
 * resources/configs in the repo)
 */
export const EXAMPLES = window.api.examples

/** The examples a kind of folder shows: the example patches, or the example configs */
export const examplesFor = (kind: FolderKind): string =>
  kind === 'configs' ? EXAMPLES.configs : EXAMPLES.folder

/** Whether a folder is one of the examples' */
export const isExamples = (directory: string | null): boolean =>
  directory === EXAMPLES.folder || directory === EXAMPLES.configs

/** Whether a file is one of the examples and can't be saved in place (a built app's own copy) */
export const isReadOnlyExample = (path: string): boolean =>
  !EXAMPLES.writable && (isInside(path, EXAMPLES.folder) || isInside(path, EXAMPLES.configs))

/** Whether a file sits inside a folder (at any depth) */
export function isInside(path: string, directory: string | null): boolean {
  if (!directory) return false
  const folder = directory.replace(/[\\/]+$/, '')
  return path.startsWith(folder + '/') || path.startsWith(folder + '\\')
}

export interface WorkingDirectoryState {
  /** Patches or configs */
  kind: FolderKind
  directory: string | null
  files: WorkingFile[]
  /** More files exist than the browser lists */
  truncated: boolean
  /** Files opened from outside the working directory, listed for this session only */
  extraFiles: string[]

  /** Loads the saved directory (or where Pomegranate was launched from) and lists it */
  load: () => Promise<void>
  /** Asks for a folder and switches to it */
  choose: () => Promise<void>
  /** Switches to a known folder, e.g. one saved in a session file */
  setDirectory: (directory: string) => Promise<void>
  /** Re-reads the current folder's files */
  refresh: () => Promise<void>
  /**
   * Shows the example patches (or configs), or goes back to your own folder from them. Looking at
   * the examples doesn't pick their folder: your own stays saved.
   */
  toggleExamples: () => Promise<void>
  /** Lists a file opened from elsewhere, unless it's already in the working directory */
  addExtraFile: (path: string) => void
  setExtraFiles: (paths: string[]) => void
}

/** A folder the file browser lists: the patch folder or the Poiesis config folder */
const createDirectoryStore = (kind: FolderKind) =>
  create<WorkingDirectoryState>((set, get) => ({
    kind,
    directory: null,
    files: [],
    truncated: false,
    extraFiles: [],

    load: async () => {
      const directory = await window.api.workingDirectory.get(kind)
      set({ directory })
      await get().refresh()
    },

    choose: async () => {
      const directory = await window.api.workingDirectory.open(kind)
      if (!directory) return
      set({ directory })
      await get().refresh()
    },

    setDirectory: async (directory) => {
      const found = await window.api.workingDirectory.set(directory, kind)
      if (!found) return
      set({ directory: found })
      await get().refresh()
    },

    refresh: async () => {
      const { directory } = get()
      if (!directory) {
        set({ files: [], truncated: false })
        return
      }
      const { files, truncated } = await window.api.workingDirectory.list(directory, kind)
      // Ignore a stale answer if the folder changed while listing
      if (get().directory === directory) set({ files, truncated })
    },

    toggleExamples: async () => {
      const examples = examplesFor(kind)
      if (get().directory !== examples) {
        set({ directory: examples })
        await get().refresh()
        return
      }
      const own = await window.api.workingDirectory.get(kind)
      if (!own || isExamples(own)) return
      set({ directory: own })
      await get().refresh()
    },

    addExtraFile: (path) => {
      const { directory, extraFiles } = get()
      if (isInside(path, directory) || extraFiles.includes(path)) return
      set({ extraFiles: [...extraFiles, path] })
    },

    setExtraFiles: (paths) => set({ extraFiles: [...new Set(paths)] })
  }))

/** The Hydra patch folder (.js files) */
export const useWorkingDirectoryStore = createDirectoryStore('patches')

/** The Poiesis config folder (.mjs files); the patch folder until one is picked */
export const useConfigDirectoryStore = createDirectoryStore('configs')
