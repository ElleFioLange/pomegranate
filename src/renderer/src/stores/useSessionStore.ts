import { create } from 'zustand'
import { overlayId, splitOverlayId } from '@renderer/graphics/overlayIds'
import { useSourcesStore } from './useSourcesStore'
import { useBrowserStore } from './useBrowserStore'
import { MixerParams, useGraphicsStore } from './useGraphicsStore'
import { MixSnapshot, MixerPreset, mergeOrder, useMixerPresetsStore } from './useMixerPresetsStore'
import {
  isExamples,
  useConfigDirectoryStore,
  useWorkingDirectoryStore
} from './useWorkingDirectoryStore'

const ownFolder = (directory: string | null): string | null =>
  isExamples(directory) ? null : directory
import { baseName, isRecord, num, str } from '@renderer/sources/session'
import run from '@renderer/utils/actions/run'
import { aspectLabel, parseAspect, useAspectStore } from './useAspectStore'
import { useBeatClock } from '@renderer/graphics/beatClock'
import { cleanGradient, Gradient, usePaletteStore } from '@renderer/graphics/palette'
import { v4 as uuid } from 'uuid'

/**
 * A .pom session file: every open layer (with its patch text as it stands, saved or not),
 * the mixer, its presets, and the working directory. JSON, so it diffs and hand-edits fine.
 *
 * Layers are keyed "layer-1", "layer-2"... in the file, and the mixer refers to those keys,
 * since instance ids are new every time Pomegranate starts.
 */
const FORMAT = 'pomegranate-session'
/** What .lly files saved before the app was renamed from Lily say; still opened */
const LEGACY_FORMAT = 'lily-session'
const VERSION = 1

type LlyLayer = { id: string; source: string; name: string; data?: unknown }
type LlyMix = MixSnapshot
type LlyFile = {
  format: typeof FORMAT
  version: number
  workingDirectory: string | null
  /** Files opened from outside the working directory, listed in the browser */
  extraFiles: string[]
  /** The Poiesis config folder, and configs opened from elsewhere */
  configDirectory: string | null
  configExtraFiles: string[]
  focused: string | null
  layers: LlyLayer[]
  mixer: LlyMix
  presets: (LlyMix & { name: string })[]
  fadeSeconds: number
  /** View > Aspect Ratio's shape ("9:16"), or null to match the performance window */
  aspect?: string | null
  /** The beat clock's tempo */
  bpm?: number
  /** The palette (graphics/palette.ts); sessions without one leave it as it is */
  palette?: {
    enabled: boolean
    /** Stops and midpoints; files from before them have only `colors`, spread evenly */
    gradient?: Gradient
    colors?: string[]
    amount: number
    /** Whether black stays black; files without it leave it as it is */
    keepBlack?: boolean
    /** The palette picked (`PaletteKey`), and the palettes saved to this session */
    selected?: string | null
    saved?: { id: string; name: string; gradient?: Gradient; colors?: string[] }[]
  }
}

/** Rewrites a mix's ids through a map, dropping ids the map doesn't know. */
function remapMix(mix: MixSnapshot, mapLayer: (id: string) => string | undefined): MixSnapshot {
  // Extra overlays ("<layer>/config") follow their layer
  const map = (id: string) => {
    const { instanceId, channel } = splitOverlayId(id)
    const mapped = mapLayer(instanceId)
    return mapped && channel ? overlayId(mapped, channel) : mapped
  }
  const params = (record: Record<string, MixerParams>) =>
    Object.fromEntries(
      Object.entries(record).flatMap(([id, value]) => {
        const mapped = map(id)
        return mapped ? [[mapped, value]] : []
      })
    )
  const order = (ids: string[]) => ids.map(map).filter((id): id is string => id !== undefined)
  return {
    graphics: params(mix.graphics),
    editors: params(mix.editors),
    graphicsOrder: order(mix.graphicsOrder),
    editorsOrder: order(mix.editorsOrder)
  }
}

/** Reads a mix from untrusted file data, keeping only well-formed params. */
function readMix(value: unknown): MixSnapshot {
  const mix = isRecord(value) ? value : {}
  const params = (record: unknown) =>
    Object.fromEntries(
      Object.entries(isRecord(record) ? record : {}).flatMap(([id, p]) => {
        if (!isRecord(p)) return []
        const alpha = num(p.alpha)
        const blendMode = str(p.blendMode)
        const clean: Partial<MixerParams> = {
          ...(alpha !== undefined && { alpha: Math.min(1, Math.max(0, alpha)) }),
          ...(blendMode !== undefined && { blendMode }),
          ...(typeof p.enabled === 'boolean' && { enabled: p.enabled })
        }
        return [[id, clean]]
      })
    ) as Record<string, MixerParams>
  const order = (ids: unknown) =>
    Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  return {
    graphics: params(mix.graphics),
    editors: params(mix.editors),
    graphicsOrder: order(mix.graphicsOrder),
    editorsOrder: order(mix.editorsOrder)
  }
}

