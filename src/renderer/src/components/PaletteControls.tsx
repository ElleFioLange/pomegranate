import { cssGradient, MAX_COLORS, PALETTES, usePaletteStore } from '@renderer/graphics/palette'

const same = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c === b[i])

/**
 * PALETTE (last in Controls): maps the program into a palette, after everything else. The
 * presets, the gradient's colours (click one to pick it, right-click to take it out) and how
 * much of it shows. It applies to the live program and the preview mix alike.
 */
export default function PaletteControls() {
  const {
    enabled,
    colors,
    amount,
    setEnabled,
    setColors,
    setColor,
    addColor,
    removeColor,
    reverse,
    setAmount
  } = usePaletteStore()

  return (
    <div className="px-4 pb-4 text-xs flex flex-col gap-1 font-neon">
      <div className="flex justify-between items-center my-1">
        <span className="font-bold text-sm">PALETTE</span>
        <button
          className={`text-xs px-1.5 ${enabled ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
          onClick={() => setEnabled(!enabled)}
          aria-pressed={enabled}
          title="Map the program's colours into the palette, after everything else (fades over the mixer's fade time)"
        >
          {enabled ? 'on' : 'off'}
        </button>
      </div>
      <div className="grid grid-cols-5 gap-1" role="group" aria-label="Palettes">
        {PALETTES.map((palette) => {
          const current = same(palette.colors, colors)
          return (
            <button
              key={palette.name}
              className={`h-4 p-0 border ${current ? 'border-highlight outline outline-highlight' : 'border-stone-700'}`}
              style={{ background: cssGradient(palette.colors) }}
              onClick={() => {
                setColors(palette.colors)
                if (!enabled) setEnabled(true)
              }}
              aria-pressed={current}
              title={palette.name}
              aria-label={palette.name}
            />
          )
        })}
      </div>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center mt-1">
        <span>colors</span>
        <div className="flex items-center gap-1 flex-wrap">
          {colors.map((color, index) => (
            <input
              key={index}
              type="color"
              value={color}
              className="size-5 p-0 border border-stone-600 bg-transparent cursor-pointer"
              onChange={({ target: { value } }) => setColor(index, value)}
              onContextMenu={(event) => {
                event.preventDefault()
                removeColor(index)
              }}
              title={
                colors.length > 1
                  ? `${color}: click to change, right-click to take out`
                  : `${color}: click to change`
              }
              aria-label={`Colour ${index + 1}`}
            />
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
