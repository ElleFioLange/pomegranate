import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BlendMode,
  GraphicsState,
  MixerParams,
  useGraphicsStore
} from '@renderer/stores/useGraphicsStore'
import { BLEND_MODES } from '@renderer/graphics/blendModes'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'
import {
  MixSnapshot,
  MixerPreset,
  useMixerPresetsStore
} from '@renderer/stores/useMixerPresetsStore'
import { DocsButton } from './Docs'
import Header from './common/Header'
import { useMixerLayoutStore } from '@renderer/stores/useMixerLayoutStore'
import { extraOverlays, splitOverlayId } from '@renderer/graphics/overlayIds'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'
import { useModifiers } from '@renderer/utils/useModifiers'

const ALT = navigator.platform.toUpperCase().includes('MAC') ? 'Option' : 'Alt'

type ChannelControlProps = {
  label: string
  title: string
  params: Partial<MixerParams>
  update: (updates: Partial<MixerParams>) => void
  /** The key that turns this channel on and off (the focused layer's, on the live mix) */
  keys?: string
  /** The key that fades it in or out */
  fadeKeys?: string
}

/** One channel of a layer (its code overlay or its graphics): on/off, opacity and blend mode. */
function ChannelControl({ label, title, params, update, keys, fadeKeys }: ChannelControlProps) {
  const enabled = params.enabled ?? false
  return (
    <div className="grid grid-cols-[12px_56px_minmax(0,1fr)_auto] gap-2 items-center">
      <span />
      <button
        className={`text-left text-xs border-none bg-transparent hover:bg-transparent p-0 text-stone-400 hover:text-highlight ${enabled ? 'hover:line-through' : 'line-through opacity-60'}`}
        onClick={() => update({ enabled: !enabled })}
        {...(keys
          ? hint(
              `Turn ${title} ${enabled ? 'off' : 'on'}`,
              keys,
              ...(fadeKeys ? [[fadeKeys, 'fades'] as [string, string]] : [])
            )
          : { title: `${title}: click to turn ${enabled ? 'off' : 'on'}` })}
      >
        {label}
      </button>
      <input
        type="range"
        value={params.alpha ?? 0}
        onChange={({ target: { value } }) => update({ alpha: parseFloat(value) })}
        step={0.01}
        min={0}
        max={1}
        aria-label={`${title} opacity`}
      />
      <select
        value={(params.blendMode ?? 'source-over') as string}
        onChange={({ target: { value } }) => update({ blendMode: value as BlendMode })}
        className="bg-stone-900 border border-stone-700 text-xs px-1 cursor-pointer"
        title={`${title} blend mode`}
      >
        {BLEND_MODES.map(({ value, label }) => (
          <option key={value as string} value={value as string}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )
}

type LayerGroupProps = {
  id: string
  name: string
  focused: boolean
  editor?: Partial<MixerParams>
  graphics?: Partial<MixerParams>
  /** The main overlay's channel name ("editor", or the source's editorLabel) */
  editorLabel?: string
  /** Extra overlays (e.g. Poiesis's config): channel name, overlay id and params */
  extras?: { channel: string; id: string; params: Partial<MixerParams> }[]
  updateParams: GraphicsState['updateParams']
  /** Show Cmd+G / Cmd+E on the channels (live mix only: the keys act on it) */
  shortcuts?: boolean
  /** Reordering is armed from the grip only; omitted for layers that don't move */
  drag?: {
    onDragStart: () => void
    onDrop: () => void
  }
}

/** A layer's channels grouped together: its graphics and the code shown over them. */
function LayerGroup({
  id,
  name,
  focused,
  editor,
  graphics,
  editorLabel = 'editor',
  extras = [],
  updateParams,
  shortcuts = false,
  drag
}: LayerGroupProps) {
  const keyed = shortcuts && focused
  const setFocused = useSourcesStore((state) => state.setFocused)
  // Row drag (reorder) only arms from the ⠿ grip — a draggable row swallows
  // mousedown-drag on the range inputs, making the slider thumbs undraggable.
  const [dragArmed, setDragArmed] = useState(false)
  // Focusing a patch scrolls the mixer just enough to show its settings
  const groupRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focused) groupRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focused])
  return (
    <div
      ref={groupRef}
      data-layer-group
      draggable={drag !== undefined && dragArmed}
      onDragStart={drag?.onDragStart}
      onDragEnd={() => setDragArmed(false)}
      onDragOver={(e) => drag && e.preventDefault()}
      onDrop={drag?.onDrop}
      className={`flex flex-col gap-1 rounded-sm px-1 py-1.5 border ${focused ? 'border-highlight bg-stone-800/50' : 'border-transparent'}`}
    >
      <div className="grid grid-cols-[12px_minmax(0,1fr)] gap-2 items-center">
        {drag ? (
          <span
            className="text-stone-500 select-none cursor-grab active:cursor-grabbing"
            onMouseDown={() => setDragArmed(true)}
            onMouseUp={() => setDragArmed(false)}
            title="Drag to reorder"
          >
            ⠿
          </span>
        ) : (
          <span />
        )}
        <button
          className="text-left text-xs border-none bg-transparent hover:bg-transparent p-0 hover:text-highlight truncate"
          onClick={() => setFocused(id)}
          title={`Show ${name}`}
        >
          {name}
        </button>
      </div>
      {graphics && (
        <ChannelControl
          label="graphics"
          title={`${name} graphics`}
          params={graphics}
          update={(updates) => updateParams(id, 'graphics', updates)}
          keys={keyed ? SHORTCUTS.toggleGraphics : undefined}
          fadeKeys={SHORTCUTS.fadeGraphics}
        />
      )}
      {editor && (
        <ChannelControl
          label={editorLabel}
          title={`${name} ${editorLabel} overlay`}
          params={editor}
          update={(updates) => updateParams(id, 'editors', updates)}
          keys={keyed ? (graphics ? SHORTCUTS.toggleCode : SHORTCUTS.toggleGraphics) : undefined}
          fadeKeys={graphics ? SHORTCUTS.fadeCode : SHORTCUTS.fadeGraphics}
        />
      )}
      {extras.map(({ channel, id: extraId, params }, index) => (
        <ChannelControl
          key={extraId}
          label={channel}
          title={`${name} ${channel} overlay`}
          params={params}
          update={(updates) => updateParams(extraId, 'editors', updates)}
          // Without graphics (Poiesis), Cmd+G is the text, Cmd+E the config and Cmd+L the log
          // (toggleTarget); with Shift they fade
          keys={
            keyed && !graphics
              ? channel === 'log'
                ? SHORTCUTS.toggleLog
                : channel === 'config' || index === 0
                  ? SHORTCUTS.toggleCode
                  : undefined
              : undefined
          }
          fadeKeys={channel === 'log' ? SHORTCUTS.fadeLog : SHORTCUTS.fadeCode}
        />
      ))}
    </div>
  )
}