export function serializeSession(): LlyFile {
  const { active, focused } = useSourcesStore.getState()
  const live = useGraphicsStore.getState()
  const { presets, fadeSeconds } = useMixerPresetsStore.getState()
  const { fixed } = useAspectStore.getState()

  const fileIds = new Map<string, string>()
  const layers: LlyLayer[] = Object.values(active).map((source, i) => {
    const id = `layer-${i + 1}`
    fileIds.set(source.instanceId, id)
    return {
      id,
      source: source.manifest.id,
      name: source.name,
      data: source.serialize?.(source.instanceId)
    }
  })
  const toFile = (instanceId: string) => fileIds.get(instanceId)

  return {
    format: FORMAT,
    version: VERSION,
    // The examples' folder is the app's own and moves between computers, so it isn't kept
    workingDirectory: ownFolder(useWorkingDirectoryStore.getState().directory),
    extraFiles: useWorkingDirectoryStore.getState().extraFiles,
    configDirectory: ownFolder(useConfigDirectoryStore.getState().directory),
    configExtraFiles: useConfigDirectoryStore.getState().extraFiles,
    focused: focused ? (toFile(focused) ?? null) : null,
    layers,
    mixer: remapMix(live, toFile),
    presets: presets.map(({ name, ...mix }) => ({ name, ...remapMix(mix, toFile) })),
    fadeSeconds,
    aspect: fixed ? aspectLabel(fixed) : null,
    bpm: useBeatClock.getState().bpm,
    palette: (({ enabled, gradient, amount, keepBlack, selected, session }) => ({
      enabled,
      gradient,
      amount,
      keepBlack,
      selected,
      saved: session
    }))(usePaletteStore.getState())
  }
}

