import { KeyboardEvent, useEffect, useRef, useState } from 'react'
import { BROWSER_SEARCH_ID } from '@renderer/utils/editorFocus'
import {
  useConfigDirectoryStore,
  useWorkingDirectoryStore,
  EXAMPLES
} from '@renderer/stores/useWorkingDirectoryStore'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { ActiveSource } from '@renderer/sources/types'
import { HydraState } from '@renderer/sources/hydra/store'
import type { PoiesisState } from '@renderer/sources/poiesis/store'
import { openConfigFile, openConfigFromAnywhere } from '@renderer/sources/poiesis/openConfig'
import { openPatchFile, openPatchFromAnywhere } from '@renderer/utils/actions/openPatch'
import { useSessionStore } from '@renderer/stores/useSessionStore'
import {
  hideHoverPreview,
  prepareHoverPreview,
  showHoverPreview
} from '@renderer/sources/hydra/hoverPreview'
import CanvasMirror from './common/CanvasMirror'
import { SHORTCUTS, hint, isMac } from '@renderer/utils/shortcuts'

// Hover previews: wait this long on a file before running it, and keep the card this size
const HOVER_DELAY_MS = 150
const CARD_WIDTH = 256
const CARD_HEIGHT = (CARD_WIDTH * 9) / 16 + 18

type HoverCard = {
  path: string
  name: string
  top: number
  right: number
  canvas: HTMLCanvasElement | null
  error: string | null
}

// Text sits on its own translucent strip, like the editor's code, so the patch shows through
const STRIP = 'bg-stone-950/70 backdrop-blur-[1px]'

/** Every word of the search appears somewhere in the path, in any order, ignoring case */
function matches(path: string, query: string): boolean {
  const haystack = path.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}

type FileBrowserProps = {
  /** The layer it opens files in; the search refocuses when this changes */
  instanceId: string
  useFolder: typeof useWorkingDirectoryStore
  /** The file the layer has open, marked in the list */
  currentPath: string | null
  /** "patch" or "config", for labels */
  noun: string
  /** The noun's plural, for the heading and the search */
  nouns: string
  /** What the folder lists, e.g. ".js" */
  extensions: string
  open: (path: string) => Promise<boolean>
  openElsewhere: () => Promise<boolean>
  /** Hover a file to run it in a card (Hydra patches) */
  hoverPreview: boolean
  /**
   * Opens the default file that ships with Pomegranate, from a **default** button in place of
   * **examples** (Poiesis configs)
   */
  openDefault?: () => Promise<boolean>
}

/** The file browser over the focused Hydra patch: its .js patches */
export function PatchBrowser({ instance }: { instance: ActiveSource<HydraState> }) {
  const currentPath = instance.useStore((state) => state.shaderPath)
  return (
    <FileBrowser
      instanceId={instance.instanceId}
      useFolder={useWorkingDirectoryStore}
      currentPath={currentPath}
      noun="patch"
      nouns="patches"
      extensions=".js"
      open={openPatchFile}
      openElsewhere={openPatchFromAnywhere}
      hoverPreview
    />
  )
}

/** The file browser over Poiesis: its .mjs configs, from their own folder */
export function ConfigBrowser({ instance }: { instance: ActiveSource<PoiesisState> }) {
  const currentPath = instance.useStore((state) => state.configPath)
  return (
    <FileBrowser
      instanceId={instance.instanceId}
      useFolder={useConfigDirectoryStore}
      currentPath={currentPath}
      noun="config"
      nouns="configs"
      extensions=".mjs"
      open={(path) => openConfigFile(instance, path)}
      openElsewhere={() => openConfigFromAnywhere(instance)}
      hoverPreview={false}
      openDefault={() => openConfigFile(instance, EXAMPLES.defaultConfig)}
    />
  )
}

/**
 * File browser over the focused layer (Cmd+O): Hydra patches from the working directory, or
 * Poiesis configs from the config folder. Lists every matching file in the folder, then files
 * opened from other folders this session; picking one opens it in the layer and hides the
 * browser. Open file, Open folder and Open session sit under the folder name. The background is
 * transparent so the layer stays visible. The list refreshes when the window regains focus.
 * For patches, hovering a file runs it in a small hidden Hydra instance and shows it in a card
 * beside the list. A search box at the top filters the list and has focus whenever the browser
 * opens, in an existing layer or a new one: Up and Down pick a file, Enter opens it, Escape clears
 * the search and then hides the browser.
 */