type MixerSectionsProps = Pick<
  GraphicsState,
  'editors' | 'graphics' | 'editorsOrder' | 'graphicsOrder' | 'updateParams' | 'reorderSource'
> & {
  /** The live mix: show the keys that act on it */
  shortcuts?: boolean
}

/**
 * The mix grouped by layer: each layer's graphics and code overlay together, in stacking order.
 * Moving a layer moves both. Layers with only a code overlay (Poiesis) come last and stay put.
 * Driven by either the live graphics store or the preview store.
 */
export function MixerSections({
  editors,
  graphics,
  editorsOrder,
  graphicsOrder,
  updateParams,
  reorderSource,
  shortcuts = false
}: MixerSectionsProps) {
  const { getInstance, focused } = useSourcesStore()
  const dragged = useRef<string | null>(null)

  const layers = graphicsOrder.filter((id) => graphics[id] && getInstance(id))
  const editorOnly = editorsOrder.filter((id) => !graphics[id] && editors[id] && getInstance(id))
  const extrasOf = (id: string) =>
    extraOverlays(id, editorsOrder)
      .filter((extraId) => editors[extraId])
      .map((extraId) => ({
        channel: splitOverlayId(extraId).channel ?? '',
        id: extraId,
        params: editors[extraId]
      }))

  // Move a layer's graphics and its code overlay to the target layer's place
  function moveLayer(from: string, to: string) {
    const gFrom = graphicsOrder.indexOf(from)
    const gTo = graphicsOrder.indexOf(to)
    if (gFrom !== -1 && gTo !== -1) reorderSource('graphics', gFrom, gTo)
    const eFrom = editorsOrder.indexOf(from)
    const eTo = editorsOrder.indexOf(to)
    if (eFrom !== -1 && eTo !== -1) reorderSource('editors', eFrom, eTo)
  }

  return (
    <>
      <span className="font-bold my-1 text-sm">LAYERS</span>
      {layers.map((id) => (
        <LayerGroup
          key={id}
          id={id}
          name={getInstance(id)!.name}
          focused={id === focused}
          graphics={graphics[id]}
          editor={editors[id]}
          editorLabel={getInstance(id)!.manifest.editorLabel}
          extras={extrasOf(id)}
          updateParams={updateParams}
          shortcuts={shortcuts}
          drag={{
            onDragStart: () => {
              dragged.current = id
            },
            onDrop: () => {
              if (dragged.current && dragged.current !== id) moveLayer(dragged.current, id)
              dragged.current = null
            }
          }}
        />
      ))}
      {editorOnly.length > 0 && <div className="h-px bg-stone-700 my-1" aria-hidden="true" />}
      {editorOnly.map((id) => (
        <LayerGroup
          key={id}
          id={id}
          name={getInstance(id)!.name}
          focused={id === focused}
          editor={editors[id]}
          editorLabel={getInstance(id)!.manifest.editorLabel}
          extras={extrasOf(id)}
          updateParams={updateParams}
          shortcuts={shortcuts}
        />
      ))}
    </>
  )
}

