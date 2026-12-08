import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource, UIProps } from '@renderer/sources/types'
import { DEFAULT_TEXT_STYLE, MAX_FADE, PoiesisState, TextAlign, TextStyle } from '../store'
import FontSelect from '@renderer/components/common/FontSelect'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'

const ALIGNMENTS: TextAlign[] = ['left', 'center', 'right']

/** POIESIS: how the text looks (always shown, under the patch controls) */
export default function Controls({ instanceId }: UIProps) {
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const { textStyle: liveStyle, setTextStyle: setLiveStyle, fade, setFade } = instance.useStore()
  // In preview mode the text style is the preview mix's, until it's sent to live
  const previewing = usePreviewStore((state) => state.active)
  const previewed = usePreviewStore((state) =>
    state.active ? (state.text[instanceId] as TextStyle | undefined) : undefined
  )
  const textStyle = previewed ?? liveStyle
  const setTextStyle = (updates: Partial<TextStyle>) =>
    previewing
      ? usePreviewStore.getState().setText(instanceId, { ...textStyle, ...updates })
      : setLiveStyle(updates)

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
        <FontSelect value={textStyle.font} onChange={(font) => setTextStyle({ font })} />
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
        <span className="text-right text-stone-400">{Math.round(textStyle.fontSize)}px</span>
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
      {/* How long a line's change takes to come in on the program (the live bus, not the text) */}
      <label
        className="grid grid-cols-[72px_auto_48px] gap-2 items-center"
        title="How long a line's change takes to fade in"
      >
        <span>fade</span>
        <input
          type="range"
          value={fade}
          onChange={({ target: { value } }) => setFade(parseFloat(value))}
          step={0.1}
          min={0}
          max={MAX_FADE}
        />
        <span className="text-right text-stone-400">{fade.toFixed(1)}s</span>
      </label>
    </div>
  )
}
