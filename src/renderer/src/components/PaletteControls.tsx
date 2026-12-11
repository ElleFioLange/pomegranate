import { useRef, useState } from 'react'
import {
  cssGradient,
  defaultPaletteName,
  MAX_COLORS,
  PaletteKey,
  PaletteShelf,
  PALETTES,
  usePaletteStore
} from '@renderer/graphics/palette'
import ColorPicker from './common/ColorPicker'
import { useModifiers } from '@renderer/utils/useModifiers'

type Swatch = { key: PaletteKey; name: string; colors: string[]; shelf?: PaletteShelf; id?: string }

/**
 * PALETTE (last in Controls): maps the program into a palette, after everything else. The
 * palettes saved to this session, then the ones saved on this computer, then the defaults; the
 * picked one's colours (click one to change it), saving them, and how much shows. Picking a
 * palette turns it on; the on button turns it off and on again. Applies to the live program and the
 * preview mix alike.
 */
export default function PaletteControls() {
  const {
    enabled,
    colors,
    amount,
    selected,
    session,
    global,
    setEnabled,
    pick,
    setColor,
    addColor,
    removeColor,
    moveColor,
    reverse,
    setAmount,
    remove
  } = usePaletteStore()
  const [naming, setNaming] = useState<PaletteShelf | null>(null)
  // Dragging a colour to reorder: which one, and where it would go (before that index; the
  // length for the end)
  const [dragging, setDragging] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const endDrag = () => {
    setDragging(null)
    setDropAt(null)
  }

  const shelves: { label: string; swatches: Swatch[] }[] = [
    {
      label: 'this session',
      swatches: session.map(({ id, name, colors }) => ({
        key: `session:${id}`,
        name,
        colors,
        shelf: 'session',
        id
      }))
    },
    {
      label: 'global',
      swatches: global.map(({ id, name, colors }) => ({
        key: `global:${id}`,
        name,
        colors,
        shelf: 'global',
        id
      }))
    },
    {
      label: 'default',
      swatches: PALETTES.map(({ name, colors }) => ({ key: `default:${name}`, name, colors }))
    }
  ]

  return (
    <div className="px-4 pb-4 text-xs flex flex-col gap-1 font-neon">
      <div className="flex justify-between items-center my-1">
        <span className="font-bold text-sm">PALETTE</span>
        <button
          className={`text-xs px-1.5 ${enabled ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
          onClick={() => setEnabled(!enabled)}
          aria-pressed={enabled}
          title="Map the program's colours into the picked palette, after everything else (fades over the mixer's fade time)"
        >
          {enabled ? 'on' : 'off'}
        </button>
      </div>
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
            onPick={(swatch) => pick(swatch.key, swatch.colors)}
            onDelete={(swatch) => swatch.shelf && swatch.id && remove(swatch.shelf, swatch.id)}
          />
        ))}
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center mt-2">
        <span>colors</span>
        <div className="flex items-center gap-1 flex-wrap">
          {colors.map((color, index) => (
            <div
              key={index}
              draggable
              className={`flex border-l-2 pl-px -ml-[3px] ${
                dropAt === index &&
                dragging !== null &&
                dragging !== index &&
                dragging !== index - 1
                  ? 'border-highlight'
                  : 'border-transparent'
              } ${dragging === index ? 'opacity-40' : ''} ${
                index === colors.length - 1 &&
                dropAt === colors.length &&
                dragging !== null &&
                dragging !== index
                  ? 'border-r-2 border-r-highlight pr-px'
                  : ''
              }`}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                // Some browsers only start a drag with data set
                event.dataTransfer.setData('text/plain', color)
                setDragging(index)
              }}
              onDragOver={(event) => {
                if (dragging === null) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                // Before this swatch, or after it when past its middle
                const box = event.currentTarget.getBoundingClientRect()
                setDropAt(event.clientX < box.left + box.width / 2 ? index : index + 1)
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragging !== null && dropAt !== null)
                  // Taking it out first shifts the later places down by one
                  moveColor(dragging, dropAt > dragging ? dropAt - 1 : dropAt)
                endDrag()
              }}
              onDragEnd={endDrag}
            >
              <ColorPicker
                value={color}
                label={`Colour ${index + 1}`}
                onChange={(value) => setColor(index, value)}
                onRemove={colors.length > 1 ? () => removeColor(index) : undefined}
              />
            </div>
          ))}
          {colors.length < MAX_COLORS && (
            <button className="text-xs px-1" onClick={addColor} title="Add a colour">
              +
            </button>
          )}
          <button
            className="text-xs px-1"
            onClick={reverse}
            title="Reverse the palette: dark parts take the light end"
          >
            ⇄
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
              title="Save these colours with this session (written to the .pom file when you save the session)"
            >
              to session
            </button>
            <button
              className="text-xs px-1.5"
              onClick={() => setNaming('global')}
              title="Save these colours on this computer, for every session"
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
              style={{ background: cssGradient(swatch.colors) }}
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