function FileBrowser({
  instanceId,
  useFolder,
  currentPath,
  noun,
  nouns,
  extensions,
  open,
  openElsewhere: openFromAnywhere,
  hoverPreview,
  openDefault
}: FileBrowserProps) {
  const { directory, files, truncated, extraFiles, choose, refresh, toggleExamples } = useFolder()
  const examples = directory === EXAMPLES.folder
  const setOpen = useBrowserStore((state) => state.setOpen)

  useEffect(() => {
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  // Hover preview card, placed beside the list next to the hovered file
  const outerRef = useRef<HTMLDivElement>(null)
  const columnRef = useRef<HTMLDivElement>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  const [card, setCard] = useState<HoverCard | null>(null)

  const clearHover = () => {
    window.clearTimeout(hoverTimer.current)
    hideHoverPreview()
    setCard(null)
  }
  useEffect(() => {
    if (!hoverPreview) return
    prepareHoverPreview()
    return clearHover
  }, [hoverPreview])

  const hover = (path: string, name: string, row: HTMLElement) => {
    if (!hoverPreview) return
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(async () => {
      const outer = outerRef.current?.getBoundingClientRect()
      const column = columnRef.current?.getBoundingClientRect()
      if (!outer || !column) return
      const rowRect = row.getBoundingClientRect()
      const centered = rowRect.top - outer.top + rowRect.height / 2 - CARD_HEIGHT / 2
      const top = Math.max(16, Math.min(centered, outer.height - CARD_HEIGHT - 16))
      const right = outer.right - column.left + 8
      // A later frame that fails replaces the picture with the error
      const failed = (error: string) =>
        setCard((card) => (card?.path === path ? { ...card, canvas: null, error } : card))
      const result = await showHoverPreview(path, failed)
      if (result.status === 'stale') return
      setCard({
        path,
        name,
        top,
        right,
        canvas: result.status === 'shown' ? result.canvas : null,
        error: result.status === 'error' ? result.error : null
      })
    }, HOVER_DELAY_MS)
  }

  const leave = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(clearHover, HOVER_DELAY_MS)
  }

  // Search: focused (and emptied) whenever the browser opens, or a layer opens or is picked under it
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  // The file Up/Down picked, by its place in the filtered list; with a search, the first by default
  const [picked, setPicked] = useState<number | null>(null)
  useEffect(() => {
    setQuery('')
    setPicked(null)
    // After the layer's editor has mounted, so it can't take the focus back
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [instanceId])

  const folderName = examples
    ? 'Examples'
    : (directory?.split(/[\\/]/).filter(Boolean).at(-1) ?? directory)

  const select = async (path: string) => {
    clearHover()
    if (await open(path)) setOpen(false)
  }

  const openElsewhere = async () => {
    if (await openFromAnywhere()) setOpen(false)
  }

  const openDefaultFile = async () => {
    if (openDefault && (await openDefault())) setOpen(false)
  }

  // What the search leaves, in list order: working-folder files, then files from other folders
  const shownFiles = files
    .map(({ path, relativePath }) => {
      const slash = relativePath.lastIndexOf('/')
      return {
        path,
        folder: relativePath.slice(0, slash + 1),
        name: relativePath.slice(slash + 1)
      }
    })
    .filter(({ folder, name }) => matches(folder + name, query))
  const shownExtras = extraFiles
    .map((path) => {
      const parts = path.split(/[\\/]/).filter(Boolean)
      return {
        path,
        folder: parts.length > 1 ? `${parts.at(-2)}/` : '',
        name: parts.at(-1) ?? path
      }
    })
    .filter(({ folder, name }) => matches(folder + name, query))
  const shown = [...shownFiles, ...shownExtras]
  const pick = picked ?? (query && shown.length > 0 ? 0 : null)
  const pickedPath =
    pick === null || shown.length === 0 ? null : shown[Math.min(pick, shown.length - 1)].path

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // Ctrl+N and Ctrl+P step down and up too, as in Emacs and VS Code's quick open (Alt+N and
    // Alt+P off the Mac, where Ctrl+N and Ctrl+P are New Layer and Toggle Poiesis)
    const editorCtrl = isMac ? event.ctrlKey && !event.altKey : event.altKey && !event.ctrlKey
    const ctrlOnly = editorCtrl && !event.metaKey && !event.shiftKey
    const step =
      event.key === 'ArrowDown' || (ctrlOnly && event.key === 'n')
        ? 'down'
        : event.key === 'ArrowUp' || (ctrlOnly && event.key === 'p')
          ? 'up'
          : null
    if (step) {
      event.preventDefault()
      if (shown.length === 0) return
      const down = step === 'down'
      const from = pick === null ? null : Math.min(pick, shown.length - 1)
      if (from === null) setPicked(down ? 0 : shown.length - 1)
      else setPicked((from + (down ? 1 : -1) + shown.length) % shown.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (pickedPath) void select(pickedPath)
    } else if (event.key === 'Escape') {
      // Clear the search first, then hide the browser
      event.preventDefault()
      event.stopPropagation()
      if (query || picked !== null) {
        setQuery('')
        setPicked(null)
      } else setOpen(false)
    }
  }

  const row = (path: string, folder: string, name: string) => (
    <li key={path} className="max-w-full">
      <button
        ref={path === pickedPath ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
        className={`max-w-full text-left border-none px-2 py-0.5 truncate ${path === currentPath ? 'bg-highlight/90 text-stone-50' : path === pickedPath ? 'bg-highlight/50 text-stone-50' : `${STRIP} hover:bg-highlight/50`}`}
        onClick={() => void select(path)}
        onMouseEnter={(event) => hover(path, name, event.currentTarget)}
        onMouseLeave={leave}
        title={path}
      >
        <span className="text-stone-400">{folder}</span>
        {name}
      </button>
    </li>
  )

  return (
    <div ref={outerRef} className="absolute inset-0 z-20 pointer-events-none flex justify-end p-4">
      {card && (
        <div
          className={`absolute flex flex-col gap-0.5 ${STRIP} p-1`}
          style={{ top: card.top, right: card.right, width: CARD_WIDTH }}
          aria-label={`Preview of ${card.name}`}
        >
          {card.canvas ? (
            <CanvasMirror
              source={card.canvas}
              followLens
              className="block w-full aspect-video bg-black"
            />
          ) : (
            <div className="w-full aspect-video bg-black text-[10px] text-rose-300 p-2 overflow-hidden">
              Can&apos;t preview: {card.error}
            </div>
          )}
          <span className="text-[10px] leading-3.5 text-stone-300 truncate px-0.5">
            {card.name}
          </span>
        </div>
      )}
      <div
        ref={columnRef}
        className="pointer-events-auto w-80 max-w-full max-h-full min-h-0 flex flex-col gap-2 font-neon"
      >
        <div className={`flex items-center gap-2 text-xs px-2 py-1 ${STRIP}`}>
          <span className="font-bold text-sm shrink-0">{nouns.toUpperCase()}</span>
          <span className="truncate grow text-stone-300" title={directory ?? undefined}>
            {folderName ?? 'No folder open'}
          </span>
          {directory && (
            <button className="shrink-0" onClick={() => void refresh()} title="Refresh file list">
              ↻
            </button>
          )}
          {openDefault ? (
            // The default config that ships with Pomegranate
            <button
              className="shrink-0 h-5 px-1 text-[10px]"
              onClick={() => void openDefaultFile()}
              title={`Open the default ${noun}`}
            >
              default
            </button>
          ) : (
            // The examples that ship with Pomegranate; shown until you pick a folder of your own
            <button
              className={`shrink-0 h-5 px-1 text-[10px] ${examples ? 'bg-highlight border-highlight' : ''}`}
              onClick={() => void toggleExamples()}
              title={examples ? 'Back to your own folder' : `Show the example ${nouns}`}
            >
              examples
            </button>
          )}
          <button
            className="shrink-0 border-none bg-transparent hover:bg-transparent text-stone-400 hover:text-highlight px-1"
            onClick={() => setOpen(false)}
            {...hint('Hide the file browser', SHORTCUTS.toggleBrowser)}
            aria-label="Hide the file browser"
          >
            ×
          </button>
        </div>

        <div className="flex flex-wrap gap-1 text-xs">
          <button
            className={STRIP}
            onClick={() => void openElsewhere()}
            title={`Open a ${extensions} ${noun} from any folder. Files from outside this folder are added to the list for this session.`}
          >
            Open file
          </button>
          <button
            className={STRIP}
            onClick={() => void choose()}
            title={`Change the folder ${nouns} are listed from`}
          >
            Open folder
          </button>
          <button
            className={STRIP}
            onClick={() => void useSessionStore.getState().open()}
            {...hint('Open a .pom session', SHORTCUTS.openSession)}
          >
            Open session
          </button>
        </div>

        <input
          ref={searchRef}
          id={BROWSER_SEARCH_ID}
          type="text"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setPicked(null)
          }}
          onKeyDown={onSearchKey}
          placeholder={`Search ${nouns}`}
          aria-label="Search files"
          spellCheck={false}
          className={`${STRIP} text-xs px-2 py-1 w-full border border-stone-700 focus:border-highlight outline-none text-stone-100 placeholder:text-stone-500`}
        />

        {directory === null ? (
          <span className={`text-xs text-stone-400 px-2 py-1 w-fit ${STRIP}`}>
            Open a folder to list its {extensions} {nouns}.
          </span>
        ) : files.length === 0 ? (
          <span className={`text-xs text-stone-400 px-2 py-1 w-fit ${STRIP}`}>
            No {extensions} files in this folder.
          </span>
        ) : shownFiles.length === 0 ? (
          <span className={`text-xs text-stone-400 px-2 py-1 w-fit ${STRIP}`}>
            No files here match.
          </span>
        ) : (
          <ul className="border-none min-h-0 overflow-y-auto no-scrollbar text-xs flex flex-col items-start gap-px">
            {shownFiles.map(({ path, folder, name }) => row(path, folder, name))}
            {truncated && (
              <li className={`text-stone-400 px-2 ${STRIP}`}>
                Only the first 1000 files are listed.
              </li>
            )}
          </ul>
        )}

        {shownExtras.length > 0 && (
          <>
            <span className={`text-xs text-stone-400 px-2 py-0.5 w-fit ${STRIP}`}>
              from other folders
            </span>
            <ul className="border-none shrink-0 max-h-32 overflow-y-auto no-scrollbar text-xs flex flex-col items-start gap-px">
              {shownExtras.map(({ path, folder, name }) => row(path, folder, name))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
