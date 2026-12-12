import { useRef, useState } from 'react'
import {
  cssGradient,
  defaultPaletteName,
  evenGradient,
  Gradient,
  PaletteKey,
  PaletteShelf,
  PALETTES,
  usePaletteStore
} from '@renderer/graphics/palette'
import GradientEditor from './GradientEditor'
import { useModifiers } from '@renderer/utils/useModifiers'

type Swatch = {
  key: PaletteKey
  name: string
  gradient: Gradient
  shelf?: PaletteShelf
  id?: string
}

/** The presets as gradients, made once */
const DEFAULT_SWATCHES: Swatch[] = PALETTES.map(({ name, colors }) => ({
  key: `default:${name}`,
  name,
  gradient: evenGradient(colors)
}))

/** The palette's on/off button, in its panel's header */
export function PaletteToggle() {
  const { enabled, setEnabled } = usePaletteStore()
  return (
    <button
      className={`h-5 shrink-0 text-xs px-1.5 ${enabled ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
      onClick={() => setEnabled(!enabled)}
      aria-pressed={enabled}
      title="Map the program's colours into the picked palette, after everything else (fades over the mixer's fade time)"
    >
      {enabled ? 'on' : 'off'}
    </button>
  )
}

/**
 * The PALETTE panel's body (Palette.tsx): maps the program into a palette, after everything else. The
 * palettes saved to this session, then the ones saved on this computer, then the defaults; the
 * gradient editor (GradientEditor.tsx), saving the gradient, and how much shows. Picking a
 * palette turns it on; the header's on button (PaletteToggle) turns it off and on again. Applies to the live program and the
 * preview mix alike.
 */
export default function PaletteControls() {
  const {
    enabled,
    amount,
    keepBlack,
    selected,
    session,
    global,
    pick,
    setAmount,
    setKeepBlack,
    remove
  } = usePaletteStore()
  const [naming, setNaming] = useState<PaletteShelf | null>(null)

  const shelves: { label: string; swatches: Swatch[] }[] = [
    {
      label: 'this session',
      swatches: session.map(({ id, name, gradient }) => ({
        key: `session:${id}`,
        name,
        gradient,
        shelf: 'session',
        id
      }))
    },
    {
      label: 'global',
      swatches: global.map(({ id, name, gradient }) => ({
        key: `global:${id}`,
        name,
        gradient,
        shelf: 'global',
        id
      }))
    },
    {
      label: 'default',
      swatches: DEFAULT_SWATCHES
    }
  ]

  return (
    <div className="px-4 pt-2 pb-4 text-xs flex flex-col gap-1 font-neon">
      {shelves
        .filter(({ swatches }) => swatches.length > 0)
        .map(({ label, swatches }, i) => (
          <Shelf
            key={label}
            label={label}
            divider={i > 0}
            swatches={swatches}
            selected={selected}
            enabled={enabled}
            onPick={(swatch) => pick(swatch.key, swatch.gradient)}
            onDelete={(swatch) => swatch.shelf && swatch.id && remove(swatch.shelf, swatch.id)}
          />
        ))}
      <div className="mt-2">
        <GradientEditor />
      </div>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
        <span>keep black</span>
        <div>
          <button
            className={`text-xs px-1.5 ${keepBlack ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
            onClick={() => setKeepBlack(!keepBlack)}
            aria-pressed={keepBlack}
            title="Black stays black, whatever colour the gradient starts with, so black backgrounds stay black (fades over the mixer's fade time)"
          >
            {keepBlack ? 'on' : 'off'}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
        <span>save</span>
        {naming ? (
          <NameInput shelf={naming} onDone={() => setNaming(null)} />
        ) : (
          <div className="flex gap-1">
            <button
              className="text-xs px-1.5"
              onClick={() => setNaming('session')}
              title="Save this gradient with this session (written to the .pom file when you save the session)"
            >
              to session
            </button>
            <button
              className="text-xs px-1.5"
              onClick={() => setNaming('global')}
              title="Save this gradient on this computer, for every session"
            >
              global
            </button>
          </div>
        )}
      </div>
      <label className="grid grid-cols-[72px_auto_48px] gap-2 items-center">
        <span>amount</span>
        <input
          type="range"
          value={amount}
          onChange={({ target: { value } }) => setAmount(parseFloat(value))}
          step={0.01}
          min={0}
          max={1}
        />
        <span className="text-right text-stone-400">{Math.round(amount * 100)}%</span>
      </label>
    </div>
  )
}

type ShelfProps = {
  label: string
  divider: boolean
  swatches: Swatch[]
  selected: PaletteKey | null
  enabled: boolean
  onPick: (swatch: Swatch) => void
  onDelete: (swatch: Swatch) => void
}

/** One group of palettes under its label; saved ones delete with Shift+click */
function Shelf({ label, divider, swatches, selected, enabled, onPick, onDelete }: ShelfProps) {
  const { shift } = useModifiers()
  return (
    <div
      className={`flex flex-col gap-1 ${divider ? 'border-t border-stone-700 pt-1.5 mt-1' : ''}`}
    >
      <span className="text-[10px] text-stone-500">{label}</span>
      <div className="grid grid-cols-5 gap-1" role="group" aria-label={`${label} palettes`}>
        {swatches.map((swatch) => {
          const current = swatch.key === selected
          const deletes = shift && swatch.shelf !== undefined
          return (
            <button
              key={swatch.key}
              className={`h-4 p-0 border ${
                current
                  ? enabled
                    ? 'border-highlight outline outline-highlight'
                    : 'border-stone-400 outline outline-stone-400'
                  : 'border-stone-700'
              } ${deletes ? 'hover:border-dashed hover:border-red-500 hover:outline-none hover:opacity-50' : 'hover:border-highlight'}`}
              style={{ background: cssGradient(swatch.gradient) }}
              onClick={(event) =>
                event.shiftKey && swatch.shelf ? onDelete(swatch) : onPick(swatch)
              }
              aria-pressed={current}
              title={swatch.shelf ? `${swatch.name} (Shift+click to delete)` : swatch.name}
              aria-label={swatch.name}
            />
          )
        })}
      </div>
    </div>
  )
}

/** Names a palette being saved: Enter saves, Escape (or leaving it empty and blurring) doesn't */
function NameInput({ shelf, onDone }: { shelf: PaletteShelf; onDone: () => void }) {
  const [name, setName] = useState(defaultPaletteName)
  const done = useRef(false)
  const finish = (save: boolean) => {
    if (done.current) return
    done.current = true
    if (save) usePaletteStore.getState().save(shelf, name)
    onDone()
  }
  return (
    <div className="flex gap-1 min-w-0">
      <input
        autoFocus
        aria-label={`Name the palette (${shelf})`}
        className="min-w-0 flex-1 bg-stone-950 border border-highlight px-1 py-0.5 outline-none"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => finish(name.trim() !== '')}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') finish(true)
          if (event.key === 'Escape') finish(false)
        }}
      />
      <span className="self-center text-stone-500">
        {shelf === 'session' ? 'session' : 'global'}
      </span>
    </div>
  )
}