type PresetsProps = {
  mix: MixSnapshot // The mix saved by "+ save" / Shift+click
  onRecall: (preset: MixerPreset) => void
  /** The preview mixer's list (Cmd+S saves there) */
  preview?: boolean
}

// Shared preset list; the live mixer recalls with a crossfade, the preview mixer instantly
function Presets({ mix, onRecall, preview = false }: PresetsProps) {
  const { presets, fadeSeconds, fading, askToSave, overwritePreset, deletePreset, setFadeSeconds } =
    useMixerPresetsStore()
  // Holding Shift turns a click into delete, Alt (Option) into overwrite: the hovered preset shows it
  const { shift, alt } = useModifiers()

  return (
    <>
      <div className="flex justify-between items-center gap-2 my-1">
        <span className="flex gap-2">
          <span className="font-bold text-sm">PRESETS</span>
          <button
            onClick={() => askToSave(mix)}
            {...hint('Save this mix as a new preset', ...(preview ? [SHORTCUTS.savePreset] : []))}
          >
            save
          </button>
        </span>
        <label
          className="flex items-center gap-2"
          title="Crossfade time for recalling presets on the live mix and for send to live"
        >
          <span className={fading ? 'text-amber-400' : ''}>{fading ? 'fading' : 'fade'}</span>
          <input
            type="range"
            className="w-20"
            value={fadeSeconds}
            onChange={({ target: { value } }) => setFadeSeconds(parseFloat(value))}
            step={0.1}
            min={0}
            max={10}
          />
          <span className="w-8 text-right text-stone-400">{fadeSeconds.toFixed(1)}s</span>
        </label>
      </div>
      <div className="flex gap-2 flex-wrap">
        {presets.map((preset, index) => (
          <button
            key={preset.id}
            className={
              shift
                ? 'hover:bg-stone-950 hover:border-dashed hover:border-red-500 hover:text-red-400 hover:line-through hover:before:content-["✕"] hover:before:mr-1 hover:before:inline-block'
                : alt
                  ? 'hover:bg-amber-900 hover:border-amber-500 hover:text-amber-100'
                  : ''
            }
            onClick={(e) =>
              e.shiftKey
                ? deletePreset(preset.id)
                : e.altKey
                  ? overwritePreset(preset.id, mix)
                  : onRecall(preset)
            }
            {...hint(
              shift
                ? 'Delete this preset'
                : alt
                  ? 'Overwrite this preset with the current mix'
                  : `${preview ? 'Load it into the preview mix' : 'Fade the live mix to it'}; Shift+click deletes it, ${ALT}+click overwrites it`,
              ...(index < 9 ? [SHORTCUTS.nthPreset + (index + 1)] : [])
            )}
          >
            {preset.name}
          </button>
        ))}
      </div>
    </>
  )
}