/** Replaces the current session with one read from a .pom file. Throws if it isn't one. */
export async function restoreSession(content: string): Promise<void> {
  const file: unknown = JSON.parse(content)
  if (!isRecord(file) || (file.format !== FORMAT && file.format !== LEGACY_FORMAT)) {
    throw new Error('Not a Pomegranate session file')
  }
  if ((num(file.version) ?? 0) > VERSION) {
    throw new Error('This session was saved by a newer version of Pomegranate')
  }

  const sources = useSourcesStore.getState()
  useMixerPresetsStore.getState().cancelFade()

  // Close every layer that can be closed; pinned layers (Poiesis) are reused
  Object.values(sources.active)
    .filter((source) => !source.manifest.pinned)
    .forEach((source) => sources.unloadSource(source.instanceId))

  const instanceIds = new Map<string, string>()
  const layers = Array.isArray(file.layers) ? file.layers.filter(isRecord) : []
  for (const layer of layers) {
    const fileId = str(layer.id)
    const sourceId = str(layer.source)
    if (!fileId || !sourceId) continue
    const definition = useSourcesStore.getState().registered[sourceId]
    if (!definition) continue // e.g. Poiesis in a build without it

    const instanceId = definition.manifest.pinned
      ? Object.values(useSourcesStore.getState().active).find((s) => s.manifest.id === sourceId)
          ?.instanceId
      : useSourcesStore.getState().loadSource(sourceId)
    if (!instanceId) continue

    instanceIds.set(fileId, instanceId)
    const name = str(layer.name)
    if (name) useSourcesStore.getState().renameLayer(instanceId, name)
    definition.restore?.(instanceId, layer.data)
  }

  // Show the restored patches. If none came back, add an empty layer, which opens the browser.
  useBrowserStore.getState().setOpen(false)
  if (!Object.values(useSourcesStore.getState().active).some((s) => s.manifest.id === 'hydra')) {
    useSourcesStore.getState().addLayer()
  }

  const toInstance = (fileId: string) => instanceIds.get(fileId)

  // Mixer: apply each layer's params, then the saved order (new layers keep their place after)
  const mix = remapMix(readMix(file.mixer), toInstance)
  const live = useGraphicsStore.getState()
  for (const type of ['graphics', 'editors'] as const) {
    for (const [id, params] of Object.entries(mix[type])) {
      if (live[type][id] !== undefined) live.updateParams(id, type, params)
    }
    const orderKey = type === 'graphics' ? 'graphicsOrder' : 'editorsOrder'
    live.setOrder(type, mergeOrder(mix[orderKey], useGraphicsStore.getState()[orderKey]))
  }

  // Presets
  const presets: MixerPreset[] = (Array.isArray(file.presets) ? file.presets : [])
    .filter(isRecord)
    .map((preset, i) => ({
      id: uuid(),
      name: str(preset.name) ?? `preset ${i + 1}`,
      ...remapMix(readMix(preset), toInstance)
    }))
  const fadeSeconds = num(file.fadeSeconds)
  useMixerPresetsStore.setState({
    presets,
    ...(fadeSeconds !== undefined && { fadeSeconds: Math.max(0, fadeSeconds) })
  })

  // The shape the session was saved with (sessions from before View > Aspect Ratio match the
  // performance window)
  const aspect = str(file.aspect)
  useAspectStore.getState().choose(aspect ? parseAspect(aspect) : null)

  // The beat clock's tempo (sessions from before the beat clock keep the tempo as it is)
  const bpm = num(file.bpm)
  if (bpm !== undefined) useBeatClock.getState().setBpm(bpm)

  // The palette (sessions from before it leave it as it is). The session's own saved palettes
  // go with it, so another session's never carry over
  if (isRecord(file.palette)) {
    const palette = usePaletteStore.getState()
    palette.setGradient(cleanGradient(file.palette.gradient, file.palette.colors))
    const amount = num(file.palette.amount)
    if (amount !== undefined) palette.setAmount(amount)
    if (typeof file.palette.keepBlack === 'boolean') palette.setKeepBlack(file.palette.keepBlack)
    palette.setEnabled(file.palette.enabled === true)
    palette.setSession(file.palette.saved, file.palette.selected)
  } else usePaletteStore.getState().setSession([], usePaletteStore.getState().selected)

  const workingDirectory = str(file.workingDirectory)
  if (workingDirectory) await useWorkingDirectoryStore.getState().setDirectory(workingDirectory)
  const extraFiles = Array.isArray(file.extraFiles) ? file.extraFiles : []
  useWorkingDirectoryStore
    .getState()
    .setExtraFiles(extraFiles.filter((path): path is string => typeof path === 'string'))

  const configDirectory = str(file.configDirectory)
  if (configDirectory) await useConfigDirectoryStore.getState().setDirectory(configDirectory)
  const configExtraFiles = Array.isArray(file.configExtraFiles) ? file.configExtraFiles : []
  useConfigDirectoryStore
    .getState()
    .setExtraFiles(configExtraFiles.filter((path): path is string => typeof path === 'string'))

  const focused = str(file.focused)
  const focusedId = focused ? toInstance(focused) : undefined
  const fallback = Object.values(useSourcesStore.getState().active).find(
    (s) => s.manifest.id === 'hydra'
  )?.instanceId
  useSourcesStore.getState().setFocused(focusedId ?? fallback ?? null)

  // Start every layer's patch so the session comes back running
  run()
}

interface SessionState {
  /** Where the current session was last saved or opened from */
  path: string | null
  open: () => Promise<void>
  save: () => Promise<void>
  saveAs: () => Promise<void>
}

/** A path's last part, extension included (.pom, or .lly from before the rename) */
const fileName = (path: string): string => path.split(/[\\/]/).at(-1) ?? path

const setTitle = (path: string | null) => {
  document.title = path ? `${baseName(path)} · Pomegranate` : 'Pomegranate'
}

export const useSessionStore = create<SessionState>((set, get) => ({
  path: null,

  open: async () => {
    const { success, content, path, error } = await window.api.session.open()
    if (!success || content === undefined || !path) {
      if (error && error !== 'No file selected') console.error(error)
      return
    }
    try {
      await restoreSession(content)
      set({ path })
      setTitle(path)
    } catch (err) {
      console.error('[session] Failed to open', err)
      alert(`Couldn't open ${fileName(path)}: ${err instanceof Error ? err.message : err}`)
    }
  },

  save: async () => {
    const { path } = get()
    if (!path) return get().saveAs()
    const content = JSON.stringify(serializeSession(), null, 2)
    const result = await window.api.session.write(content, path)
    if (!result.success) alert(`Couldn't save the session: ${result.error}`)
  },

  saveAs: async () => {
    const { path } = get()
    const content = JSON.stringify(serializeSession(), null, 2)
    const result = await window.api.session.saveAs(
      content,
      path ? `${baseName(path)}.pom` : undefined
    )
    if (result.success && result.path) {
      set({ path: result.path })
      setTitle(result.path)
      void useWorkingDirectoryStore.getState().refresh()
    }
  }
}))
