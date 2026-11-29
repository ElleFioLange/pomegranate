import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource, UIProps } from '@renderer/sources/types'
import { DEFAULT_TEXT_STYLE, POIESIS_FONTS, PoiesisState, TextAlign } from '../store'

const ALIGNMENTS: TextAlign[] = ['left', 'center', 'right']

/** POIESIS: how the text looks (always shown, under the patch controls) */
export default function Controls({ instanceId }: UIProps) {
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const { openSurface, setOpenSurface, textStyle, setTextStyle } = instance.useStore()

  const handleOpen = async () => {
    const { openConfig } = instance.useStore.getState()
    await openConfig()
  }

  return (
    <div className="px-4 pb-4 text-xs flex flex-col gap-1 font-neon">
      <div className="flex justify-between items-center my-1">
        <span className="font-bold text-sm">POIESIS</span>
        <button
          onClick={() => setTextStyle(DEFAULT_TEXT_STYLE)}
          title="Back to the default text style"
        >
          reset
        </button>
      </div>
      <label className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
        <span>font</span>
        <select
          value={textStyle.font}
          onChange={({ target: { value } }) => setTextStyle({ font: value })}
          className="bg-stone-900 border border-stone-700 text-xs px-1 py-0.5 cursor-pointer"
        >
          {POIESIS_FONTS.map((font) => (
            <option key={font} value={font}>
              {font.replace('Monaspace ', '').toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="grid grid-cols-[72px_auto_48px] gap-2 items-center">
        <span>text size</span>
        <input
          type="range"
          value={textStyle.fontSize}
          onChange={({ target: { value } }) => setTextStyle({ fontSize: parseFloat(value) })}
          step={1}
          min={12}
          max={200}
        />
        <span className="text-right text-stone-400">{textStyle.fontSize}px</span>
      </label>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
        <span>align</span>
        <div className="flex gap-1" role="group" aria-label="Text alignment">
          {ALIGNMENTS.map((align) => (
            <button
              key={align}
              className={`text-xs px-1.5 ${textStyle.align === align ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
              onClick={() => setTextStyle({ align })}
              aria-pressed={textStyle.align === align}
            >
              {align}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
        <span>background</span>
        <div>
          <button
            className={`text-xs px-1.5 ${textStyle.background ? 'bg-highlight border-highlight text-stone-50' : 'text-stone-400'}`}
            onClick={() => setTextStyle({ background: !textStyle.background })}
            aria-pressed={textStyle.background}
            title="A dark band behind the text"
          >
            {textStyle.background ? 'on' : 'off'}
          </button>
        </div>
      </div>
      <div className="flex gap-2 mt-2">
        <button onClick={() => setOpenSurface(openSurface === 'poiesis' ? 'config' : 'poiesis')}>
          {openSurface}
        </button>
        <button onClick={handleOpen}>Open config</button>
      </div>
    </div>
  )
}