/** The mixer's header (h-8), px */
const HEADER_HEIGHT = 32
/** Room under the first layer when the mixer fits it, px */
const FIT_PADDING = 8

export default function Mixer() {
  const live = useGraphicsStore()
  const preview = usePreviewStore()
  const fadeLiveTo = useMixerPresetsStore((state) => state.fadeLiveTo)
  const presetCount = useMixerPresetsStore((state) => state.presets.length)
  const { expanded, toggle: toggleExpanded, setCompactHeight } = useMixerLayoutStore()
  // Touching the live mix by hand takes over from any running crossfade
  const cancelFade = () => useMixerPresetsStore.getState().cancelFade()
  const bodyRef = useRef<HTMLDivElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const [stickyHeight, setStickyHeight] = useState(0)
  const layerCount = (preview.active ? preview.graphicsOrder : live.graphicsOrder).length

  // How tall the mixer is when it isn't expanded: its header, the presets and fade (pinned at the
  // top) and the first layer, measured whenever any of them changes size
  useLayoutEffect(() => {
    const body = bodyRef.current
    const sticky = stickyRef.current
    if (!body || !sticky) return
    const measure = () => {
      setStickyHeight(sticky.offsetHeight)
      const first = body.querySelector<HTMLElement>('[data-layer-group]')
      const bottom = first ? first.offsetTop + first.offsetHeight : sticky.offsetHeight + 80
      setCompactHeight(HEADER_HEIGHT + bottom + FIT_PADDING)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(sticky)
    const first = body.querySelector<HTMLElement>('[data-layer-group]')
    if (first) observer.observe(first)
    return () => observer.disconnect()
  }, [preview.active, presetCount, layerCount, setCompactHeight])

  return (
    <div className="flex flex-col h-full">
      <Header title="MIXER" panel="mixer" actions={<DocsButton />}>
        <button
          className="h-5 shrink-0 text-xs"
          onClick={toggleExpanded}
          aria-pressed={expanded}
          {...hint(
            expanded
              ? 'Give the mixer its own height again'
              : 'Expand the mixer over the whole sidebar',
            SHORTCUTS.expandMixer
          )}
        >
          {expanded ? 'collapse' : 'expand'}
        </button>
        <button
          className={`h-5 shrink-0 text-xs ${preview.active ? 'bg-amber-400 text-stone-950 hover:bg-amber-300' : ''}`}
          onClick={preview.toggle}
          {...hint('Preview mode: rehearse a second mix', SHORTCUTS.previewMode)}
        >
          preview
        </button>
      </Header>

      <div
        ref={bodyRef}
        className="relative flex-1 overflow-y-auto no-scrollbar px-4 pb-8 text-xs flex flex-col gap-1 *:align-center font-neon"
        // A focused layer scrolled into view lands under the pinned presets, not behind them
        style={{ scrollPaddingTop: stickyHeight }}
      >
        {/* The presets and fade stay at the top as the layers scroll */}
        <div
          ref={stickyRef}
          className="sticky top-0 z-10 -mx-4 px-4 pt-2 pb-1 bg-stone-950 flex flex-col gap-1 shrink-0"
        >
          {preview.active ? (
            <>
              <div className="flex gap-2 flex-wrap shrink-0">
                <span className="font-bold my-1 text-sm text-amber-400">PREVIEW MIX</span>
                <button
                  className="ml-auto"
                  onClick={(event) => (event.shiftKey ? preview.cutToLive() : preview.fadeToLive())}
                  {...hint('Fade the live mix to this one', SHORTCUTS.fadeToLive, [
                    SHORTCUTS.cutToLive,
                    'at once'
                  ])}
                >
                  send
                </button>
              </div>
              <Presets mix={preview} onRecall={preview.applyMix} preview />
            </>
          ) : (
            <Presets mix={live} onRecall={fadeLiveTo} />
          )}
        </div>
        {preview.active ? (
          <MixerSections key="preview" {...preview} />
        ) : (
          <MixerSections
            key="live"
            {...live}
            shortcuts
            updateParams={(...args) => {
              cancelFade()
              live.updateParams(...args)
            }}
            reorderSource={(...args) => {
              cancelFade()
              live.reorderSource(...args)
            }}
          />
        )}
      </div>
    </div>
  )
}
